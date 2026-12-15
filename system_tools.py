import os
import ctypes
import pyautogui
import webbrowser
import threading
import time
import requests
from datetime import datetime, timedelta

def lock_pc():
    try:
        ctypes.windll.user32.LockWorkStation()
        return "PC locked successfully."
    except Exception as e:
        return f"Failed to lock PC: {e}"

def take_screenshot():
    try:
        path = os.path.join(os.path.expanduser("~"), "Desktop", "raone_screenshot.png")
        pyautogui.screenshot(path)
        return "Screenshot saved to Desktop as raone_screenshot.png"
    except Exception as e:
        return f"Failed to take screenshot: {e}"

def volume_up():
    try:
        for _ in range(5):
            pyautogui.press('volumeup')
        return "Volume increased."
    except Exception as e:
        return f"Failed: {e}"

def volume_down():
    try:
        for _ in range(5):
            pyautogui.press('volumedown')
        return "Volume decreased."
    except Exception as e:
        return f"Failed: {e}"

def volume_mute():
    try:
        pyautogui.press('volumemute')
        return "Volume muted."
    except Exception as e:
        return f"Failed: {e}"

def toggle_music():
    try:
        pyautogui.press('playpause')
        return "Toggled music playback."
    except Exception as e:
        return f"Failed to toggle music: {e}"

def next_track():
    try:
        pyautogui.press('nexttrack')
        return "Skipped to the next track."
    except Exception as e:
        return f"Failed to skip track: {e}"

def open_website(url):
    try:
        if not url.startswith("http"):
            url = "https://" + url
        webbrowser.open(url)
        return f"Opened {url} in your browser."
    except Exception as e:
        return f"Failed to open website: {e}"

def open_app(app_name):
    try:
        os.system(f"start {app_name}")
        return f"Attempted to open {app_name}."
    except Exception as e:
        return f"Failed to open app: {e}"

def set_timer(seconds, message="Timer"):
    try:
        seconds = int(seconds)
        def timer_thread():
            time.sleep(seconds)
            try:
                requests.post("http://127.0.0.1:8000/speak", json={"text": f"Sir, your {message} is complete."})
            except Exception as e:
                print(f"[TIMER] Timer finished, but speech failed: {e}")
        t = threading.Thread(target=timer_thread, daemon=True)
        t.start()
        return f"Timer set for {seconds} seconds."
    except Exception as e:
        return f"Failed to set timer: {e}"

def set_alarm(time_str, message="Alarm"):
    """
    time_str format: "HH:MM" (24-hour) e.g. "05:30", "18:45", or "5:30 AM", "5:30 PM"
    """
    try:
        time_str = time_str.strip().upper()
        # Try parsing 24h or 12h formats
        parsed = None
        for fmt in ("%H:%M", "%I:%M %p", "%I %p", "%H"):
            try:
                parsed = datetime.strptime(time_str, fmt)
                break
            except ValueError:
                continue
        if parsed is None:
            return f"Could not understand the time '{time_str}'. Please use HH:MM like 05:30 or 5:30 PM."

        now = datetime.now()
        target = now.replace(hour=parsed.hour, minute=parsed.minute, second=0, microsecond=0)
        if target <= now:
            # If the time has already passed today, set it for tomorrow
            target += timedelta(days=1)

        seconds = (target - now).total_seconds()

        def alarm_thread():
            time.sleep(seconds)
            try:
                requests.post("http://127.0.0.1:8000/speak", json={"text": f"Sir, your {message} has rung."})
            except Exception as e:
                print(f"[ALARM] Alarm finished, but speech failed: {e}")

        t = threading.Thread(target=alarm_thread, daemon=True)
        t.start()
        return f"Alarm set for {target.strftime('%I:%M %p')}."
    except Exception as e:
        return f"Failed to set alarm: {e}"

AVAILABLE_TOOLS = {
    "lock_pc": lock_pc,
    "take_screenshot": take_screenshot,
    "volume_up": volume_up,
    "volume_down": volume_down,
    "volume_mute": volume_mute,
    "toggle_music": toggle_music,
    "next_track": next_track,
    "open_website": open_website,
    "open_app": open_app,
    "set_timer": set_timer,
    "set_alarm": set_alarm
}