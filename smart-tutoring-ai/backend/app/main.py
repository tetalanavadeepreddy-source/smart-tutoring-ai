from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .routes import auth, explanator, profile, quiz, stress, timetable

app = FastAPI(title="Smart Tutoring AI", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_ORIGIN, "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (auth, profile, timetable, explanator, quiz, stress):
    app.include_router(r.router)


@app.get("/health")
def health():
    return {"status": "ok"}
