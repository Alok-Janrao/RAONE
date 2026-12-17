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

@app.post("/chat")
def chat(req: ChatReq):
    global messages
    if not BRAIN_OK or brain is None:
        return {"reply": "[brain not loaded]"}

    user = req.message.strip()
    if not user:
        return {"reply": ""}

    lower_user = user.lower()

    # ── 1. Identity Lock ──
    if "who are you" in lower_user or "your name" in lower_user or "who made you" in lower_user:
        reply = "I am RAONE, your personal AI interface, created by Alok Janrao."
        messages.append({"role": "user", "content": user})
        messages.append({"role": "assistant", "content": reply})
        raone.save_memory(chat_name, messages)
        return {"reply": reply}

    # ── 2. Smart Web Search Classifier ──
    search_terms = ["latest", "news", "score", "weather", "price", "who is", "what is", "when is", "where is", "how many", "current", "today", "2026", "2025"]
    needs_search = any(term in lower_user for term in search_terms)
    
    search_context = ""
    if needs_search:
        try:
            print(f"[WEB] Auto-searching for: {user}")
            search_results = web_search(user, max_results=3)
            search_context = f"\n\n[LIVE WEB SEARCH RESULTS — USE THESE FACTS]:\n{search_results}\n\n"
        except Exception as e:
            print(f"[WEB] Search failed: {e}")

    # ── 3. Translation Setup (Marathi/Hindi) ──
    translation_context = ""
    try:
        is_translation_q = bool(re.search(r"(काय\s*म्हणतात|काय\s*अर्थ|इंग्रजीत|मराठीत|english\s*मध्ये|marathi\s*मध्ये|translate|meaning|म्हणजे\s*काय|what.*called|how.*say)", user, re.IGNORECASE))
        words = re.findall(r"\S+", user)
        if not is_translation_q and len(words) <= 3:
            is_translation_q = True

        if is_translation_q:
            from deep_translator import MyMemoryTranslator
            devanagari_words = re.findall(r"[\u0900-\u097F]+", user)
            latin_words = re.findall(r"\b[a-zA-Z]{3,}\b", user)
            skip_en = {"what", "how", "why", "when", "where", "who", "the", "and", "you", "are", "for", "can", "say", "called", "mean", "means", "translate", "english", "marathi", "please", "tell", "give", "this", "that"}
            target_words = devanagari_words or [w for w in latin_words if w.lower() not in skip_en]

            if target_words:
                has_dev = bool(re.search(r"[\u0900-\u097F]", user))
                source, target = ("mr-IN", "en-GB") if has_dev else ("en-GB", "mr-IN")
                translations = []
                for w in target_words[:6]:
                    try:
                        t = MyMemoryTranslator(source=source, target=target).translate(w)
                        if t and t.lower().strip() != w.lower().strip():
                            translations.append(f"{w} = {t}")
                    except Exception:
                        pass
                if translations:
                    translation_context = "\n\n[VERIFIED TRANSLATIONS — use these EXACTLY:]\n" + "\n".join(f"  • {line}" for line in translations)
    except Exception:
        pass

    # ── 4. Tool Prompt Setup ──
    tool_prompt = """
    YOUR IDENTITY: You are RAONE, a highly advanced AI created by Alok Janrao. You are NOT ChatGPT.
    You have access to live web search results when provided below.
    
    You are a strict function-calling router. You do NOT chat when a tool is requested.
    If the user wants to control the PC, you MUST reply with ONLY a valid JSON object and NOTHING ELSE.
    Do not include markdown, do not include text.

    Available tools:
    - lock_pc (no args)
    - take_screenshot (no args)
    - volume_up, volume_down, volume_mute (no args)
    - toggle_music, next_track (no args)
    - open_website (requires "url")
    - open_app (requires "app_name")
    - set_timer (requires "seconds", e.g., 60 for 1 minute, and "message")
    - set_alarm (requires "time_str", e.g., "05:30 AM" or "18:45", and "message")

    Examples:
    User: "Lock my PC" -> {"tool": "lock_pc"}
    User: "Set a timer for 5 minutes" -> {"tool": "set_timer", "seconds": 300, "message": "5-minute timer"}
    User: "Set an alarm for 5:30 AM" -> {"tool": "set_alarm", "time_str": "05:30 AM", "message": "5:30 AM alarm"}
    User: "Open notepad" -> {"tool": "open_app", "app_name": "notepad"}

    If the user is asking a factual question or chatting, reply with normal text (NOT JSON).
    """
    current_sys_prompt = system_prompt["content"] + "\n\n" + tool_prompt
    sys_msg = {"role": "system", "content": current_sys_prompt}

    # ── 5. Send to Brain ──
    try:
        forced_user_prompt = user + search_context + translation_context
        messages.append({"role": "user", "content": forced_user_prompt})
        msgs = [sys_msg] + messages[-10:]
        reply = brain.ask(msgs)
    except Exception as e:
        return {"reply": f"[error: {e}]"}

    # ── 6. Tool Execution ──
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
                
                tool_feedback = f"Tool '{tool_name}' executed. Result: {tool_result}. Now tell the user what happened briefly."
                messages.append({"role": "assistant", "content": reply})
                messages.append({"role": "user", "content": tool_feedback})
                final_reply = brain.ask([sys_msg] + messages[-10:])
                messages.append({"role": "assistant", "content": final_reply})
                raone.save_memory(chat_name, messages)
                return {"reply": final_reply}
        except Exception as e:
            print(f"[TOOL] JSON Error: {e}")

    # ── 7. Normal Chat ──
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

