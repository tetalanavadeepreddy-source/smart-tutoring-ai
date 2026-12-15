"""Question prediction + MCQ generation with Gemini (no hardcoded questions)."""
import random

from fastapi import HTTPException

from . import ai_service

DIFFS = {"easy", "medium", "hard"}


def _context_block(context_text: str) -> str:
    if not context_text:
        return ""
    return f"\nUse this uploaded material as the main source:\n\"\"\"\n{context_text[:12000]}\n\"\"\"\n"


def predict_questions(subject: str, topics: str, exam_type: str, count: int, context_text: str) -> dict:
    prompt = f"""You are an experienced examiner for "{exam_type}" exams.
Subject: {subject}
Topics the student has studied: {topics}
{_context_block(context_text)}
Create PRACTICE questions the student is likely to benefit from. These are suggestions, not guaranteed exam questions.
Return JSON exactly like:
{{"important_concepts":["..."],
 "short_answer":[{{"question":"...","difficulty":"easy|medium|hard","topic":"..."}}],
 "long_answer":[{{"question":"...","difficulty":"easy|medium|hard","topic":"..."}}],
 "practice_questions":[{{"question":"...","difficulty":"easy|medium|hard","topic":"..."}}]}}
Counts: about {count} items in total across short_answer and long_answer (roughly 60% short, 40% long),
8-10 important_concepts, and {max(5, count // 2)} practice_questions. Mix the difficulty levels. Variation seed: {random.randint(1, 99999)}"""
    data = ai_service.generate_json(prompt, temperature=0.9)

    def clean(lst):
        out = []
        for q in lst or []:
            if isinstance(q, dict) and q.get("question"):
                d = str(q.get("difficulty", "medium")).lower()
                out.append({"question": str(q["question"]), "difficulty": d if d in DIFFS else "medium",
                            "topic": str(q.get("topic", subject))})
        return out

    return {
        "important_concepts": [str(c) for c in data.get("important_concepts", [])][:12],
        "short_answer": clean(data.get("short_answer")),
        "long_answer": clean(data.get("long_answer")),
        "practice_questions": clean(data.get("practice_questions")),
        "disclaimer": "These are practice suggestions based on your topics. They are not guaranteed exam questions.",
    }


def _valid_mcq(q) -> bool:
    return (
        isinstance(q, dict)
        and q.get("question")
        and isinstance(q.get("options"), list)
        and len(q["options"]) == 4
        and len({str(o).strip() for o in q["options"]}) == 4
        and isinstance(q.get("correct_index"), int)
        and 0 <= q["correct_index"] <= 3
    )


def generate_mcqs(subject: str, topics: str, exam_type: str, count: int, context_text: str) -> list[dict]:
    collected: list[dict] = []
    for _ in range(2):  # one retry if the AI returns too few valid questions
        need = count - len(collected)
        if need <= 0:
            break
        avoid = "\n".join(f"- {q['question']}" for q in collected[:20])
        prompt = f"""Create {need} multiple-choice questions for a "{exam_type}" exam.
Subject: {subject}
Topics: {topics}
{_context_block(context_text)}
Rules: exactly 4 distinct options, exactly one correct answer, a mix of easy/medium/hard, and a 1-2 sentence explanation.
Do not repeat these questions:
{avoid or "(none)"}
Variation seed: {random.randint(1, 99999)}
Return JSON exactly like:
{{"questions":[{{"question":"...","options":["A","B","C","D"],"correct_index":0,"difficulty":"easy|medium|hard","topic":"...","explanation":"..."}}]}}"""
        data = ai_service.generate_json(prompt, temperature=1.0)
        for q in data.get("questions", []):
            if _valid_mcq(q):
                d = str(q.get("difficulty", "medium")).lower()
                collected.append(
                    {
                        "question": str(q["question"]),
                        "options": [str(o) for o in q["options"]],
                        "correct_index": q["correct_index"],
                        "difficulty": d if d in DIFFS else "medium",
                        "topic": str(q.get("topic") or subject),
                        "explanation": str(q.get("explanation", "")),
                    }
                )
    if not collected:
        raise HTTPException(502, "The AI could not produce valid questions. Please try again.")
    collected = collected[:count]
    for i, q in enumerate(collected):
        q["id"] = i
    return collected
