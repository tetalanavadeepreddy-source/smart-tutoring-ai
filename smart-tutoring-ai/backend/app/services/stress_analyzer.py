"""Self-reported stress scoring. This is NOT a medical or psychological diagnosis."""
from . import ai_service

SCALE = ["1", "2", "3", "4", "5"]

QUESTIONS = [
    {"id": "confidence", "text": "How confident do you feel about your preparation?",
     "low": "Not at all", "high": "Very confident", "reverse": True},
    {"id": "exam_stress", "text": "How often do you feel stressed about examinations?",
     "low": "Never", "high": "Almost always", "reverse": False},
    {"id": "concentration", "text": "Are you having difficulty concentrating?",
     "low": "Not at all", "high": "A lot", "reverse": False},
    {"id": "sleep", "text": "How is your sleep quality?",
     "low": "Very poor", "high": "Very good", "reverse": True},
    {"id": "overwhelm", "text": "Do you feel overwhelmed by your syllabus?",
     "low": "Not at all", "high": "Completely", "reverse": False},
    {"id": "breaks", "text": "How often do you take breaks?",
     "low": "Never", "high": "Regularly", "reverse": True},
]

RECOMMENDATIONS = {
    "low": [
        {"title": "Keep your routine", "detail": "Your habits look healthy. Keep a steady daily study schedule."},
        {"title": "Take regular breaks", "detail": "Step away for 5-10 minutes after every 45-50 minutes of study."},
        {"title": "Continue daily revision", "detail": "A short daily revision keeps topics fresh and confidence high."},
    ],
    "moderate": [
        {"title": "Breathing exercise", "detail": "Try the Breathing Exercise game for 2-3 minutes before you study."},
        {"title": "Short meditation", "detail": "Sit quietly for 5 minutes and focus on your breath."},
        {"title": "Take a short walk", "detail": "Ten minutes outdoors can clear your head and improve focus."},
        {"title": "Break big topics into small tasks", "detail": "Use your timetable and tick off one small topic at a time."},
    ],
    "high": [
        {"title": "Pause and rest", "detail": "Take a proper break now: water, a snack, fresh air, away from screens."},
        {"title": "Relaxation exercises", "detail": "Do the Breathing Exercise slowly and repeat it a few times."},
        {"title": "Talk to someone you trust", "detail": "Share how you feel with a friend, family member, teacher or mentor."},
        {"title": "Consider professional support", "detail": "If stress stays high or feels overwhelming, please talk to a school counsellor, doctor or qualified mental health professional."},
    ],
}

GAME_SUGGESTIONS = {
    "low": ["focus", "memory"],
    "moderate": ["breathing", "number_puzzle", "memory"],
    "high": ["breathing"],
}


def score_assessment(answers: dict[str, int]) -> dict:
    total = 0
    for q in QUESTIONS:
        v = int(answers[q["id"]])
        total += (6 - v) if q["reverse"] else v
    pct = round((total - 6) / 24 * 100)
    level = "low" if pct < 34 else ("moderate" if pct < 67 else "high")
    return {"stress_score": pct, "level": level}


def personal_note(level: str, answers: dict[str, int]) -> str | None:
    """Short encouraging message from Gemini. Falls back silently if the AI is unavailable."""
    try:
        prompt = (
            "A student did a self-reported exam stress check. Result: "
            f"{level} stress. Answers (1-5): {answers}. "
            "Write 2-3 warm, encouraging sentences with one practical tip. "
            "Do NOT diagnose any condition or mention disorders. Plain text only."
        )
        return ai_service.generate_text(prompt, temperature=0.8)
    except Exception:
        return None
