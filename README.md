# RecallAI — AI-Powered Conversational Chatbot

A beginner-friendly full-stack project with **React.js, Python FastAPI, LangChain, SQLAlchemy, PostgreSQL (Neon), and the Groq LLM API**.

Create an account, chat with an AI, log out, and return later to continue the same conversation. Saved messages are loaded from the database and sent to the model with your next question.

## Features

- Sign up, log in, and log out.
- Password hashing with Argon2 and an HTTP-only login cookie.
- Separate conversations and message history for each user.
- Create, search, open, and delete conversations.
- Restore the latest conversation after login or page refresh.
- Send previous user and assistant messages as context through LangChain.
- Display Markdown answers, code blocks, and tables.
- Responsive UI, loading states, and helpful error messages.
- Store messages in PostgreSQL; the browser is not the history database.

## Run the project on Windows

Requirements: Python 3.11+ and Node.js 22 LTS or newer supported LTS with npm.

The project is located at:

```text
C:\Users\nil55\AiEngineer\RecallAI
```

### 1. Install dependencies (first setup only)

Open PowerShell:

```powershell
cd C:\Users\nil55\AiEngineer\RecallAI
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

This creates `backend/.venv`, installs dependencies, and creates `backend/.env` only if it does not already exist. It never overwrites your credentials.

### 2. Add the two credentials

Edit **`backend/.env`**:

```dotenv
DATABASE_URL=postgresql://USERNAME:PASSWORD@YOUR-NEON-HOST/neondb?sslmode=require
GROQ_API_KEY=YOUR_GROQ_API_KEY
GROQ_MODEL=openai/gpt-oss-20b
```

Copy the PostgreSQL connection URL from your Neon dashboard. Paste only the URL, not `psql` or a shell command. The app automatically selects the psycopg driver. Keep Neon's SSL parameters. A URL beginning with `postgresql+psycopg://` also works.

`GROQ_MODEL` is optional. Its default is `openai/gpt-oss-20b`; choose another model available to your Groq account if desired. The remaining optional settings are documented in `backend/.env.example`.

**Keep `.env` private.** It is ignored by Git. Both secrets belong in the backend only. Never use a `VITE_` variable for either secret.

### 3. Start FastAPI — terminal 1

```powershell
cd C:\Users\nil55\AiEngineer\RecallAI
powershell -ExecutionPolicy Bypass -File .\start-backend.ps1
```

On startup, SQLAlchemy creates any missing tables in your configured PostgreSQL database. Existing table contents are preserved. Restart the backend whenever you change `.env`.

### 4. Start React — terminal 2

```powershell
cd C:\Users\nil55\AiEngineer\RecallAI
powershell -ExecutionPolicy Bypass -File .\start-frontend.ps1
```

Open **http://127.0.0.1:5173**. Sign up to create your own account, then send a message.

API documentation: **http://127.0.0.1:8000/docs**. Stop either server with **Ctrl+C** in its terminal.

If you prefer direct commands:

```powershell
# Terminal 1, inside RecallAI/backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

# Terminal 2, inside RecallAI/frontend
npm.cmd run dev
```

## Understand the code

```text
RecallAI/
├── backend/
│   ├── app/
│   │   ├── main.py          # FastAPI app, startup, origin checks, health endpoint
│   │   ├── config.py        # Read backend/.env
│   │   ├── database.py      # SQLAlchemy engine and one DB session per request
│   │   ├── models.py        # User, login session, conversation, message tables
│   │   ├── schemas.py       # Validate requests and format responses
│   │   ├── security.py      # Hash passwords, create and validate login cookies
│   │   ├── chatbot.py       # Build LangChain context and call Groq
│   │   └── routers/
│   │       ├── auth.py      # Signup, login, logout, current user
│   │       └── chats.py     # Conversation and message endpoints
│   ├── tests/              # Small automated regression suite
│   ├── .env.example        # Configuration template; contains no real secrets
│   ├── requirements.txt    # Direct runtime dependencies
│   ├── requirements-dev.txt
│   └── requirements-lock.txt # Exact installed versions, including test tools
├── frontend/
│   ├── src/
│   │   ├── App.jsx         # Check login and choose the screen
│   │   ├── api.js          # Shared fetch helper
│   │   ├── main.jsx        # React entry point
│   │   ├── styles.css      # Plain CSS, including mobile layouts
│   │   └── components/
│   │       ├── AuthPage.jsx
│   │       ├── ChatWorkspace.jsx
│   │       └── ChatMessage.jsx
│   ├── vite.config.js      # Proxy /api requests to FastAPI
│   └── package.json
├── setup.ps1
├── start-backend.ps1
├── start-frontend.ps1
└── README.md
```

Read `models.py`, `routers/auth.py`, `routers/chats.py`, and `chatbot.py` first. Then read `api.js` and `ChatWorkspace.jsx` to see how the UI calls the backend. The app uses normal functions and React hooks, without Redux, agents, a vector database, or a separate memory service.

## How conversational memory works

