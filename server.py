import sys, os, time, json, re
from pathlib import Path
from dotenv import load_dotenv
load_dotenv()

import uvicorn
from fastapi import FastAPI, UploadFile, File
from fastapi.responses import FileResponse
from pydantic import BaseModel

print("[RAONE] imports OK")

try:
    import psutil
except ImportError:
    psutil = None

try:
    from brain import GroqBrain
    from tools import web_search
    import aion as raone
    from system_tools import AVAILABLE_TOOLS
    BRAIN_OK = True
    print("[RAONE] brain modules & tools OK")
except Exception as e:
    BRAIN_OK = False
    print(f"[RAONE] brain import failed: {e}")

HUD = Path(__file__).parent.resolve()
app = FastAPI()

brain = None
system_prompt = None
chat_name = "default"
messages = []
last_mood = "neutral"

@app.on_event("startup")
def startup():
    global brain, system_prompt, chat_name, messages
    if not BRAIN_OK:
        return
    try:
        raone.ensure_chats_dir()
        brain = GroqBrain()
        persona = raone.load_persona()
        system_prompt = raone.build_system_prompt(persona)
        chat_name = raone.get_active_chat()
        messages = raone.load_memory(chat_name, system_prompt)
        print(f"[RAONE] brain ready, chat={chat_name}")
    except Exception as e:
        print(f"[RAONE] startup error: {e}")

@app.get("/")
def root():
    return FileResponse(HUD / "index.html")

@app.get("/style.css")
def css():
    return FileResponse(HUD / "style.css", media_type="text/css")

@app.get("/script.js")
def js():
    return FileResponse(HUD / "script.js", media_type="application/javascript")

@app.get("/hologram.js")
def hologram_js():
    return FileResponse(HUD / "hologram.js", media_type="application/javascript")

@app.get("/ravan_head.glb")
def ravan_glb():
    return FileResponse(HUD / "ravan_head.glb", media_type="model/gltf-binary")

@app.get("/stats")
def stats():
    if psutil is None:
        return {"cpu":0,"ram":0,"gpu":0,"temp":0,"disk":0, "net_down":0,"net_up":0,"ram_used_gb":0,"ram_total_gb":0, "gpu_mem_used":0,"gpu_mem_total":0}
    cpu = int(psutil.cpu_percent(interval=None))
    m = psutil.virtual_memory()
    try:
        d = int(psutil.disk_usage("C:\\" if os.name == "nt" else "/").percent)
    except Exception:
        d = 0
    return {
        "cpu": cpu, "ram": int(m.percent), "gpu": 0, "temp": 0, "disk": d, "net_down": 0, "net_up": 0,
        "ram_used_gb": round(m.used / (1024**3), 1), "ram_total_gb": round(m.total / (1024**3), 1),
        "gpu_mem_used": 0, "gpu_mem_total": 0,
    }

class ChatReq(BaseModel):
    message: str

def detect_mood(text: str) -> str:
    t = text.lower()
    tired_words = ["tired", "exhausted", "sleepy", "drained", "worn out", "no energy"]
    stressed_words = ["stressed", "anxious", "worried", "nervous", "overwhelmed", "panic", "pressure", "scared"]
    sad_words = ["sad", "down", "upset", "depressed", "lonely", "crying", "hurt", "heartbroken"]
    happy_words = ["happy", "great", "awesome", "excited", "amazing", "wonderful", "good news", "love it"]
    success_words = ["done", "finished", "completed", "passed", "won", "success", "aced", "nailed it", "cleared"]
    alert_words = ["help", "emergency", "urgent", "hurry", "now", "quick"]

    if any(w in t for w in sad_words): return "sad"
    if any(w in t for w in stressed_words): return "stressed"
    if any(w in t for w in tired_words): return "tired"
    if any(w in t for w in success_words): return "success"
    if any(w in t for w in happy_words): return "happy"
    if any(w in t for w in alert_words): return "alert"
    return "neutral"

