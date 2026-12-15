from pydantic import BaseModel, Field


class ProfileIn(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=80)
    exam_date: str | None = None  # YYYY-MM-DD or empty
    daily_target_hours: float | None = Field(default=None, ge=1, le=12)


class RegenerateIn(BaseModel):
    exam_date: str
    daily_hours: float = Field(ge=1, le=12)
    mode: str = "scratch"
    preferred_time: str | None = None
    difficulty: str = "medium"


class CompleteIn(BaseModel):
    completed: bool


class AskIn(BaseModel):
    note_id: str
    question: str = Field(min_length=2, max_length=2000)
    language: str = "English"
    marks: str = "5"
    session_id: str | None = None
    regenerate: bool = False


class SubmitQuizIn(BaseModel):
    answers: list[int | None]
    time_taken_sec: int = Field(ge=0, le=86400)


class AssessIn(BaseModel):
    answers: dict[str, int]


class GameScoreIn(BaseModel):
    game: str
    score: int = Field(ge=0, le=100000)
    time_seconds: int = Field(ge=0, le=86400)
