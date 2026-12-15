from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from ..firebase_config import db
from ..models.schemas import SubmitQuizIn
from ..security import current_user
from ..services import document_processor, quiz_generator
from ..utils.helpers import log_activity, new_id, now, owned_doc

router = APIRouter(prefix="/quiz", tags=["quiz"])


def _inputs(subject: str, topics: str, exam_type: str, num: int):
    subject, topics = subject.strip(), topics.strip()
    if len(subject) < 2 or len(topics) < 3:
        raise HTTPException(400, "Please enter a subject and the topics you have studied.")
    if not 3 <= num <= 30:
        raise HTTPException(400, "Number of questions must be between 3 and 30.")
    return subject, topics, (exam_type.strip() or "General")


def _context(file: UploadFile | None) -> str:
    if file is None or not file.filename:
        return ""
    return document_processor.extract_text(file, "any")


@router.post("/predict")
def predict(
    subject: str = Form(...), topics: str = Form(...), exam_type: str = Form("Semester exam"),
    num_questions: int = Form(10), file: UploadFile | None = File(None),
    user: dict = Depends(current_user),
):
    subject, topics, exam_type = _inputs(subject, topics, exam_type, num_questions)
    result = quiz_generator.predict_questions(subject, topics, exam_type, num_questions, _context(file))
    log_activity(user["uid"], f"Generated practice questions for {subject}", "quiz")
    return result


@router.post("/generate")
def generate(
    subject: str = Form(...), topics: str = Form(...), exam_type: str = Form("Semester exam"),
    num_questions: int = Form(10), file: UploadFile | None = File(None),
    user: dict = Depends(current_user),
):
    uid = user["uid"]
    subject, topics, exam_type = _inputs(subject, topics, exam_type, num_questions)
    qs = quiz_generator.generate_mcqs(subject, topics, exam_type, num_questions, _context(file))
    quiz_id = new_id()
    db.collection("quizzes").document(quiz_id).set(  # answers stay on the server until submit
        {"uid": uid, "subject": subject, "topics": topics, "exam_type": exam_type,
         "questions": qs, "submitted": False, "created": now()}
    )
    public = [{k: q[k] for k in ("id", "question", "options", "difficulty", "topic")} for q in qs]
    return {"quiz_id": quiz_id, "subject": subject, "questions": public, "seconds_per_question": 60}


@router.post("/{quiz_id}/submit")
def submit(quiz_id: str, body: SubmitQuizIn, user: dict = Depends(current_user)):
    uid = user["uid"]
    quiz = owned_doc("quizzes", quiz_id, uid)
    if not quiz:
        raise HTTPException(404, "Quiz not found.")
    if quiz["submitted"]:
        raise HTTPException(409, "This quiz was already submitted.")
    qs = quiz["questions"]
    answers = (body.answers + [None] * len(qs))[: len(qs)]

    correct = wrong = blank = 0
    weak: dict[str, dict] = {}
    review = []
    for q, a in zip(qs, answers):
        ok = a is not None and a == q["correct_index"]
        if a is None:
            blank += 1
        elif ok:
            correct += 1
        else:
            wrong += 1
        t = weak.setdefault(q["topic"], {"topic": q["topic"], "missed": 0, "total": 0})
        t["total"] += 1
        if not ok:
            t["missed"] += 1
        review.append({**q, "selected": a, "is_correct": ok})

    total = len(qs)
    result = {
        "uid": uid, "quiz_id": quiz_id, "subject": quiz["subject"], "total": total,
        "correct": correct, "incorrect": wrong, "unanswered": blank, "score": correct,
        "percentage": round(correct / total * 100), "time_taken_sec": body.time_taken_sec,
        "weak_topics": sorted([w for w in weak.values() if w["missed"]], key=lambda w: -w["missed"]),
        "review": review, "created": now(),
    }
    db.collection("quiz_results").document(new_id()).set(result)
    db.collection("quizzes").document(quiz_id).update({"submitted": True})
    log_activity(uid, f"Quiz on {quiz['subject']}: {correct}/{total} ({result['percentage']}%)", "quiz")
    return result


@router.get("/history")
def history(user: dict = Depends(current_user)):
    docs = [d.to_dict() for d in db.collection("quiz_results").where("uid", "==", user["uid"]).stream()]
    docs.sort(key=lambda d: d["created"])
    return [{k: d[k] for k in ("subject", "total", "correct", "percentage", "time_taken_sec", "created")} for d in docs]