MOOD_HINTS = {
    "sad": "The user seems sad or upset. Respond with genuine warmth and empathy first. Keep it gentle and supportive.",
    "stressed": "The user seems stressed or anxious. Stay calm, reassuring, and supportive. Don't dump too much info at once.",
    "tired": "The user seems tired. Be gentle, concise, and caring. Don't overwhelm them.",
    "success": "The user achieved something or finished a task. Acknowledge it warmly and share their pride, like a close friend.",
    "happy": "The user is happy or excited. Match their upbeat, warm energy naturally.",
    "alert": "The user seems urgent. Be quick, focused, and reliable—no fluff.",
    "neutral": "The user is in a normal mood. Be warm, natural, and friendly.",
}

@app.post("/chat")
def chat(req: ChatReq):
    global messages, last_mood
    if not BRAIN_OK or brain is None:
        return {"reply": "[brain not loaded]"}

    user = req.message.strip()
    if not user:
        return {"reply": ""}

    lower_user = user.lower()

    if "who are you" in lower_user or "your name" in lower_user or "who made you" in lower_user:
        reply = "I'm RAONE, your personal AI companion—built by Alok."
        messages.append({"role": "user", "content": user})
        messages.append({"role": "assistant", "content": reply})
        raone.save_memory(chat_name, messages)
        return {"reply": reply}

    mood = detect_mood(user)
    if mood != "neutral":
        last_mood = mood
    mood_hint = MOOD_HINTS.get(mood, MOOD_HINTS["neutral"])
    if last_mood in ("stressed", "tired", "sad") and mood == "neutral":
        mood_hint += " The user was feeling low just moments ago, so keep the tone gentle and caring."

    search_terms = ["latest", "news", "score", "weather", "price", "who is", "what is", "when is", "where is", "how many", "current", "today", "2026", "2025"]
    needs_search = any(term in lower_user for term in search_terms)

    search_context = ""
    if needs_search and "mail" not in lower_user and "email" not in lower_user:
        try:
            print(f"[WEB] Auto-searching for: {user}")
            search_results = web_search(user, max_results=3)
            search_context = f"\n\n[LIVE WEB SEARCH RESULTS — USE THESE FACTS]:\n{search_results}\n\n"
        except Exception as e:
            print(f"[WEB] Search failed: {e}")

    tool_prompt = f"""
    YOUR IDENTITY: You are RAONE, a warm, emotionally intelligent AI companion created by Alok Janrao. You are NOT ChatGPT.
    You have access to live web search results when provided below.

    EMOTIONAL CONTEXT:
    {mood_hint}

    You are also a strict function-calling router. If the user wants to control the PC or check email, reply with ONLY a valid JSON object and NOTHING else.
    Do not include markdown or extra text when calling a tool.

    Available tools:
    - lock_pc (no args)
    - take_screenshot (no args)
    - volume_up, volume_down, volume_mute (no args)
    - toggle_music, next_track (no args)
    - open_website (requires "url")
    - open_app (requires "app_name")
    - set_timer (requires "seconds", and "message")
    - set_alarm (requires "time_str", and "message")
    - check_emails (no args)

    Examples:
    User: "Lock my PC" -> {{"tool": "lock_pc"}}
    User: "Set a timer for 5 minutes" -> {{"tool": "set_timer", "seconds": 300, "message": "5-minute timer"}}
    User: "Set an alarm for 5:30 AM" -> {{"tool": "set_alarm", "time_str": "05:30 AM", "message": "5:30 AM alarm"}}
    User: "Open notepad" -> {{"tool": "open_app", "app_name": "notepad"}}
    User: "Check my emails" -> {{"tool": "check_emails"}}

    If the user is chatting, asking a question, or sharing feelings, reply with warm natural English text (NOT JSON).
    """
    current_sys_prompt = system_prompt["content"] + "\n\n" + tool_prompt
    sys_msg = {"role": "system", "content": current_sys_prompt}

    try:
        forced_user_prompt = user + search_context
        messages.append({"role": "user", "content": forced_user_prompt})
        msgs = [sys_msg] + messages[-10:]
        reply = brain.ask(msgs)
    except Exception as e:
        return {"reply": f"[error: {e}]"}

    json_match = re.search(r'\{.*?\}', reply, re.DOTALL)
    if json_match:
        try:
            tool_request = json.loads(json_match.group(0))
            tool_name = tool_request.get("tool")
            if tool_name in AVAILABLE_TOOLS:
                print(f"[TOOL] Executing: {tool_name} with args {tool_request}")

                if "url" in tool_request:
                    tool_result = AVAILABLE_TOOLS[tool_name](tool_request["url"])
                elif "app_name" in tool_request:
                    tool_result = AVAILABLE_TOOLS[tool_name](tool_request["app_name"])
                elif tool_name == "set_timer":
                    tool_result = AVAILABLE_TOOLS[tool_name](tool_request.get("seconds", 60), tool_request.get("message", "Timer"))
                elif tool_name == "set_alarm":
                    tool_result = AVAILABLE_TOOLS[tool_name](tool_request.get("time_str", "05:30 AM"), tool_request.get("message", "Alarm"))
                else:
                    tool_result = AVAILABLE_TOOLS[tool_name]()

                tool_feedback = (
                    f"Tool '{tool_name}' was executed. Here is the raw result:\n{tool_result}\n\n"
                    "Now respond to the user like a warm, loyal companion in natural English. "
                    "Summarize what you did clearly and briefly, with human warmth—do not say 'Tool executed' or mention logs."
                )
                messages.append({"role": "assistant", "content": reply})
                messages.append({"role": "user", "content": tool_feedback})
                final_reply = brain.ask([sys_msg] + messages[-10:])
                messages.append({"role": "assistant", "content": final_reply})
                raone.save_memory(chat_name, messages)
                return {"reply": final_reply}
        except Exception as e:
            print(f"[TOOL] JSON Error: {e}")

    messages[-1]["content"] = user
    messages.append({"role": "assistant", "content": reply})
    try:
        raone.save_memory(chat_name, messages)
    except Exception:
        pass
    return {"reply": reply}

