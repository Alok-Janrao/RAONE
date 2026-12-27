import os
import hashlib
import asyncio
import edge_tts

VOICE_MAP = {
    "hi": "hi-IN-MadhurNeural",
    "mr": "mr-IN-ManoharNeural",
    "en": "en-IN-PrabhatNeural",
}

async def _generate_mp3(text: str, voice: str, output_path: str):
    communicate = edge_tts.Communicate(text, voice)
    await communicate.save(output_path)

def synthesize(text: str, lang: str = "en") -> str:
    voice = VOICE_MAP.get(lang, VOICE_MAP["en"])
    file_hash = hashlib.sha256(f"{text}{voice}".encode()).hexdigest()[:12]
    output_dir = os.path.join(os.path.dirname(__file__), "_tts_cache")
    os.makedirs(output_dir, exist_ok=True)
    output_path = os.path.join(output_dir, f"{file_hash}.mp3")

    if not os.path.exists(output_path):
        try:
            asyncio.run(_generate_mp3(text, voice, output_path))
        except Exception as e:
            print(f"[TTS] Edge-TTS failed: {e}")
            return None
    return output_path