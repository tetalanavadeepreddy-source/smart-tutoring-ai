import time
import uuid

from ..firebase_config import db


def new_id() -> str:
    return uuid.uuid4().hex[:20]


def now() -> float:
    return time.time()


def log_activity(uid: str, text: str, kind: str = "general") -> None:
    db.collection("activities").document(new_id()).set(
        {"uid": uid, "text": text, "kind": kind, "created": now()}
    )


def owned_doc(collection: str, doc_id: str, uid: str):
    """Return a Firestore doc dict only if it belongs to uid, else None."""
    snap = db.collection(collection).document(doc_id).get()
    if not snap.exists:
        return None
    data = snap.to_dict()
    if data.get("uid") != uid:
        return None
    return data
