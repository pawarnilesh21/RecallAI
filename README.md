# RecallAI

A simple AI chatbot with signup, login, logout, and saved conversations. Users can return to previous chats, and earlier messages provide context for follow-up questions.

## Tech stack

React.js, Python, FastAPI, LangChain, Groq API, SQLAlchemy, and PostgreSQL (Neon).

## Run the project

Open two terminals in the project folder.

### Terminal 1 — Backend

First-time setup:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Create `backend/.env` with your credentials:

```dotenv
DATABASE_URL=your_neon_postgresql_connection_url
GROQ_API_KEY=your_groq_api_key
```

Start the backend with the virtual environment active:

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Terminal 2 — Frontend

```powershell
cd frontend
npm ci
npm run dev
```

Open http://127.0.0.1:5173.

Install dependencies only on first setup or when they change. On later runs, activate the backend environment and run Uvicorn, then run `npm run dev` in the frontend terminal. Keep `.env` private and out of GitHub.
