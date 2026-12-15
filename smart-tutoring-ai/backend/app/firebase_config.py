import firebase_admin
from firebase_admin import auth as firebase_auth
from firebase_admin import credentials, firestore

from .config import settings

if not firebase_admin._apps:
    cred = credentials.Certificate(
        {
            "type": "service_account",
            "project_id": settings.FIREBASE_PROJECT_ID,
            "client_email": settings.FIREBASE_CLIENT_EMAIL,
            "private_key": settings.FIREBASE_PRIVATE_KEY.replace("\\n", "\n"),
            "token_uri": "https://oauth2.googleapis.com/token",
        }
    )
    firebase_admin.initialize_app(cred)

db = firestore.client()
__all__ = ["db", "firebase_auth"]
