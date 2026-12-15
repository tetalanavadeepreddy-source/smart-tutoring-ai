from fastapi import APIRouter, Depends, HTTPException

from ..firebase_config import db
from ..models.schemas import AssessIn, GameScoreIn
from ..security import current_user
from ..services import stress_analyzer as sa
from ..utils.helpers import log_activity, new_id, now

router = APIRouter(prefix="/stress", tags=["stress"])
GAMES = {"memory", "number_puzzle", "breathing", "focus"}


@router.get("/questions")
def questions(user: dict = Depends(current_user)):
    return sa.QUESTIONS


@router.post("/assess")
def assess(body: AssessIn, user: dict = Depends(current_user)):
    uid = user["uid"]
    for q in sa.QUESTIONS:
        v = body.answers.get(q["id"])
        if v is None or not 1 <= v <= 5:
            raise HTTPException(400, "Please answer every question with a value from 1 to 5.")
    res = sa.score_assessment(body.answers)
    out = {
        **res,
        "recommendations": sa.RECOMMENDATIONS[res["level"]],
        "suggested_games": sa.GAME_SUGGESTIONS[res["level"]],
        "note": sa.personal_note(res["level"], body.answers),
        "disclaimer": "This is a self-reported check-in, not a medical or psychological diagnosis.",
    }
    db.collection("stress_assessments").document(new_id()).set(
        {"uid": uid, "answers": body.answers, **res, "created": now()}
    )
    log_activity(uid, f"Stress check-in: {res['level']} stress", "stress")
    return out


@router.post("/games")
def save_game(body: GameScoreIn, user: dict = Depends(current_user)):
    if body.game not in GAMES:
        raise HTTPException(400, "Unknown game.")
    db.collection("game_scores").document(new_id()).set(
        {"uid": user["uid"], **body.model_dump(), "created": now()}
    )
    log_activity(user["uid"], f"Played {body.game.replace('_', ' ')} (score {body.score})", "game")
    return {"ok": True}


@router.get("/history")
def history(user: dict = Depends(current_user)):
    uid = user["uid"]
    a = [d.to_dict() for d in db.collection("stress_assessments").where("uid", "==", uid).stream()]
    g = [d.to_dict() for d in db.collection("game_scores").where("uid", "==", uid).stream()]
    a.sort(key=lambda x: x["created"])
    g.sort(key=lambda x: x["created"], reverse=True)
    return {
        "assessments": [{k: x[k] for k in ("stress_score", "level", "created")} for x in a],
        "games": [{k: x[k] for k in ("game", "score", "time_seconds", "created")} for x in g[:30]],
    }
