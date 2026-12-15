from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .routes import auth, explanator, profile, quiz, stress, timetable

# Initialize FastAPI application
app = FastAPI(
    title="Smart Tutoring AI",
    version="1.0.0"
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        settings.FRONTEND_ORIGIN,
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://smart-tutoring-two.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API routers
for router in (
    auth,
    profile,
    timetable,
    explanator,
    quiz,
    stress
):
    app.include_router(router.router)


# Health check endpoint
@app.get("/health")
def health():
    return {"status": "ok"}