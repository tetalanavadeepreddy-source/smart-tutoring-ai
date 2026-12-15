"""Syllabus -> topics (Gemini) -> day-by-day timetable (deterministic scheduler)."""
import re
from datetime import date, datetime, timedelta
from xml.sax.saxutils import escape

from . import ai_service

BASE_MIN = 40
DIFF_MULT = {1: 0.8, 2: 1.0, 3: 1.4}
OVERALL_MULT = {"easy": 0.85, "medium": 1.0, "hard": 1.2}
START_TIME = {"morning": (7, 0), "afternoon": (14, 0), "evening": (18, 0), "night": (20, 0)}
STUDY_RATIO = 0.83  # share of each hour that is study (rest = breaks)


# ---------------------------------------------------------------- 1. extraction
def extract_topics(text: str, default_subject: str = "") -> list[dict]:
    """Ask Gemini to turn raw syllabus text into subjects -> chapters -> topics."""
    slices = [text[i : i + 22000] for i in range(0, min(len(text), 88000), 22000)]
    topics: list[dict] = []
    for part in slices:
        prompt = f"""Read this syllabus text and extract its structure.
Return JSON exactly like:
{{"subjects":[{{"name":"...","chapters":[{{"name":"...","topics":[{{"name":"...","difficulty":1,"importance":2}}]}}]}}]}}
- difficulty: 1=easy, 2=medium, 3=hard.  importance: 1=low, 2=normal, 3=high exam weight.
- Use units/modules as chapters when there are no chapters. Keep names short. Do not invent topics that are not in the text.
- If no subject name is visible use "{default_subject or 'General'}".

SYLLABUS TEXT:
{part}"""
        data = ai_service.generate_json(prompt, temperature=0.2)
        for s in data.get("subjects", []):
            for c in s.get("chapters", []):
                for t in c.get("topics", []):
                    name = str(t.get("name", "")).strip()
                    if not name:
                        continue
                    topics.append(
                        {
                            "subject": str(s.get("name") or default_subject or "General").strip(),
                            "chapter": str(c.get("name") or "General").strip(),
                            "topic": name,
                            "difficulty": min(3, max(1, int(t.get("difficulty", 2) or 2))),
                            "importance": min(3, max(1, int(t.get("importance", 2) or 2))),
                        }
                    )
    # de-duplicate
    seen, unique = set(), []
    for t in topics:
        k = topic_key(t)
        if k not in seen:
            seen.add(k)
            unique.append(t)
    return unique


def topic_key(t: dict) -> str:
    return re.sub(r"\s+", " ", f"{t['subject']}|{t['chapter']}|{t['topic']}".lower()).strip()


def _round5(x: float) -> int:
    return max(15, int(round(x / 5.0)) * 5)


def estimate_minutes(t: dict, mode: str, difficulty: str) -> int:
    m = BASE_MIN * DIFF_MULT[t["difficulty"]] * (1 + 0.1 * (t["importance"] - 2))
    m *= OVERALL_MULT.get(difficulty, 1.0)
    if mode == "revision":
        m *= 0.5
    return _round5(m)


# ---------------------------------------------------------------- 2. scheduling
def _pack(queue: list[dict], caps: list[int]):
    days = [[] for _ in caps]
    p = 0
    for di, cap in enumerate(caps):
        rem = cap
        while p < len(queue):
            m = queue[p]["minutes"]
            if m > rem + 5 and days[di]:
                break
            days[di].append(queue[p])
            rem -= m
            p += 1
            if rem <= 5:
                break
    return days, queue[p:]


def _fmt(dt: datetime) -> str:
    return dt.strftime("%H:%M")


def _build_items(day_no: int, day_date: date, entries: list[dict], start: tuple[int, int]) -> list[dict]:
    cur = datetime.combine(day_date, datetime.min.time()).replace(hour=start[0], minute=start[1])
    items = []
    for idx, e in enumerate(entries):
        end = cur + timedelta(minutes=e["minutes"])
        items.append(
            {
                "id": f"d{day_no}-{len(items)}",
                "type": e["type"],
                "key": e.get("key"),
                "subject": e.get("subject", ""),
                "chapter": e.get("chapter", ""),
                "topic": e.get("topic", ""),
                "minutes": e["minutes"],
                "start": _fmt(cur),
                "end": _fmt(end),
                "completed": False,
            }
        )
        cur = end
        if idx < len(entries) - 1:
            b = 5 if e["minutes"] <= 20 else 10
            items.append(
                {
                    "id": f"d{day_no}-{len(items)}",
                    "type": "break",
                    "subject": "",
                    "chapter": "",
                    "topic": "Break: stretch, drink water",
                    "minutes": b,
                    "start": _fmt(cur),
                    "end": _fmt(cur + timedelta(minutes=b)),
                    "completed": False,
                }
            )
            cur += timedelta(minutes=b)
    return items


