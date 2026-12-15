"""
aion.py — AION assistant: chat + memory + trimming + AUTO web search + persona + multiple chats.

Commands (in addition to chatting):
    /newchat <name>       create a new chat
    /chats                list all chats
    /switch <name>        switch to a chat
    /rename <new_name>    rename the current chat
    /delete <name>        delete a chat
    /search <query>       force a web search
    nosearch <query>      skip search for this message
    persona               show current persona
    forget                wipe current chat's memory
    exit                  save & quit
"""

import json
import os
import re

from brain import GroqBrain
from tools import web_search

CHATS_DIR = "chats"
ACTIVE_CHAT_FILE = "active_chat.txt"
PERSONA_FILE = "persona.json"

MAX_CONTEXT_MESSAGES = 20

SEARCH_COMMAND_PATTERN = re.compile(r"^\s*(?:/search|search|lookup)\s+(.+)$", re.IGNORECASE)
NOSARCH_COMMAND_PATTERN = re.compile(r"^\s*nosearch\s+(.+)$", re.IGNORECASE)


# ---------- Chat management ----------

def ensure_chats_dir():
    os.makedirs(CHATS_DIR, exist_ok=True)


def chat_path(name: str) -> str:
    safe = re.sub(r"[^a-zA-Z0-9_-]", "_", name.strip().lower())
    return os.path.join(CHATS_DIR, f"{safe}.json")


def list_chats() -> list:
    if not os.path.isdir(CHATS_DIR):
        return []
    return sorted(
        f[:-5] for f in os.listdir(CHATS_DIR) if f.endswith(".json")
    )


def get_active_chat() -> str:
    if os.path.exists(ACTIVE_CHAT_FILE):
        try:
            with open(ACTIVE_CHAT_FILE, "r", encoding="utf-8") as f:
                name = f.read().strip()
                if name:
                    return name
        except IOError:
            pass
    return "default"


def set_active_chat(name: str):
    with open(ACTIVE_CHAT_FILE, "w", encoding="utf-8") as f:
        f.write(name)


def delete_chat(name: str) -> bool:
    path = chat_path(name)
    if os.path.exists(path):
        os.remove(path)
        return True
    return False


def rename_chat(old_name: str, new_name: str) -> bool:
    old_path = chat_path(old_name)
    new_path = chat_path(new_name)
    if not os.path.exists(old_path):
        return False
    if os.path.exists(new_path):
        return False
    os.rename(old_path, new_path)
    if get_active_chat().lower() == old_name.lower():
        set_active_chat(new_name)
    return True


# ---------- Persona ----------

