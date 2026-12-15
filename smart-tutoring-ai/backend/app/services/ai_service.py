"""Thin wrapper around the Gemini API (text, JSON and embeddings)."""
import json
import re

from fastapi import HTTPException
from google import genai
from google.genai import types

from ..config import settings

_client = None


def _get_client():
    global _client
    if _client is None:
        if not settings.GEMINI_API_KEY:
            raise HTTPException(500, "GEMINI_API_KEY is missing. Add it to backend/.env and restart.")
        _client = genai.Client(api_key=settings.GEMINI_API_KEY)
    return _client


def _wrap(err: Exception) -> HTTPException:
    msg = str(err)
    if "429" in msg or "quota" in msg.lower():
        return HTTPException(429, "Gemini rate limit reached. Wait a minute and try again.")
    if "API key" in msg or "403" in msg or "401" in msg:
        return HTTPException(500, "Gemini rejected the API key. Check GEMINI_API_KEY in backend/.env.")
    return HTTPException(502, f"AI service error: {msg[:200]}")


def generate_text(prompt: str, system: str | None = None, temperature: float = 0.5) -> str:
    try:
        resp = _get_client().models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(system_instruction=system, temperature=temperature),
        )
    except HTTPException:
        raise
    except Exception as e:
        raise _wrap(e)
    text = (resp.text or "").strip()
    if not text:
        raise HTTPException(502, "The AI returned an empty answer. Please try again.")
    return text


def _parse_json(raw: str):
    raw = raw.strip()
    raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw)
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        match = re.search(r"(\{.*\}|\[.*\])", raw, re.S)
        if match:
            return json.loads(match.group(1))
        raise


def generate_json(prompt: str, system: str | None = None, temperature: float = 0.7):
    try:
        resp = _get_client().models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system,
                temperature=temperature,
                response_mime_type="application/json",
            ),
        )
        return _parse_json(resp.text or "")
    except HTTPException:
        raise
    except json.JSONDecodeError:
        raise HTTPException(502, "The AI answer was not valid JSON. Please try again.")
    except Exception as e:
        raise _wrap(e)


def embed(texts: list[str], task_type: str = "RETRIEVAL_DOCUMENT") -> list[list[float]]:
    """Return one embedding vector per input text."""
    vectors: list[list[float]] = []
    try:
        for i in range(0, len(texts), 90):
            batch = texts[i : i + 90]
            resp = _get_client().models.embed_content(
                model=settings.GEMINI_EMBEDDING_MODEL,
                contents=batch,
                config=types.EmbedContentConfig(task_type=task_type),
            )
            vectors.extend([e.values for e in resp.embeddings])
    except HTTPException:
        raise
    except Exception as e:
        raise _wrap(e)
    return vectors
