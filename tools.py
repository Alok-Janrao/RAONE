"""
tools.py — RAONE's skills (wide web search with Tavily + DuckDuckGo fallback, file reading, voice I/O)
"""

import os
import re


# ---------- Wide Web Search (Tavily primary + DuckDuckGo fallback) ----------

def web_search(query: str, max_results: int = 3) -> str:
    """
    Wide search for RAONE.
    1) Tries Tavily (AI-optimized, 1000 free/month) if TAVILY_API_KEY is set.
    2) Falls back to DuckDuckGo if Tavily fails or key is missing.
    Returns formatted results or error string.
    """
    # --- 1. Tavily ---
    api_key = os.environ.get("TAVILY_API_KEY")
    if api_key:
        try:
            from tavily import TavilyClient
            client = TavilyClient(api_key=api_key)
            response = client.search(query=query, max_results=max_results)
            results = response.get("results", [])
            if results:
                lines = []
                for i, r in enumerate(results, 1):
                    title = r.get("title", "No title")
                    url = r.get("url", "")
                    snippet = r.get("content", "") or r.get("snippet", "")
                    lines.append(f"[{i}] {title}\n    URL: {url}\n    Snippet: {snippet}")
                print(f"[WEB] Tavily returned {len(results)} results for: {query}")
                return "\n\n".join(lines)
            else:
                print(f"[WEB] Tavily returned no results for: {query}")
        except Exception as e:
            print(f"[WEB] Tavily failed: {e} — falling back to DuckDuckGo")

    # --- 2. DuckDuckGo Fallback ---
    try:
        from ddgs import DDGS
    except ImportError:
        try:
            from duckduckgo_search import DDGS
        except ImportError:
            return "[Web search failed: neither Tavily nor ddgs is installed]"

    try:
        results = []
        with DDGS() as ddgs:
            for i, r in enumerate(ddgs.text(query, max_results=max_results), 1):
                title = r.get("title", "No title")
                url = r.get("href", "") or r.get("url", "")
                snippet = r.get("body", "") or r.get("description", "")
                results.append(f"[{i}] {title}\n    URL: {url}\n    Snippet: {snippet}")
        if not results:
            return f"No web results found for: {query}"
        print(f"[WEB] DuckDuckGo returned {len(results)} results for: {query}")
        return "\n\n".join(results)
    except Exception as e:
        return f"[Web search failed: {e}]"


# ---------- File reading ----------

TEXT_EXTENSIONS = {
    ".txt", ".md", ".py", ".json", ".csv", ".log", ".html", ".htm",
    ".xml", ".yaml", ".yml", ".ini", ".cfg", ".conf", ".toml",
    ".js", ".ts", ".jsx", ".tsx", ".java", ".c", ".cpp", ".h",
    ".css", ".sql", ".sh", ".bat", ".ps1", ".rb", ".go", ".rs",
    ".php", ".env", ".gitignore",
}

MAX_FILE_CHARS = 200_000


def read_file(path: str) -> tuple[str, str]:
    path = path.strip().strip('"').strip("'")
    if not path:
        return ("", "[No file path given]")
    path = os.path.expanduser(os.path.expandvars(path))
    if not os.path.exists(path):
        return (os.path.basename(path), f"[File not found: {path}]")
    if not os.path.isfile(path):
        return (os.path.basename(path), f"[Not a file: {path}]")

    ext = os.path.splitext(path)[1].lower()
    if ext and ext not in TEXT_EXTENSIONS:
        return (
            os.path.basename(path),
            f"[Unsupported file type: {ext}. Supported: {', '.join(sorted(TEXT_EXTENSIONS))}]",
        )
    try:
        with open(path, "r", encoding="utf-8", errors="replace") as f:
            content = f.read()
    except Exception as e:
        return (os.path.basename(path), f"[Could not read file: {e}]")

    if len(content) > MAX_FILE_CHARS:
        kept = content[:MAX_FILE_CHARS]
        content = kept + f"\n\n[... file truncated at {MAX_FILE_CHARS} chars. Original size: {len(content)} chars.]"
    return (os.path.basename(path), content)


# ---------- Voice I/O ----------

_tts_engine = None


def _get_tts_engine():
    global _tts_engine
    if _tts_engine is None:
        try:
            import pyttsx3
            _tts_engine = pyttsx3.init()
            _tts_engine.setProperty("rate", 175)
            _tts_engine.setProperty("volume", 1.0)
        except Exception:
            return None
    return _tts_engine


def speak(text: str) -> None:
    if not text or not text.strip():
        return
    if len(text) > 1500:
        text = text[:1500] + "... (reply truncated for speech)"
    clean = re.sub(r"[*_`#>\[\]()]", "", text)
    clean = re.sub(r"https?://\S+", "link", clean)
    clean = re.sub(r"\s+", " ", clean).strip()
    engine = _get_tts_engine()
    if engine is None:
        return
    try:
        engine.say(clean)
        engine.runAndWait()
    except RuntimeError:
        global _tts_engine
        _tts_engine = None
        engine = _get_tts_engine()
        if engine:
            try:
                engine.say(clean)
                engine.runAndWait()
            except Exception:
                pass
    except Exception:
        pass


def listen(duration: int = 5) -> str:
    import tempfile
    api_key = os.environ.get("GROQ_API_KEY")
    if not api_key:
        return "[GROQ_API_KEY not set — needed for voice transcription]"
    try:
        import sounddevice as sd
        import soundfile as sf
    except ImportError:
        return "[Voice input needs: pip install sounddevice soundfile]"
    try:
        from groq import Groq
    except ImportError:
        return "[Voice input needs 'groq'. Run: pip install groq]"

    SAMPLE_RATE = 16000
    try:
        audio = sd.rec(int(duration * SAMPLE_RATE), samplerate=SAMPLE_RATE, channels=1, dtype="int16")
        sd.wait()
    except Exception as e:
        return f"[Mic error: {e}]"
    try:
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
            wav_path = tmp.name
        sf.write(wav_path, audio, SAMPLE_RATE)
    except Exception as e:
        return f"[Could not save audio: {e}]"
    try:
        client = Groq(api_key=api_key)
        with open(wav_path, "rb") as f:
            transcript = client.audio.transcriptions.create(
                file=(os.path.basename(wav_path), f.read()),
                model="whisper-large-v3-turbo",
                response_format="text",
            )
        return transcript.strip() if isinstance(transcript, str) else str(transcript).strip()
    except Exception as e:
        return f"[Transcription error: {e}]"
    finally:
        try:
            os.remove(wav_path)
        except Exception:
            pass