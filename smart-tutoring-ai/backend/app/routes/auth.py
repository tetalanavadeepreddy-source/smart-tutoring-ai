"""Login/registration happen in the browser with the Firebase SDK.
This router only prepares the student's Firestore documents after they sign in."""
from fastapi import APIRouter, Depends

from ..firebase_config import db
from ..security import current_user
from ..utils.helpers import now

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/init")
def init_user(user: dict = Depends(current_user)):
    """Safe to call many times: creates users + student_profiles documents on first login."""
    uid = user["uid"]
    db.collection("users").document(uid).set(
        {"uid": uid, "full_name": user.get("name", ""), "email": user.get("email"), "created": now()},
        merge=True,
    )
    prof = db.collection("student_profiles").document(uid)
    if not prof.get().exists:
        prof.set({"uid": uid, "exam_date": None, "daily_target_hours": 4, "created": now()})
    return {"ok": True}


@router.get("/me")
def me(user: dict = Depends(current_user)):
    return {"uid": user["uid"], "email": user.get("email"), "name": user.get("name")}