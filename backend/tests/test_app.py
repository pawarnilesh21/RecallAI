from datetime import timedelta
from types import SimpleNamespace

from fastapi import HTTPException
from langchain_core.messages.utils import count_tokens_approximately
from sqlalchemy import select

from app import chatbot
from app.models import LoginSession, Message, User, utc_now
from app.security import COOKIE_NAME, password_hasher

ACCOUNT = {"name": "Alice", "email": "alice@example.com", "password": "StrongPassword123!"}


def signup(client, email="alice@example.com"):
    response = client.post("/api/auth/signup", json={**ACCOUNT, "email": email})
    assert response.status_code == 201, response.text
    return response


def new_chat(client):
    response = client.post("/api/chats")
    assert response.status_code == 201
    return response.json()["id"]


def test_signup_hashes_password_and_logout_revokes_session(client, database):
    response = signup(client)
    cookie_header = response.headers["set-cookie"].lower()
    assert "httponly" in cookie_header and "samesite=lax" in cookie_header
    token = client.cookies.get(COOKIE_NAME)
    with database() as db:
        user = db.scalar(select(User))
        assert user.password_hash != ACCOUNT["password"]
        assert password_hasher.verify(ACCOUNT["password"], user.password_hash)
        assert db.scalar(select(LoginSession)).token_hash != token
    assert "password_hash" not in client.get("/api/auth/me").json()
    assert client.post("/api/auth/logout").status_code == 204
    client.cookies.set(COOKIE_NAME, token)
    assert client.get("/api/auth/me").status_code == 401


def test_history_and_context_survive_logout_login_and_new_chat_is_isolated(client, fake_model):
    signup(client)
    chat_id = new_chat(client)
    question = "My name is Alice. I am learning Python."
    response = client.post(f"/api/chats/{chat_id}/messages", json={"content": question})
    assert response.status_code == 200, response.text
    assert [row["role"] for row in response.json()["messages"]] == ["user", "assistant"]
    assert client.post("/api/auth/logout").status_code == 204
    assert client.post("/api/auth/login", json=ACCOUNT).status_code == 200
    saved = client.get("/api/chats").json()
    assert saved[0]["id"] == chat_id
    assert saved[0]["title"] == question
    history = client.get(f"/api/chats/{chat_id}/messages").json()
    assert len(history) == 2 and history[0]["content"] == question

    assert client.post(f"/api/chats/{chat_id}/messages", json={"content": "What am I learning?"}).status_code == 200
    context = fake_model.calls[-1]
    assert [message.type for message in context] == ["system", "human", "ai", "human"]
    assert context[1].content == question
    assert context[-1].content == "What am I learning?"
    other_id = new_chat(client)
    assert client.post(f"/api/chats/{other_id}/messages", json={"content": "A different topic"}).status_code == 200
    assert len(fake_model.calls[-1]) == 2


def test_users_cannot_access_each_others_chats(client, fake_model):
    signup(client)
    chat_id = new_chat(client)
    client.post(f"/api/chats/{chat_id}/messages", json={"content": "Private message"})
    client.post("/api/auth/logout")
    signup(client, "bob@example.com")
    assert client.get("/api/chats").json() == []
    assert client.get(f"/api/chats/{chat_id}/messages").status_code == 404
    assert client.post(f"/api/chats/{chat_id}/messages", json={"content": "Hello"}).status_code == 404
    assert client.delete(f"/api/chats/{chat_id}").status_code == 404
    assert len(fake_model.calls) == 1


def test_failed_groq_call_saves_no_partial_turn_and_retry_works(client, monkeypatch, fake_model):
    signup(client)
    chat_id = new_chat(client)
    original_invoke = fake_model.invoke

    def fail(messages):
        raise HTTPException(502, "Temporary provider error")

    monkeypatch.setattr(fake_model, "invoke", fail)
    assert client.post(f"/api/chats/{chat_id}/messages", json={"content": "Hello"}).status_code == 502
    assert client.get(f"/api/chats/{chat_id}/messages").json() == []
    monkeypatch.setattr(fake_model, "invoke", original_invoke)
    assert client.post(f"/api/chats/{chat_id}/messages", json={"content": "Hello"}).status_code == 200
    assert len(client.get(f"/api/chats/{chat_id}/messages").json()) == 2


def test_delete_removes_conversation_and_its_messages(client, fake_model, database):
    signup(client)
    chat_id = new_chat(client)
    client.post(f"/api/chats/{chat_id}/messages", json={"content": "Delete this"})
    assert client.delete(f"/api/chats/{chat_id}").status_code == 204
    assert client.get("/api/chats").json() == []
    assert client.get(f"/api/chats/{chat_id}/messages").status_code == 404
    with database() as db:
        assert db.scalar(select(Message)) is None


def test_invalid_credentials_duplicate_signup_and_validation(client):
    assert client.get("/api/chats").status_code == 401
    signup(client)
    assert client.post("/api/auth/signup", json={**ACCOUNT, "email": "ALICE@example.com"}).status_code == 409
    assert client.post("/api/auth/login", json={**ACCOUNT, "password": "wrong"}).status_code == 401
    chat_id = new_chat(client)
    assert client.post(f"/api/chats/{chat_id}/messages", json={"content": "   "}).status_code == 422
    assert client.post(f"/api/chats/{chat_id}/messages", json={"content": "x" * 4001}).status_code == 422
    assert client.post("/api/auth/signup", json={**ACCOUNT, "name": "  "}).status_code == 422


def test_expired_session_is_rejected(client, database):
    signup(client)
    with database() as db:
        db.scalar(select(LoginSession)).expires_at = utc_now() - timedelta(seconds=1)
        db.commit()
    assert client.get("/api/auth/me").status_code == 401
    assert client.post("/api/chats").status_code == 401


def test_cross_site_mutations_are_rejected(client):
    response = client.post("/api/auth/signup", json=ACCOUNT, headers={"Origin": "https://untrusted.example"})
    assert response.status_code == 403


def test_missing_groq_configuration_is_clear(client):
    signup(client)
    chat_id = new_chat(client)
    response = client.post(f"/api/chats/{chat_id}/messages", json={"content": "Hello"})
    assert response.status_code == 503
    assert "GROQ_API_KEY" in response.json()["detail"]


def test_context_trimming_keeps_system_recent_turn_and_new_question():
    history = [SimpleNamespace(role=role, content=f"Turn {index}: " + "word " * 700)
               for index in range(30) for role in ("user", "assistant")]
    context = chatbot.build_context(history, "What did we just discuss?")
    assert context[0].type == "system"
    assert context[1].type == "human"
    assert context[-1].content == "What did we just discuss?"
    assert count_tokens_approximately(context) <= chatbot.settings.context_max_tokens
    assert any("Turn 29:" in row.content for row in context)
    assert not any("Turn 0:" in row.content for row in context)