def load_persona() -> dict:
    default = {
        "name": "AION",
        "tagline": "Your personal AI assistant",
        "backstory": "AION is a helpful AI assistant.",
        "personality_traits": ["Helpful", "Friendly"],
        "tone": "Neutral",
        "rules": ["Never invent facts."],
        "quirks": [],
    }
    if not os.path.exists(PERSONA_FILE):
        return default
    try:
        with open(PERSONA_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
            for key, value in default.items():
                data.setdefault(key, value)
            return data
    except (json.JSONDecodeError, IOError) as e:
        print(f"[Warning: could not load persona.json: {e}. Using defaults.]")
        return default


def build_system_prompt(persona: dict) -> dict:
    traits = "\n".join(f"  - {t}" for t in persona["personality_traits"])
    rules = "\n".join(f"  - {r}" for r in persona["rules"])
    quirks = "\n".join(f"  - {q}" for q in persona["quirks"]) or "  - (none)"

    content = (
        f"You are {persona['name']} — {persona['tagline']}.\n\n"
        f"BACKSTORY:\n{persona['backstory']}\n\n"
        f"PERSONALITY TRAITS:\n{traits}\n\n"
        f"TONE:\n  {persona['tone']}\n\n"
        f"RULES (always follow these):\n{rules}\n\n"
        f"QUIRKS:\n{quirks}\n\n"
        "CRITICAL FACT RULE: Never invent facts, names, dates, cast, directors, "
        "URLs, or sources. If you're not 100% sure about something factual — "
        "especially recent events, specific people, or numbers — admit it. "
        "When the system gives you web search results, use ONLY those results "
        "and cite them as [1], [2]."
    )
    return {"role": "system", "content": content}


# ---------- Memory (per chat) ----------

def load_memory(chat_name: str, system_prompt: dict) -> list:
    path = chat_path(chat_name)
    if os.path.exists(path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, list) and data:
                    return [system_prompt] + [m for m in data if m.get("role") != "system"]
        except (json.JSONDecodeError, IOError):
            pass
    return [system_prompt]


def save_memory(chat_name: str, messages: list):
    ensure_chats_dir()
    with open(chat_path(chat_name), "w", encoding="utf-8") as f:
        json.dump(messages, f, indent=2, ensure_ascii=False)


def wipe_memory(chat_name: str):
    path = chat_path(chat_name)
    if os.path.exists(path):
        os.remove(path)


def build_context(messages: list) -> list:
    system = messages[0]
    history = messages[1:]
    recent = history[-MAX_CONTEXT_MESSAGES:]
    while recent and recent[0].get("role") == "assistant":
        recent = recent[1:]
    return [system] + recent


# ---------- Smart auto-search ----------

CLASSIFIER_PROMPT = (
    "You decide whether the user's next message needs a web search.\n\n"
    "If YES, reply with a short, specific SEARCH QUERY (5-10 words) "
    "that would find the answer on the web.\n"
    "If NO, reply with exactly: NO\n\n"
    "Rules:\n"
    "- Replace vague words like 'last', 'latest', 'current', 'newest', "
    "'now' with the most likely specific year or date.\n"
    "- Prefer specific nouns over pronouns.\n"
    "- Do NOT add explanations. Just the query OR 'NO'.\n\n"
    "EXAMPLES:\n"
    "User: last cricket world cup winner\n"
    "You: 2023 cricket world cup winner\n"
    "User: who is the current UK prime minister\n"
    "You: UK prime minister 2024\n"
    "User: latest iPhone model\n"
    "You: iPhone 16 release\n"
    "User: what is 2+2\n"
    "You: NO\n"
    "User: hey how are you\n"
    "You: NO\n"
    "User: what does recursion mean\n"
    "You: NO\n"
)


def get_search_query(brain, user_message: str):
    try:
        response = brain.ask([
            {"role": "system", "content": CLASSIFIER_PROMPT},
            {"role": "user", "content": user_message},
        ])
        text = response.strip()
        if not text:
            return None
        first = text.split()[0].upper().strip(".,:;")
        if first == "NO":
            return None
        return text.strip().strip('"').strip("'")
    except Exception:
        return None


# ---------- Main loop ----------

def main() -> None:
    ensure_chats_dir()
    brain = GroqBrain()
    persona = load_persona()
    system_prompt = build_system_prompt(persona)

    current_chat = get_active_chat()

    # If default doesn't exist yet, create it
    if not os.path.exists(chat_path(current_chat)):
        save_memory(current_chat, [system_prompt])

    messages = load_memory(current_chat, system_prompt)

    print("=" * 50)
    print(f" {persona['name']} is online.")
    print(f" Active chat: {current_chat}")
    print(f" Chats: {', '.join(list_chats())}")
    print(" Commands: /newchat <n> | /chats | /switch <n> | /rename <n> | /delete <n>")
    print("           /search <q> | nosearch <q> | persona | forget | exit")
    print("=" * 50, "\n")

    while True:
        try:
            user_input = input("You: ").strip()
        except (EOFError, KeyboardInterrupt):
            save_memory(current_chat, messages)
            print(f"\n{persona['name']}: Memory saved. Goodbye!")
            break

        if not user_input:
            continue

        low = user_input.lower()

        # --- Exit ---
        if low == "exit":
            save_memory(current_chat, messages)
            print(f"{persona['name']}: Memory saved. Goodbye!")
            break

        # --- Forget current chat ---
        if low == "forget":
            wipe_memory(current_chat)
            messages = [system_prompt]
            save_memory(current_chat, messages)
            print(f"{persona['name']}: '{current_chat}' chat memory wiped.\n")
            continue

        # --- Show persona ---
        if low == "persona":
            print(f"\n[Current persona: {persona['name']}]\n")
            print(json.dumps(persona, indent=2))
            print()
            continue

        # --- Chat management ---
        if low.startswith("/newchat "):
            name = user_input[9:].strip()
            if not name:
                print("[Usage: /newchat <name>]\n")
                continue
            save_memory(current_chat, messages)  # save old first
            set_active_chat(name)
            save_memory(name, [system_prompt])
            current_chat = name
            messages = [system_prompt]
            print(f"[Switched to new chat: {name}]\n")
            continue

        if low == "/chats":
            chats = list_chats()
            print(f"[Chats: {', '.join(chats)}]\n")
            print(f"[Active: {current_chat}]\n")
            continue

        if low.startswith("/switch "):
            name = user_input[8:].strip()
            if not name:
                print("[Usage: /switch <name>]\n")
                continue
            if not os.path.exists(chat_path(name)):
                print(f"[No such chat: {name}]\n")
                continue
            save_memory(current_chat, messages)
            set_active_chat(name)
            current_chat = name
            messages = load_memory(name, system_prompt)
            print(f"[Switched to chat: {name}]\n")
            continue

        if low.startswith("/rename "):
            new_name = user_input[8:].strip()
            if not new_name:
                print("[Usage: /rename <new_name>]\n")
                continue
            if rename_chat(current_chat, new_name):
                current_chat = new_name
                print(f"[Renamed to: {new_name}]\n")
            else:
                print(f"[Could not rename — target may already exist.]\n")
            continue

        if low.startswith("/delete "):
            name = user_input[8:].strip()
            if name == current_chat:
                print("[Cannot delete the active chat. Switch first.]\n")
                continue
            if delete_chat(name):
                print(f"[Deleted chat: {name}]\n")
            else:
                print(f"[No such chat: {name}]\n")
            continue

        # --- Search overrides ---
        forced = SEARCH_COMMAND_PATTERN.match(user_input)
        skipped = NOSARCH_COMMAND_PATTERN.match(user_input)

        if forced:
            query = forced.group(1).strip()
            do_search = True
        elif skipped:
            query = skipped.group(1).strip()
            do_search = False
        else:
            query = user_input
            print("[Thinking...]")
            auto_query = get_search_query(brain, user_input)
            if auto_query is None:
                do_search = False
            else:
                do_search = True
                query = auto_query

        # --- Execute ---
        if do_search:
            print(f"[Searching the web: {query}]")
            results = web_search(query)
            if results.startswith("No web results") or results.startswith("[Web search failed"):
                print(f"[Search empty — retrying with original: {user_input}]")
                results = web_search(user_input)

            search_messages = [
                system_prompt,
                {
                    "role": "user",
                    "content": (
                        "Answer using ONLY the web search results below.\n\n"
                        "STRICT RULES:\n"
                        "1. Use ONLY the information from the results.\n"
                        "2. Do NOT invent facts, names, dates, cast, directors, "
                        "URLs, or sources.\n"
                        "3. Cite real sources from the results as [1], [2].\n"
                        "4. If the results don't answer the question, say so.\n\n"
                        f"USER'S QUERY: {user_input}\n\n"
                        f"SEARCH RESULTS:\n{results}\n\n"
                        "Answer now:"
                    ),
                },
            ]
            try:
                reply = brain.ask(search_messages)
            except Exception as e:
                print(f"{persona['name']}: [Error contacting brain: {e}]\n")
                continue
        else:
            messages.append({"role": "user", "content": query})
            context = build_context(messages)
            try:
                reply = brain.ask(context)
            except Exception as e:
                messages.pop()
                print(f"{persona['name']}: [Error contacting brain: {e}]\n")
                continue

        messages.append({"role": "user", "content": user_input})
        messages.append({"role": "assistant", "content": reply})
        print(f"{persona['name']}: {reply}\n")
        save_memory(current_chat, messages)


if __name__ == "__main__":
    main()