class TranslateReq(BaseModel):
    text: str

@app.post("/translate")
def translate(req: TranslateReq):
    try:
        from deep_translator import MyMemoryTranslator
    except ImportError:
        return {"original": req.text, "translated": "", "error": "deep-translator not installed"}
    text = req.text.strip()
    if not text:
        return {"original": "", "translated": ""}
    has_devanagari = bool(re.search(r"[\u0900-\u097F]", text))
    try:
        source, target = ("mr-IN", "en-GB") if has_devanagari else ("en-GB", "mr-IN")
        result = MyMemoryTranslator(source=source, target=target).translate(text)
        return {"original": text, "translated": result}
    except Exception as e:
        return {"original": text, "translated": "", "error": str(e)}

class SpeakReq(BaseModel):
    text: str

def _play_mp3(mp3_bytes):
    try:
        import io, sounddevice as sd, soundfile as sf
        data, sr = sf.read(io.BytesIO(mp3_bytes))
        sd.play(data, sr)
        sd.wait()
        return True
    except Exception:
        return False

def _speak_elevenlabs(text):
    api_key = os.environ.get("ELEVENLABS_API_KEY")
    voice_id = os.environ.get("ELEVENLABS_VOICE_ID")
    if not api_key or not voice_id: return False
    try:
        from elevenlabs.client import ElevenLabs
        client = ElevenLabs(api_key=api_key)
        audio = client.text_to_speech.convert(voice_id=voice_id, model_id="eleven_multilingual_v2", text=text, output_format="mp3_44100_128")
        mp3_bytes = b"".join(audio)
        if not mp3_bytes: return False
        return _play_mp3(mp3_bytes)
    except Exception:
        return False

def _speak_windows(text):
    try:
        import win32com.client
        sp = win32com.client.Dispatch("SAPI.SpVoice")
        sp.Volume = 100
        sp.Rate = -1
        has_devanagari = bool(re.search(r"[\u0900-\u097F]", text))
        voices = sp.GetVoices()
        if has_devanagari:
            for i in range(voices.Count):
                if any(k in voices.Item(i).GetDescription() for k in ("Hindi", "Hemant", "Kalpana", "Heera")):
                    sp.Voice = voices.Item(i)
                    break
        else:
            for i in range(voices.Count):
                if "David" in voices.Item(i).GetDescription():
                    sp.Voice = voices.Item(i)
                    break
        sp.Speak(text)
        return True
    except Exception:
        return False

@app.post("/speak")
def speak(req: SpeakReq):
    import threading, re
    def _s():
        try:
            t = req.text.strip()[:1200]
            if not t: return
            clean = re.sub(r"[*_`#>\[\]()]", "", t)
            clean = re.sub(r"https?://\S+", "link", clean)
            clean = re.sub(r"\s+", " ", clean).strip()
            ok = _speak_elevenlabs(clean)
            if not ok:
                _speak_windows(clean)
        except Exception:
            pass
    threading.Thread(target=_s, daemon=True).start()
    return {"ok": True}

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000, log_level="info")