"""Real text extraction + validation for uploaded files (PDF, DOCX, TXT, CSV, images via OCR)."""
import io
import re

import pandas as pd
import pytesseract
from docx import Document
from fastapi import HTTPException, UploadFile
from PIL import Image
from pypdf import PdfReader

from ..config import settings

if settings.TESSERACT_CMD:
    pytesseract.pytesseract.tesseract_cmd = settings.TESSERACT_CMD

ALLOWED = {
    "syllabus": {".pdf", ".jpg", ".jpeg", ".png", ".csv", ".docx", ".txt"},
    "notes": {".pdf", ".docx", ".txt"},
    "questions": {".pdf", ".docx", ".txt", ".csv"},
    "any": {".pdf", ".jpg", ".jpeg", ".png", ".csv", ".docx", ".txt"},
}


def extract_text(file: UploadFile, kind: str = "syllabus") -> str:
    name = (file.filename or "").lower()
    ext = "." + name.rsplit(".", 1)[-1] if "." in name else ""
    if ext == ".doc":
        raise HTTPException(400, "Old .doc files are not supported. Open it in Word and Save As .docx.")
    if ext not in ALLOWED[kind]:
        raise HTTPException(400, f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED[kind]))}")

    data = file.file.read()
    if not data:
        raise HTTPException(400, "The uploaded file is empty.")
    if len(data) > settings.MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(413, f"File too large. Maximum size is {settings.MAX_UPLOAD_MB} MB.")

    try:
        if ext == ".pdf":
            text = "\n".join((p.extract_text() or "") for p in PdfReader(io.BytesIO(data)).pages)
        elif ext == ".docx":
            doc = Document(io.BytesIO(data))
            parts = [p.text for p in doc.paragraphs]
            for table in doc.tables:
                for row in table.rows:
                    parts.append(" | ".join(c.text for c in row.cells))
            text = "\n".join(parts)
        elif ext == ".txt":
            text = data.decode("utf-8", errors="ignore")
        elif ext == ".csv":
            text = pd.read_csv(io.BytesIO(data)).to_string(index=False)
        else:  # images -> OCR
            try:
                text = pytesseract.image_to_string(Image.open(io.BytesIO(data)))
            except pytesseract.TesseractNotFoundError:
                raise HTTPException(
                    500,
                    "Tesseract OCR is not installed. Install it and set TESSERACT_CMD in backend/.env.",
                )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(422, "Could not read this file. It may be corrupted or password protected.")

    text = clean_text(text)
    if len(text) < 20:
        raise HTTPException(
            422,
            "No readable text was found. If this is a scanned PDF, upload it as JPG/PNG images so OCR can read it.",
        )
    return text


def clean_text(text: str) -> str:
    text = text.replace("\x00", " ").replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n\s*\d{1,3}\s*\n", "\n", text)  # lone page numbers
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()