def build_timetable(
    topics: list[dict],
    exam_date: date,
    daily_hours: float,
    mode: str,
    preferred_time: str | None,
    difficulty: str,
    completed_keys: set[str],
) -> dict:
    today = date.today()
    days_avail = (exam_date - today).days
    if days_avail < 1:
        raise ValueError("The exam date must be at least 1 day after today.")

    start = START_TIME.get((preferred_time or "").lower(), (9, 0))
    effective = int(daily_hours * 60 * STUDY_RATIO)
    rev_frac = 0.15 if mode == "revision" else 0.2

    final_rev = 0 if days_avail < 5 else (1 if days_avail < 14 else 2)
    types = []
    for i in range(days_avail):
        if i >= days_avail - final_rev:
            types.append("final_revision")
        elif days_avail >= 10 and (i + 1) % 7 == 0:
            types.append("buffer")
        else:
            types.append("study")
    study_idx = [i for i, t in enumerate(types) if t == "study"]
    n_study = len(study_idx)
    new_cap = int(effective * (1 - rev_frac))
    caps = [new_cap] * n_study

    pending = []
    for t in topics:
        k = topic_key(t)
        if k in completed_keys:
            continue
        pending.append({**t, "key": k, "base_minutes": estimate_minutes(t, mode, difficulty)})

    original_total = sum(p["base_minutes"] for p in pending)
    total_cap = new_cap * n_study

    def scaled(f: float) -> list[dict]:
        return [{**p, "minutes": _round5(p["base_minutes"] * f) if f < 1 else p["base_minutes"]} for p in pending]

    factor = 1.0
    while True:
        queue = scaled(factor)
        packed, left = _pack(queue, caps)
        if not left or factor <= 0.75:
            break
        factor = round(factor - 0.05, 2)

    deferred: list[dict] = []
    if left:  # still does not fit -> drop least important topics
        queue = scaled(0.75)
        while left and queue:
            drop = min(range(len(queue)), key=lambda i: (queue[i]["importance"], -i))
            deferred.append(queue.pop(drop))
            packed, left = _pack(queue, caps)

    required_hours = 0.0
    if n_study and original_total:
        required_hours = original_total / ((1 - rev_frac) * STUDY_RATIO * 60 * n_study)
        required_hours = min(24.0, round(required_hours * 2 + 0.49) / 2)  # round up to 0.5

    # ---- spaced daily revision
    rev_cap = int(effective * rev_frac)
    learned: list[dict] = []
    unrevised: list[dict] = []
    study_entries: dict[int, list[dict]] = {}
    for si, day_i in enumerate(study_idx):
        entries = []
        # new topics
        for t in packed[si]:
            entries.append({**t, "type": "study"})
        # revision of topics from earlier days
        used = 0
        while unrevised and used < rev_cap:
            r = unrevised.pop(0)
            m = min(25, max(10, _round5(r["minutes"] * 0.35)))
            if used + m > rev_cap + 5:
                unrevised.insert(0, r)
                break
            entries.append({**r, "type": "revision", "minutes": m, "topic": f"Revise: {r['topic']}"})
            used += m
        study_entries[day_i] = entries
        unrevised.extend(packed[si])
        learned.extend(packed[si])

    # ---- final revision days
    final_idx = [i for i, t in enumerate(types) if t == "final_revision"]
    final_entries: dict[int, list[dict]] = {i: [] for i in final_idx}
    if final_idx and learned:
        order = sorted(learned, key=lambda t: (-t["difficulty"], -t["importance"]))
        q = [
            {**t, "minutes": min(30, max(10, _round5(t["minutes"] * 0.4))), "type": "revision",
             "topic": f"Final revision: {t['topic']}"}
            for t in order
        ]
        fpacked, _ = _pack(q, [effective] * len(final_idx))
        for fi, day_i in enumerate(final_idx):
            final_entries[day_i] = fpacked[fi]

    # ---- assemble days
    days = []
    for i in range(days_avail):
        d = today + timedelta(days=i)
        kind = types[i]
        if kind == "buffer":
            entries = [
                {
                    "type": "buffer",
                    "topic": "Buffer day: catch up on missed topics, redo weak areas, or rest.",
                    "minutes": 60,
                }
            ]
        elif kind == "final_revision":
            entries = final_entries.get(i, [])
        else:
            entries = study_entries.get(i, [])
        items = _build_items(i + 1, d, entries, start)
        study_min = sum(x["minutes"] for x in items if x["type"] in ("study", "revision"))
        n_new = sum(1 for x in items if x["type"] == "study")
        n_rev = sum(1 for x in items if x["type"] == "revision")
        if kind == "buffer":
            target = "Light day: finish anything you missed this week."
        elif kind == "final_revision":
            target = f"Revise {n_rev} key topics ({study_min // 60}h {study_min % 60}m)."
        else:
            target = f"Learn {n_new} new topics and revise {n_rev} ({study_min // 60}h {study_min % 60}m)."
        days.append(
            {
                "day_number": i + 1,
                "date": d.isoformat(),
                "weekday": d.strftime("%A"),
                "type": kind,
                "target": target,
                "target_minutes": study_min,
                "items": items,
            }
        )

    # ---- summary & warning
    scheduled = sum(len(x) for x in packed)
    warning = None
    note = None
    if factor < 1 and not deferred and original_total <= total_cap:
        note = f"Topic durations were trimmed by about {int(round((1 - factor) * 100))}% so everything fits before your exam."
    if deferred or original_total > total_cap:
        parts = [
            f"Your syllabus needs about {original_total / 60:.1f} hours of new study but only "
            f"{total_cap / 60:.1f} hours fit before the exam at {daily_hours:g} h/day."
        ]
        if required_hours and required_hours > daily_hours:
            parts.append(f"To cover everything comfortably, study about {required_hours:g} hours per day.")
        if factor < 1:
            parts.append(f"I shortened each topic by about {int(round((1 - factor) * 100))}% to fit more in.")
        if deferred:
            parts.append(
                f"{len(deferred)} lower-importance topic(s) could not fit and are listed as deferred. "
                "Study them last if time remains."
            )
        warning = " ".join(parts)

    summary = {
        "total_topics": len(topics),
        "already_completed": len(topics) - len(pending),
        "scheduled_topics": scheduled,
        "deferred_topics": [
            {"subject": d["subject"], "chapter": d["chapter"], "topic": d["topic"]} for d in deferred
        ],
        "days_available": days_avail,
        "study_days": n_study,
        "buffer_days": types.count("buffer"),
        "final_revision_days": final_rev,
        "required_hours_per_day": required_hours,
        "feasible": warning is None,
        "warning": warning,
        "note": note,
    }
    return {"days": days, "summary": summary}


