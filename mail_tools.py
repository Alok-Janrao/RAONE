import os
import base64
from pathlib import Path
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build

HUD = Path(__file__).parent.resolve()
CREDENTIALS_FILE = HUD / "credentials.json"
TOKEN_FILE = HUD / "token.json"

SCOPES = ["https://www.googleapis.com/auth/gmail.readonly"]

def _get_gmail_service():
    creds = None
    if TOKEN_FILE.exists():
        creds = Credentials.from_authorized_user_file(str(TOKEN_FILE), SCOPES)
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            if not CREDENTIALS_FILE.exists():
                raise FileNotFoundError(
                    "credentials.json not found in RAONE-HUD folder. "
                    "Download OAuth Desktop client from Google Cloud Console."
                )
            flow = InstalledAppFlow.from_client_secrets_file(str(CREDENTIALS_FILE), SCOPES)
            creds = flow.run_local_server(port=0)
        TOKEN_FILE.write_text(creds.to_json(), encoding="utf-8")
    return build("gmail", "v1", credentials=creds)

def _headers_map(payload):
    return {h["name"].lower(): h["value"] for h in payload.get("headers", [])}

def _classify(headers, snippet):
    sender = headers.get("from", "").lower()
    subject = headers.get("subject", "").lower()
    text = (subject + " " + snippet).lower()
    list_unsub = "list-unsubscribe" in headers
    precedence = headers.get("precedence", "").lower()
    spammy = list_unsub or precedence in ("bulk", "junk", "list")

    important_kw = ["invoice", "payment", "bank", "otp", "fee", "exam", "deadline",
                    "interview", "offer", "college", "result", "scholarship", "urgent", "alok"]
    spam_kw = ["unsubscribe", "promo", "sale", "discount", "offer ends", "win", "lottery",
               "free", "click here", "limited time", "newsletter"]

    if any(k in text for k in important_kw) and not spammy:
        return "IMPORTANT"
    if any(k in text for k in spam_kw) or spammy:
        return "SPAM"
    return "NORMAL"

def check_emails(max_results: int = 10) -> str:
    """Read latest unread emails and classify them as IMPORTANT / SPAM / NORMAL."""
    try:
        service = _get_gmail_service()
        res = service.users().messages().list(
            userId="me", q="is:unread", maxResults=max_results
        ).execute()
        msgs = res.get("messages", [])
        if not msgs:
            return "No unread emails, Sir."

        important, spam, normal = [], [], []
        for m in msgs:
            full = service.users().messages().get(
                userId="me", id=m["id"], format="metadata",
                metadataHeaders=["From", "Subject", "List-Unsubscribe", "Precedence"]
            ).execute()
            headers = _headers_map(full.get("payload", {}))
            snippet = full.get("snippet", "")
            sender = headers.get("from", "Unknown")
            subject = headers.get("subject", "(no subject)")
            cat = _classify(headers, snippet)

            line = f"- From: {sender} | Subject: {subject}"
            if cat == "IMPORTANT":
                important.append(line)
            elif cat == "SPAM":
                spam.append(line)
            else:
                normal.append(line)

        parts = []
        if important:
            parts.append("IMPORTANT MAILS:\n" + "\n".join(important))
        if spam:
            parts.append("SPAM / PROMOTIONAL MAILS:\n" + "\n".join(spam))
        if normal:
            parts.append("NORMAL MAILS:\n" + "\n".join(normal))
        return "\n\n".join(parts)

    except Exception as e:
        return f"[Email check failed: {e}]"