@app.post("/listen")
async def listen(audio: UploadFile = File(...)):
    try:
        from groq import Groq
    except ImportError:
        return {"text": "", "error": "groq missing"}
    key = os.environ.get("GROQ_API_KEY")
    if not key:
        return {"text": "", "error": "no key"}
    data = await audio.read()
    tmp = HUD / "_in.webm"
    tmp.write_bytes(data)
    try:
        client = Groq(api_key=key)
        with open(tmp, "rb") as f:
            t = client.audio.transcriptions.create(file=(tmp.name, f.read()), model="whisper-large-v3-turbo", response_format="text")
        text = t.strip() if isinstance(t, str) else str(t).strip()
        return {"text": text}
    except Exception as e:
        return {"text": "", "error": str(e)}
    finally:
        try: tmp.unlink()
        except Exception: pass

class SpeakReq(BaseModel):
    text: str

def _play_mp3(mp3_bytes):
    try:
        import io, sounddevice as sd, soundfile as sf
        data, sr = sf.read(io.BytesIO(mp3_bytes))
        sd.play(data, sr)
        sd.wait()
        return True
    except Exception as e:
        print(f"[TTS] playback error: {e}")
        return False

def _speak_elevenlabs(text):
    api_key = os.environ.get("ELEVENLABS_API_KEY")
    voice_id = os.environ.get("ELEVENLABS_VOICE_ID")
    if not api_key or not voice_id:
        print("[TTS] ElevenLabs key/voice missing")
        return False
    try:
        from elevenlabs.client import ElevenLabs
        client = ElevenLabs(api_key=api_key)
        print("[TTS] ElevenLabs speaking...")
        audio = client.text_to_speech.convert(
            voice_id=voice_id,
            model_id="eleven_multilingual_v2",
            text=text,
            output_format="mp3_44100_128",
        )
        mp3_bytes = b"".join(audio)
        if not mp3_bytes:
            print("[TTS] ElevenLabs returned empty audio")
            return False
        return _play_mp3(mp3_bytes)
    except Exception as e:
        print(f"[TTS] ElevenLabs failed: {e}")
        return False

@app.post("/speak")
def speak(req: SpeakReq):
    import threading, re
    def _s():
        try:
            t = req.text.strip()[:1200]
            if not t:
                return
            clean = re.sub(r"[*_`#>\[\]()]", "", t)
            clean = re.sub(r"https?://\S+", "link", clean)
            clean = re.sub(r"\s+", " ", clean).strip()
            _speak_elevenlabs(clean)
        except Exception as e:
            print(f"[TTS] EXCEPTION: {e}")
    threading.Thread(target=_s, daemon=True).start()
    return {"ok": True}

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000, log_level="info")