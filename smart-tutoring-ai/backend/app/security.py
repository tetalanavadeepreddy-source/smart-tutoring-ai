"""Protects private endpoints: every request must carry a Firebase ID token."""
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .firebase_config import firebase_auth

bearer = HTTPBearer(auto_error=False)


def current_user(cred: HTTPAuthorizationCredentials = Depends(bearer)) -> dict:
    if cred is None:
        raise HTTPException(401, "Please sign in first.")
    try:
        decoded = firebase_auth.verify_id_token(cred.credentials)
    except Exception:
        raise HTTPException(401, "Your session expired. Please sign in again.")
    return decoded  # has "uid", "email", "name"