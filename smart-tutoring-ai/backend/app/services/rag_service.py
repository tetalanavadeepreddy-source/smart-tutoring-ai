"""Real RAG pipeline: chunk -> embed (Gemini) -> store (ChromaDB) -> retrieve -> generate."""
import chromadb
from langchain_text_splitters import RecursiveCharacterTextSplitter

from . import ai_service

_chroma = chromadb.PersistentClient(path="chroma_store")
_collection = _chroma.get_or_create_collection("notes", metadata={"hnsw:space": "cosine"})
_splitter = RecursiveCharacterTextSplitter(chunk_size=900, chunk_overlap=150)


def index_note(uid: str, note_id: str, text: str) -> int:
    chunks = [c.strip() for c in _splitter.split_text(text) if len(c.strip()) > 30]
    if not chunks:
        return 0
    vectors = ai_service.embed(chunks, "RETRIEVAL_DOCUMENT")
    _collection.add(
        ids=[f"{note_id}-{i}" for i in range(len(chunks))],
        documents=chunks,
        embeddings=vectors,
        metadatas=[{"uid": uid, "note_id": note_id, "chunk": i} for i in range(len(chunks))],
    )
    return len(chunks)


def retrieve(uid: str, note_id: str, query: str, k: int = 5) -> list[dict]:
    q_vec = ai_service.embed([query], "RETRIEVAL_QUERY")[0]
    res = _collection.query(
        query_embeddings=[q_vec],
        n_results=k,
        where={"$and": [{"uid": uid}, {"note_id": note_id}]},
    )
    out = []
    for doc, dist, meta in zip(res["documents"][0], res["distances"][0], res["metadatas"][0]):
        out.append({"text": doc, "chunk": meta["chunk"], "score": round(1 - dist, 3)})
    return out


def delete_note(uid: str, note_id: str) -> None:
    _collection.delete(where={"$and": [{"uid": uid}, {"note_id": note_id}]})


LANG_STYLE = {
    "english": "simple, clear English",
    "telugu": "simple Telugu written in Telugu script, mixed with English technical terms (Tenglish style)",
    "hindi": "simple Hindi written in Devanagari script, mixed with English technical terms (Hinglish style)",
}


def build_prompt(question: str, context: list[dict], language: str, marks: str, history: list[dict]) -> str:
    ctx = "\n\n".join(f"[Source {i + 1}] {c['text']}" for i, c in enumerate(context))
    hist = "\n".join(f"{m['role'].upper()}: {m['content'][:600]}" for m in history[-6:])
    style = LANG_STYLE.get(language.lower(), f"simple {language}, mixed with English technical terms")
    marks_guide = {
        "2": "2 MARKS: a short definition plus two important points (about 40-60 words).",
        "5": "5 MARKS: Introduction, Definition, Main explanation, Important points, Example (about 150-200 words).",
        "10": (
            "10 MARKS: Introduction, Definition, Detailed explanation with subheadings, Examples, "
            "Advantages and disadvantages where relevant, Conclusion (about 400-500 words)."
        ),
    }.get(marks, f"{marks} MARKS: scale the depth and length sensibly for this many marks.")
    return f"""You are an exam-preparation tutor. Answer ONLY using the student's notes below.

RULES
- Base the answer primarily on the NOTES. Cite sources like [Source 2] where you use them.
- If the notes do not contain enough information, say clearly: "This is not fully covered in your notes."
  Then you may add a short, clearly labelled "General knowledge (not from your notes)" section. Never pretend the notes say something they do not.
- Use Markdown.

OUTPUT FORMAT
## Concept explanation ({language})
Explain the concept in {style}.

## Exam answer (English, {marks} marks)
{marks_guide}

NOTES
{ctx}

CONVERSATION SO FAR
{hist or "(new conversation)"}

STUDENT'S QUESTION / REQUEST
{question}
"""
