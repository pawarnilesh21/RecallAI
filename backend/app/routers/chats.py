from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from ..chatbot import generate_reply
from ..database import get_db
from ..models import Conversation, Message, User, utc_now
from ..schemas import ChatResponse, ConversationResponse, MessageRequest, MessageResponse
from ..security import get_current_user

router = APIRouter(prefix="/api/chats", tags=["Conversations"])


def find_chat(db, chat_id, user_id, lock=False):
    query = select(Conversation).where(
        Conversation.id == chat_id, Conversation.user_id == user_id
    )
    if lock:
        # PostgreSQL prevents simultaneous replies/deletion from two browser tabs.
        query = query.with_for_update(nowait=True)
    try:
        chat = db.scalar(query)
    except OperationalError as error:
        db.rollback()
        if getattr(error.orig, "sqlstate", None) == "55P03":
            raise HTTPException(409, "This chat is busy. Wait for the current reply.") from None
        raise
    if chat is None:
        raise HTTPException(404, "Conversation not found.")
    return chat


@router.get("", response_model=list[ConversationResponse])
def list_chats(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return db.scalars(select(Conversation).where(Conversation.user_id == user.id)
                      .order_by(Conversation.updated_at.desc(), Conversation.id)).all()


@router.post("", response_model=ConversationResponse, status_code=201)
def create_chat(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    chat = Conversation(user_id=user.id)
    db.add(chat)
    db.commit()
    return chat


@router.get("/{chat_id}/messages", response_model=list[MessageResponse])
def list_messages(chat_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return find_chat(db, chat_id, user.id).messages


@router.post("/{chat_id}/messages", response_model=ChatResponse)
def send_message(chat_id: str, data: MessageRequest, db: Session = Depends(get_db),
                 user: User = Depends(get_current_user)):
    chat = find_chat(db, chat_id, user.id, lock=True)
    history = list(chat.messages)
    reply = generate_reply(history, data.content)

    # Commit both messages together only after Groq succeeds. Failed calls can
    # be retried without leaving an unanswered or duplicated user message.
    question_row = Message(conversation_id=chat.id, role="user", content=data.content)
    answer_row = Message(conversation_id=chat.id, role="assistant", content=reply)
    db.add_all([question_row, answer_row])
    if not history:
        chat.title = data.content[:77] + ("..." if len(data.content) > 77 else "")
    chat.updated_at = utc_now()
    db.commit()
    return {"conversation": chat, "messages": [question_row, answer_row]}


@router.delete("/{chat_id}", status_code=204)
def delete_chat(chat_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    db.delete(find_chat(db, chat_id, user.id, lock=True))
    db.commit()