# ---------------------------------------------------------------- 3. PDF export
def timetable_pdf(tt: dict) -> bytes:
    import io

    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.lib.units import cm
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=1.5 * cm, rightMargin=1.5 * cm,
                            topMargin=1.5 * cm, bottomMargin=1.5 * cm)
    ss = getSampleStyleSheet()
    cell = ss["BodyText"]
    cell.fontSize = 8
    cell.leading = 10
    story = [Paragraph(escape(tt.get("title", "Study Timetable")), ss["Title"])]
    s = tt["summary"]
    story.append(Paragraph(
        f"Exam date: {tt['exam_date']} &nbsp;|&nbsp; {tt['daily_hours']} h/day &nbsp;|&nbsp; "
        f"Mode: {escape(tt['mode'])} &nbsp;|&nbsp; Topics: {s['total_topics']}", ss["Normal"]))
    if s.get("warning"):
        story.append(Spacer(1, 6))
        story.append(Paragraph(f"<b>Note:</b> {escape(s['warning'])}", ss["Normal"]))
    for day in tt["days"]:
        story.append(Spacer(1, 10))
        story.append(Paragraph(
            f"<b>Day {day['day_number']} - {day['weekday']}, {day['date']}</b> ({day['type'].replace('_', ' ')})",
            ss["Heading4"]))
        story.append(Paragraph(escape(day["target"]), ss["Italic"]))
        rows = [["Time", "Type", "Subject", "Chapter / Topic", "Min", "Done"]]
        for it in day["items"]:
            rows.append([
                f"{it['start']}-{it['end']}", it["type"],
                Paragraph(escape(it["subject"]), cell),
                Paragraph(escape((it["chapter"] + " / " if it["chapter"] else "") + it["topic"]), cell),
                str(it["minutes"]), "Yes" if it.get("completed") else "",
            ])
        t = Table(rows, colWidths=[2.4 * cm, 2 * cm, 3 * cm, 7.3 * cm, 1.1 * cm, 1.2 * cm], repeatRows=1)
        t.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#4f46e5")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#c7d2fe")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ]))
        story.append(t)
    doc.build(story)
    return buf.getvalue()