```text
React sends a new question + selected conversation ID
    ↓
FastAPI checks the login cookie and conversation owner
    ↓
SQLAlchemy reads that conversation's saved messages from PostgreSQL
    ↓
LangChain builds: system instruction + prior messages + new question
    ↓
ChatGroq calls the configured Groq model
    ↓
SQLAlchemy saves the user question and AI answer together
    ↓
React displays the answer and updates the conversation list
```

The database is the durable memory. LangChain's `HumanMessage`, `AIMessage`, and `trim_messages` prepare that memory for the LLM. It does not depend on an in-memory Python list surviving server restarts.

For example, send **"My name is Rahul and I am learning Python."** Log out, log back in, select that chat, and ask **"What am I learning?"** The earlier messages are included with the new question.

Memory is **per conversation**. A new chat starts with fresh context. All messages remain in PostgreSQL until you delete their conversation. Very long histories are trimmed to the most recent roughly 6,000 input tokens by default; older messages remain visible in the UI but may fall outside the model context. This is bounded conversation memory, not unlimited recall or model training.

If Groq fails, neither message in that attempted turn is committed. The UI restores your question so you can retry. PostgreSQL row locks prevent two browser tabs from generating replies in the same chat at the same time.

## Database tables

| Table | Purpose |
| --- | --- |
| `users` | Name, unique email, hashed password |
| `login_sessions` | Hashed login token, user ID, expiration |
| `conversations` | Conversation ID, owner, title, timestamps |
| `messages` | Conversation ID, role, content, timestamp |

Relationships: one user has many conversations; one conversation has many messages. Login sessions are stored separately so logout invalidates the session immediately. No JWT signing key is needed for this session-based approach.

## API endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/signup` | Create account and log in |
| POST | `/api/auth/login` | Log in |
| POST | `/api/auth/logout` | Invalidate session and clear cookie |
| GET | `/api/auth/me` | Get current user |
| GET | `/api/chats` | List current user's conversations |
| POST | `/api/chats` | Create a conversation |
| GET | `/api/chats/{id}/messages` | Load saved history |
| POST | `/api/chats/{id}/messages` | Generate and save a reply |
| DELETE | `/api/chats/{id}` | Delete a conversation and its messages |
| GET | `/api/health` | Check database connectivity and API key configuration |

Message body: `{"content": "Your question"}`. Authentication is automatically sent as a cookie by the browser. The health endpoint checks whether a Groq key is configured; it does not call Groq or prove that the key is valid.

## Build and optional checks

```powershell
# From frontend/
npm.cmd run build
npm.cmd run preview

# From backend/ — optional; no real Groq calls or Neon writes
.\.venv\Scripts\python.exe -m pytest -q
```

The tests use an isolated SQLite database and a fake model. They cover login/logout, stored history, model context after re-login, user isolation, failed calls, deletion, session expiry, input validation, and context trimming. They do not substitute for live PostgreSQL/Groq verification.

## Common setup issues

- **Database unavailable:** Check `DATABASE_URL`, credentials, internet access, and the Neon SSL parameters. Restart FastAPI after editing `.env`.
- **Groq authentication error:** Check `GROQ_API_KEY` and restart FastAPI.
- **Groq model error:** Set `GROQ_MODEL` to an available model in your account.
- **Rate limit:** Wait before retrying, shorten the conversation, or reduce `CONTEXT_MAX_TOKENS`.
- **Cannot reach server:** Keep both terminals running. Ports 8000 and 5173 must be free.
- **Login does not persist:** Use the same hostname consistently. `localhost` and `127.0.0.1` have separate browser cookies.
- **Origin is not allowed:** Use the documented local URL or add your frontend origin to `ALLOWED_ORIGINS` in `.env`.

## Explain it in an interview

"I built a React and FastAPI chatbot that uses Groq through LangChain. SQLAlchemy stores each user's conversations and messages in PostgreSQL. On every question, the backend validates the user, loads the selected conversation, prepares recent history as LangChain messages, and calls the model. It then saves the user question and AI response together. Because the history is in the database, users can log out and resume later."

Suggested resume bullets after you run and understand the project:

- Built an AI conversational chatbot using React, FastAPI, LangChain, and the Groq LLM API.
- Implemented user authentication and persistent, user-specific conversation history with SQLAlchemy and PostgreSQL.
- Reconstructed conversation context from stored messages to support follow-up questions across login sessions.

This is a small learning/resume project. Before a public deployment, add login throttling, email verification/password reset, database migrations, and an HTTPS reverse proxy. Set `COOKIE_SECURE=true`, configure the exact frontend origin, and proxy `/api` to FastAPI in production; Vite's development proxy is not part of the built static files.

## Official references

- [LangChain ChatGroq integration](https://docs.langchain.com/oss/python/integrations/chat/groq)
- [LangChain history trimming](https://reference.langchain.com/python/langchain-core/messages/utils/trim_messages)
- [Groq available models](https://console.groq.com/docs/models)
- [Neon and SQLAlchemy](https://neon.com/docs/guides/sqlalchemy)

The start-frontend.ps1 launcher builds React and serves it on port 5173. Restart the launcher after frontend edits. For automatic reload, use npm.cmd run dev in a normal local terminal.
