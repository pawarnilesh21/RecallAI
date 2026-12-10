from fastapi import HTTPException
from groq import APIConnectionError, APIStatusError, AuthenticationError, RateLimitError
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, trim_messages
from langchain_core.messages.utils import count_tokens_approximately
from langchain_groq import ChatGroq

from .config import settings

SYSTEM_PROMPT = (
    "You are RecallAI, a helpful conversational assistant. Give clear, accurate answers. "
    "Use the conversation history for context. If information is missing, ask for it "
    "instead of inventing details. Use Markdown when it improves readability."
)


def build_context(history, question: str):
    """Convert saved database rows into LangChain messages on EVERY request."""
    messages = [SystemMessage(content=SYSTEM_PROMPT)]
    for message in history:
        message_type = HumanMessage if message.role == "user" else AIMessage
        messages.append(message_type(content=message.content))
    messages.append(HumanMessage(content=question))

    # Full history stays in PostgreSQL. Only the model input is shortened.
    return trim_messages(
        messages, max_tokens=settings.context_max_tokens,
        token_counter=count_tokens_approximately, strategy="last",
        include_system=True, start_on="human", allow_partial=False,
    )


def get_model():
    if not settings.groq_api_key:
        raise HTTPException(503, "Add GROQ_API_KEY to backend/.env and restart the backend.")
    return ChatGroq(
        api_key=settings.groq_api_key, model=settings.groq_model,
        temperature=0.5, max_tokens=2048, timeout=45, max_retries=0,
    )


def generate_reply(history, question: str):
    model = get_model()
    try:
        answer = model.invoke(build_context(history, question))
    except AuthenticationError:
        raise HTTPException(503, "Groq authentication failed. Check the backend API key.") from None
    except RateLimitError:
        raise HTTPException(429, "Groq's rate limit was reached. Please wait and try again.") from None
    except APIConnectionError:
        raise HTTPException(502, "Cannot reach Groq right now. Please try again.") from None
    except APIStatusError:
        raise HTTPException(502, "Groq could not answer. Check GROQ_MODEL and try again.") from None
    if not isinstance(answer.content, str) or not answer.content.strip():
        raise HTTPException(502, "Groq returned an empty answer. Please try again.")
    return answer.content.strip()
