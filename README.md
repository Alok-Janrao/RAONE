# RAONE — Your Personal AI Interface
### Powered by AION — The Intelligence Behind MAYA

> "Your World. In Your View."

RAONE is a fully local, voice-controlled personal AI assistant with a 3D neural HUD. It combines a swappable AI brain, real-time speech recognition, cinematic voice synthesis, live web search, and OS-level automation into one interface.

![RAONE HUD](screenshot.png)

---

## ✨ Features

- **3D Neural Brain HUD** — Three.js brain with live CPU/RAM stats
- **Continuous Wake Word Mode** — Say **"Lankesh"** once, then keep talking
- **Stop Word** — Say **"So jao / Stop / Band karo"** to sleep
- **Voice Recognition** — Whisper via Groq
- **Cinematic Voice** — ElevenLabs multilingual voice (English / Marathi / Hindi)
- **Live Web Search** — Auto-searches DuckDuckGo for current facts
- **System Control** — Lock PC, screenshots, volume control
- **App & Web Launcher** — Open apps and websites
- **Real Timers & Clock Alarms** — Speaks aloud when time is up
- **Bilingual Persona** — Speaks English, Marathi, and Hindi naturally

---

## 🧠 Tech Stack

| Layer | Technology |
|---|---|
| Backend | Python, FastAPI, Uvicorn |
| Brain | Groq (GPT-OSS 120B) |
| Speech-to-Text | Groq Whisper |
| Text-to-Speech | ElevenLabs Multilingual v2 |
| Frontend | HTML, CSS, JavaScript |
| 3D HUD | Three.js |
| Web Search | DuckDuckGo (`ddgs`) |
| System Tools | `pyautogui`, `psutil`, `win32com` |

---

## 🚀 Quick Start

### 1. Clone the repo
```bash
git clone https://github.com/YOUR_USERNAME/RAONE.git
cd RAONE