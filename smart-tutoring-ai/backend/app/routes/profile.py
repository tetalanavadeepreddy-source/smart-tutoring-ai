from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException

from ..firebase_config import db, firebase_auth
from ..models.schemas import ProfileIn
from ..security import current_user
from ..utils.helpers import now

router = APIRouter(tags=["profile"])


def _profile(user: dict) -> dict:
    ref = db.collection("student_profiles").document(user["uid"])
    snap = ref.get()
    if not snap.exists:
        data = {"uid": user["uid"], "exam_date": None, "daily_target_hours": 4, "created": now()}
        ref.set(data)
        return data
    return snap.to_dict()


@router.get("/profile")
def get_profile(user: dict = Depends(current_user)):
    p = _profile(user)
    return {
        "uid": user["uid"],
        "email": user.get("email"),
        "full_name": user.get("name") or "",
        "exam_date": p.get("exam_date"),
        "daily_target_hours": p.get("daily_target_hours", 4),
    }


@router.put("/profile")
def update_profile(body: ProfileIn, user: dict = Depends(current_user)):
    uid = user["uid"]
    updates = {}
    if body.exam_date is not None:
        if body.exam_date == "":
            updates["exam_date"] = None
        else:
            try:
                date.fromisoformat(body.exam_date)
            except ValueError:
                raise HTTPException(400, "Exam date must look like 2026-12-31.")
            updates["exam_date"] = body.exam_date
    if body.daily_target_hours is not None:
        updates["daily_target_hours"] = body.daily_target_hours
    _profile(user)
    if updates:
        db.collection("student_profiles").document(uid).update(updates)
    if body.full_name:
        firebase_auth.update_user(uid, display_name=body.full_name)
        db.collection("users").document(uid).set({"full_name": body.full_name}, merge=True)
    return {"ok": True}


@router.get("/dashboard")
def dashboard(user: dict = Depends(current_user)):
    uid = user["uid"]
    p = _profile(user)

    tts = [d.to_dict() | {"id": d.id} for d in db.collection("timetables").where("uid", "==", uid).stream()]
    tts.sort(key=lambda t: t.get("created", 0), reverse=True)
    tt = tts[0] if tts else None

    progress = {d.to_dict()["date"]: d.to_dict() for d in db.collection("study_progress").where("uid", "==", uid).stream()}
    today = date.today()
    chart = []
    for i in range(6, -1, -1):
        d = (today - timedelta(days=i)).isoformat()
        chart.append({"date": d[5:], "hours": round(progress.get(d, {}).get("minutes_completed", 0) / 60, 2)})

    completion = 0
    pending_today = []
    daily_target = p.get("daily_target_hours", 4)
    exam_date = p.get("exam_date")
    if tt:
        s = tt["summary"]
        done = s.get("already_completed", 0) + sum(
            1 for day in tt["days"] for it in day["items"] if it["type"] == "study" and it["completed"]
        )
        completion = round(done / max(1, s["total_topics"]) * 100)
        daily_target = tt.get("daily_hours", daily_target)
        exam_date = exam_date or tt.get("exam_date")
        for day in tt["days"]:
            if day["date"] == today.isoformat():
                pending_today = [it for it in day["items"] if it["type"] in ("study", "revision") and not it["completed"]]

    days_left = None
    if exam_date:
        try:
            days_left = (date.fromisoformat(exam_date) - today).days
        except ValueError:
            pass

    acts = [d.to_dict() for d in db.collection("activities").where("uid", "==", uid).stream()]
    acts.sort(key=lambda a: a.get("created", 0), reverse=True)

    quizzes = [d.to_dict() for d in db.collection("quiz_results").where("uid", "==", uid).stream()]
    avg_quiz = round(sum(q["percentage"] for q in quizzes) / len(quizzes)) if quizzes else None

    return {
        "name": user.get("name") or "",
        "email": user.get("email"),
        "exam_date": exam_date,
        "days_left": days_left,
        "daily_target_hours": daily_target,
        "completed_hours_today": round(progress.get(today.isoformat(), {}).get("minutes_completed", 0) / 60, 2),
        "syllabus_completion": completion,
        "has_timetable": tt is not None,
        "pending_today": pending_today[:6],
        "chart": chart,
        "recent_activities": acts[:8],
        "quiz_average": avg_quiz,
        "quizzes_taken": len(quizzes),
    }
