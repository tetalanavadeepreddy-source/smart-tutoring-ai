# Smart Tutoring AI

A full-stack exam-preparation platform: **React + Tailwind** frontend, **FastAPI** backend, **Firebase** (Auth + Firestore), **Gemini** AI, and a real **RAG** pipeline (ChromaDB + Gemini embeddings).

| Feature | What it does |
|---|---|
| Timetable | Upload syllabus (PDF/image/CSV/DOCX/TXT, OCR for images) -> AI extracts topics -> day-by-day plan with breaks, revision, buffer days, "not enough time" warning, tick-off, regenerate, PDF, reminders |
| AI Explanator | Upload notes -> chunk -> embed -> ChromaDB -> retrieve -> Gemini answers in your language + exam answer by marks, chat with sources |
| Prediction & Quiz | Practice questions + timed MCQ quiz, server-side marking, weak topics, history chart |
| Stress Relief | 6-question check-in (Low/Moderate/High) + 4 mini games with saved scores |

---
## 1. Install these first (Windows)

1. **Python 3.11 or 3.12**: https://www.python.org/downloads/ (tick **"Add Python to PATH"** on the first screen)
2. **Node.js LTS**: https://nodejs.org
3. **Tesseract OCR** (only needed for syllabus *images*): install the Windows build from the UB Mannheim page. Default path is `C:\Program Files\Tesseract-OCR\tesseract.exe`.

Check in Command Prompt: `python --version` and `node --version`.

## 2. Get your Gemini API key
1. Open https://aistudio.google.com/apikey and sign in.
2. Click **Create API key** and copy it. You will paste it into `backend\.env`.

## 3. Set up Firebase
1. Go to https://console.firebase.google.com -> **Add project** (name: smart-tutoring-ai).
2. **Authentication**: *Build -> Authentication -> Get started -> Email/Password -> Enable -> Save*.
3. **Firestore**: *Build -> Firestore Database -> Create database* -> pick a location -> **Production mode**. Then open the **Rules** tab, paste the contents of `firestore.rules`, and click **Publish**.
4. **Web app config (frontend)**: *Project settings (gear icon) -> General -> Your apps -> `</>` Web*. Register the app and copy the `firebaseConfig` values into `frontend\.env`.
5. **Service account (backend)**: *Project settings -> Service accounts -> Generate new private key*. A `.json` file downloads. Open it and copy:
   - `project_id` -> `FIREBASE_PROJECT_ID`
   - `client_email` -> `FIREBASE_CLIENT_EMAIL`
   - `private_key` -> `FIREBASE_PRIVATE_KEY` (keep it on ONE line inside double quotes, with the `\n` characters as they are)
   Never share or commit this file.
6. **Authorized domain**: *Authentication -> Settings -> Authorized domains* already contains `localhost`. Nothing to do for local use.

> **About email verification:** login, password reset and the verification email are all handled by Firebase itself. After registering you get an email with a verification **link**. Click it, return to the app, and press "I have verified my email". (Firebase does not offer typed OTP codes for email/password accounts, so a link is the secure built-in method. Check your spam folder.)

## 4. Configure the keys
```
cd smart-tutoring-ai
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env
```
Open both `.env` files in Notepad/VS Code and fill in every empty value.

## 5. Run the backend (Terminal 1)
Double-click `run-backend.bat`, or:
```
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Open http://localhost:8000/docs. You should see the API list. http://localhost:8000/health should say `{"status":"ok"}`.

## 6. Run the frontend (Terminal 2)
Double-click `run-frontend.bat`, or:
```
cd frontend
npm install
npm run dev
```
Open http://localhost:5173.

## 7. Test every feature
**Login:** Register -> open the email -> click the link -> press "I have verified my email" -> you land on the Dashboard. Log out and log in again. Try "Forgot password?".

**Timetable:** Timetable -> upload any syllabus (a .txt with units and topics is fine) -> pick an exam date at least a few days ahead -> set hours with the slider -> Generate. Tick tasks, switch Calendar/Table, click PDF, click Edit to change hours and regenerate (completed topics are kept). Pick a very close exam date with a long syllabus to see the "not enough time" warning. Click *Enable reminders* and allow notifications (they fire while the tab is open).

**AI Explanator:** Upload a notes PDF/DOCX/TXT -> wait for "chunks" to appear -> choose Telugu or Hindi and 5 marks -> ask a question from the notes. Try *Simpler*, *Example*, *Regenerate*, change marks, then ask something NOT in the notes: it should say it is not covered. Expand *Sources* to see the retrieved chunks.

**Quiz:** Enter a subject and topics -> *Predict questions*, then *Start MCQ quiz*. Answer, use the question grid, submit. Check results, explanations, weak topics, then *Retry with new questions*. The history chart appears after your first quiz.

**Stress Relief:** Answer the 6 questions -> see your level and suggestions. Play each of the 4 games; scores save automatically. Check the History tab.

**Firestore check:** In the Firebase console open Firestore: you should see `users`, `student_profiles`, `timetables`, `syllabus`, `uploaded_notes`, `study_progress`, `quiz_results`, `stress_assessments`, `game_scores`, `chat_sessions` (plus `quizzes` and `activities`).

## Troubleshooting
| Problem | Fix |
|---|---|
| "Cannot reach the server" | Backend not running, or wrong `VITE_API_URL` |
| `Firebase ... private key` error on start | `FIREBASE_PRIVATE_KEY` must be one line in double quotes with `\n` kept |
| 401 / "session expired" | Log out and log in again |
| "Tesseract OCR is not installed" | Install it and set `TESSERACT_CMD` in `backend\.env` |
| Gemini 429 / quota | Wait a minute (free tier has limits) and retry |
| `pip install chromadb` fails | Install "Microsoft C++ Build Tools" or use Python 3.11 |
| A model name error | Change `GEMINI_MODEL` in `backend\.env` to a model listed in Google AI Studio |
| Scanned PDF has no text | Upload pages as JPG/PNG so OCR can read them |

## Project layout
```
backend/app: main.py config.py firebase_config.py security.py
  routes/    auth profile timetable explanator quiz stress
  services/  ai_service rag_service document_processor timetable_generator quiz_generator stress_analyzer
  models/schemas.py  utils/helpers.py
frontend/src: pages/ components/ components/games/ context/ services/ hooks/ App.jsx main.jsx
```

## Notes on design choices
- API keys live only in `backend/.env`. The frontend only holds the public Firebase web config.
- Every private endpoint verifies the Firebase ID token and email verification; all queries filter by the verified user id.
- Quiz answers stay on the server until you submit, and marking happens server-side.
- Predicted questions are practice suggestions, not guaranteed exam questions. The stress check-in is a self-report and not a diagnosis.
- Old `.doc` files are not supported (save as `.docx`).
