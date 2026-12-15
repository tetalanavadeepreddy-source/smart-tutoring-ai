from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from ..firebase_config import db
from ..models.schemas import AskIn
from ..security import current_user
from ..services import ai_service, document_processor, rag_service
from ..utils.helpers import log_activity, new_id, now, owned_doc

router = APIRouter(prefix="/explanator", tags=["explanator"])


def _marks_ok(marks: str) -> str:
    if not marks.isdigit() or not 1 <= int(marks) <= 30:
        raise HTTPException(400, "Marks must be a number between 1 and 30.")
    return marks


@router.post("/notes")
def upload_notes(file: UploadFile = File(...), user: dict = Depends(current_user)):
    uid = user["uid"]
    text = document_processor.extract_text(file, "notes")
    note_id = new_id()
    chunks = rag_service.index_note(uid, note_id, text)
    if chunks == 0:
        raise HTTPException(422, "Not enough text to build a knowledge base from this file.")
    db.collection("uploaded_notes").document(note_id).set(
        {"uid": uid, "filename": file.filename, "chunks": chunks, "characters": len(text), "created": now()}
    )
    log_activity(uid, f"Uploaded notes: {file.filename}", "notes")
    return {"id": note_id, "filename": file.filename, "chunks": chunks}


@router.get("/notes")
def list_notes(user: dict = Depends(current_user)):
    docs = [d.to_dict() | {"id": d.id} for d in db.collection("uploaded_notes").where("uid", "==", user["uid"]).stream()]
    docs.sort(key=lambda d: d.get("created", 0), reverse=True)
    return docs


@router.delete("/notes/{note_id}")
def delete_note(note_id: str, user: dict = Depends(current_user)):
    if not owned_doc("uploaded_notes", note_id, user["uid"]):
        raise HTTPException(404, "Notes not found.")
    rag_service.delete_note(user["uid"], note_id)
    db.collection("uploaded_notes").document(note_id).delete()
    return {"ok": True}


@router.post("/question-bank")
def question_bank(file: UploadFile = File(...), user: dict = Depends(current_user)):
    text = document_processor.extract_text(file, "questions")
    data = ai_service.generate_json(
        'Extract the exam questions from this text. Return JSON: {"questions":[{"question":"...","marks":null}]}. '
        "Use the marks number if the text states it, otherwise null. Maximum 60 questions. Do not invent questions.\n\n"
        + text[:20000],
        temperature=0.1,
    )
    qs = [q for q in data.get("questions", []) if isinstance(q, dict) and q.get("question")]
    if not qs:
        raise HTTPException(422, "No questions were found in this file.")
    return {"questions": qs[:60]}


@router.post("/ask")
def ask(body: AskIn, user: dict = Depends(current_user)):
    uid = user["uid"]
    marks = _marks_ok(body.marks)
    note = owned_doc("uploaded_notes", body.note_id, uid)
    if not note:
        raise HTTPException(404, "Please upload and select your notes first.")

    session = owned_doc("chat_sessions", body.session_id, uid) if body.session_id else None
    if body.session_id and not session:
        raise HTTPException(404, "Chat session not found.")
    sid = body.session_id or new_id()
    messages = session["messages"] if session else []

    if body.regenerate and messages:
        if messages[-1]["role"] == "assistant":
            messages.pop()
        if messages and messages[-1]["role"] == "user":
            messages.pop()

    # follow-up messages are short, so add the previous question to improve retrieval
    query = body.question
    prev_users = [m["content"] for m in messages if m["role"] == "user"]
    if prev_users and len(body.question) < 60:
        query = prev_users[-1] + " " + body.question

    context = rag_service.retrieve(uid, body.note_id, query, k=5)
    if not context:
        raise HTTPException(404, "Nothing was retrieved from your notes. Try re-uploading them.")
    prompt = rag_service.build_prompt(body.question, context, body.language, marks, messages)
    answer = ai_service.generate_text(prompt, temperature=0.4)

    sources = [{"n": i + 1, "chunk": c["chunk"], "score": c["score"], "preview": c["text"][:280]}
               for i, c in enumerate(context)]
    messages.append({"role": "user", "content": body.question, "ts": now()})
    messages.append({"role": "assistant", "content": answer, "sources": sources, "ts": now()})
    db.collection("chat_sessions").document(sid).set(
        {
            "uid": uid, "note_id": body.note_id, "note_name": note["filename"],
            "title": (prev_users[0] if prev_users else body.question)[:60],
            "language": body.language, "marks": marks, "messages": messages,
            "created": session["created"] if session else now(), "updated": now(),
        }
    )
    if not session:
        log_activity(uid, f"Asked the AI Explanator: {body.question[:50]}", "explanator")
    return {"session_id": sid, "answer": answer, "sources": sources}


@router.get("/sessions")
def sessions(user: dict = Depends(current_user)):
    docs = [d.to_dict() | {"id": d.id} for d in db.collection("chat_sessions").where("uid", "==", user["uid"]).stream()]
    docs.sort(key=lambda d: d.get("updated", 0), reverse=True)
    return [{k: d[k] for k in ("id", "title", "note_id", "note_name", "updated")} for d in docs]


@router.get("/sessions/{sid}")
def get_session(sid: str, user: dict = Depends(current_user)):
    s = owned_doc("chat_sessions", sid, user["uid"])
    if not s:
        raise HTTPException(404, "Chat session not found.")
    return s | {"id": sid}


@router.delete("/sessions/{sid}")
def delete_session(sid: str, user: dict = Depends(current_user)):
    if not owned_doc("chat_sessions", sid, user["uid"]):
        raise HTTPException(404, "Chat session not found.")
    db.collection("chat_sessions").document(sid).delete()
    return {"ok": True}
