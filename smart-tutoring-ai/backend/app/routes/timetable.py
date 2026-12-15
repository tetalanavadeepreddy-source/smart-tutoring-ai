from datetime import date

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile

from ..firebase_config import db
from ..models.schemas import CompleteIn, RegenerateIn
from ..security import current_user
from ..services import document_processor, timetable_generator as tg
from ..utils.helpers import log_activity, new_id, now, owned_doc

router = APIRouter(prefix="/timetable", tags=["timetable"])

MODES = {"scratch", "revision"}
DIFFS = {"easy", "medium", "hard"}
PREFS = {"morning", "afternoon", "evening", "night", ""}


def _parse_date(s: str) -> date:
    try:
        d = date.fromisoformat(s)
    except ValueError:
        raise HTTPException(400, "Exam date must look like 2026-12-31.")
    if (d - date.today()).days < 1:
        raise HTTPException(400, "Exam date must be in the future (at least tomorrow).")
    return d


def _check(mode: str, difficulty: str, pref: str | None):
    if mode not in MODES:
        raise HTTPException(400, "Mode must be 'scratch' or 'revision'.")
    if difficulty not in DIFFS:
        raise HTTPException(400, "Difficulty must be easy, medium or hard.")
    if (pref or "") not in PREFS:
        raise HTTPException(400, "Preferred time must be morning, afternoon, evening or night.")


def _save(uid: str, syllabus_id: str, topics: list[dict], params: dict, carried: set[str], title: str) -> dict:
    exam = date.fromisoformat(params["exam_date"])
    result = tg.build_timetable(
        topics, exam, params["daily_hours"], params["mode"], params["preferred_time"], params["difficulty"], carried
    )
    tid = new_id()
    doc = {
        "uid": uid,
        "title": title,
        "syllabus_id": syllabus_id,
        **params,
        "carried_keys": sorted(carried),
        "days": result["days"],
        "summary": result["summary"],
        "created": now(),
        "updated": now(),
    }
    db.collection("timetables").document(tid).set(doc)
    return {"id": tid, **doc}


@router.post("/generate")
def generate(
    file: UploadFile = File(...),
    exam_date: str = Form(...),
    daily_hours: float = Form(...),
    mode: str = Form("scratch"),
    subject_name: str = Form(""),
    preferred_time: str = Form(""),
    difficulty: str = Form("medium"),
    user: dict = Depends(current_user),
):
    uid = user["uid"]
    d = _parse_date(exam_date)
    if not 1 <= daily_hours <= 12:
        raise HTTPException(400, "Daily study hours must be between 1 and 12.")
    _check(mode, difficulty, preferred_time)

    text = document_processor.extract_text(file, "syllabus")
    topics = tg.extract_topics(text, subject_name.strip())
    if not topics:
        raise HTTPException(422, "No topics could be found in this syllabus. Try a clearer file.")

    sid = new_id()
    db.collection("syllabus").document(sid).set(
        {"uid": uid, "filename": file.filename, "topics": topics, "text_preview": text[:3000], "created": now()}
    )
    params = {
        "exam_date": d.isoformat(), "daily_hours": daily_hours, "mode": mode,
        "preferred_time": preferred_time, "difficulty": difficulty, "subject_hint": subject_name.strip(),
    }
    title = subject_name.strip() or (file.filename or "Study timetable")
    try:
        tt = _save(uid, sid, topics, params, set(), title)
    except ValueError as e:
        raise HTTPException(400, str(e))
    log_activity(uid, f"Generated a timetable for {title} ({len(topics)} topics)", "timetable")
    return tt


@router.post("/{tid}/regenerate")
def regenerate(tid: str, body: RegenerateIn, user: dict = Depends(current_user)):
    uid = user["uid"]
    old = owned_doc("timetables", tid, uid)
    if not old:
        raise HTTPException(404, "Timetable not found.")
    d = _parse_date(body.exam_date)
    _check(body.mode, body.difficulty, body.preferred_time)
    syl = owned_doc("syllabus", old["syllabus_id"], uid)
    if not syl:
        raise HTTPException(404, "The original syllabus was not found. Upload it again.")

    carried = set(old.get("carried_keys", []))
    for day in old["days"]:
        for it in day["items"]:
            if it["type"] == "study" and it["completed"] and it.get("key"):
                carried.add(it["key"])
    params = {
        "exam_date": d.isoformat(), "daily_hours": body.daily_hours, "mode": body.mode,
        "preferred_time": body.preferred_time or "", "difficulty": body.difficulty,
        "subject_hint": old.get("subject_hint", ""),
    }
    try:
        tt = _save(uid, old["syllabus_id"], syl["topics"], params, carried, old["title"])
    except ValueError as e:
        raise HTTPException(400, str(e))
    db.collection("timetables").document(tid).delete()
    log_activity(uid, f"Regenerated timetable '{old['title']}' (completed topics kept)", "timetable")
    return tt


@router.get("/latest")
def latest(user: dict = Depends(current_user)):
    docs = [d.to_dict() | {"id": d.id} for d in db.collection("timetables").where("uid", "==", user["uid"]).stream()]
    if not docs:
        return None
    return max(docs, key=lambda t: t.get("created", 0))


@router.get("/{tid}/pdf")
def pdf(tid: str, user: dict = Depends(current_user)):
    tt = owned_doc("timetables", tid, user["uid"])
    if not tt:
        raise HTTPException(404, "Timetable not found.")
    return Response(
        tg.timetable_pdf(tt),
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="timetable.pdf"'},
    )


@router.patch("/{tid}/items/{item_id}")
def complete_item(tid: str, item_id: str, body: CompleteIn, user: dict = Depends(current_user)):
    uid = user["uid"]
    tt = owned_doc("timetables", tid, uid)
    if not tt:
        raise HTTPException(404, "Timetable not found.")
    for day in tt["days"]:
        for it in day["items"]:
            if it["id"] == item_id:
                if it["type"] not in ("study", "revision"):
                    raise HTTPException(400, "Only study and revision tasks can be ticked.")
                it["completed"] = body.completed
                done = [x for x in day["items"] if x["type"] in ("study", "revision") and x["completed"]]
                total = [x for x in day["items"] if x["type"] in ("study", "revision")]
                db.collection("study_progress").document(f"{uid}_{day['date']}").set(
                    {
                        "uid": uid, "date": day["date"], "timetable_id": tid,
                        "minutes_completed": sum(x["minutes"] for x in done),
                        "tasks_completed": len(done), "tasks_total": len(total), "updated": now(),
                    }
                )
                db.collection("timetables").document(tid).update({"days": tt["days"], "updated": now()})
                if body.completed:
                    log_activity(uid, f"Completed: {it['topic']}", "study")
                return {"ok": True, "day_minutes_completed": sum(x["minutes"] for x in done)}
    raise HTTPException(404, "Task not found.")


@router.delete("/{tid}")
def delete(tid: str, user: dict = Depends(current_user)):
    if not owned_doc("timetables", tid, user["uid"]):
        raise HTTPException(404, "Timetable not found.")
    db.collection("timetables").document(tid).delete()
    return {"ok": True}
