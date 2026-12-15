@echo off
title RAONE HUD - AI Brain Server
cd /d "%~dp0"

echo ============================================
echo   Starting RAONE AI Brain...
echo ============================================

:: Activate the virtual environment
call .venv\Scripts\activate

:: Open Chrome to the HUD
start "" "http://localhost:8000"

:: Start the FastAPI brain
python -m uvicorn server:app
pause