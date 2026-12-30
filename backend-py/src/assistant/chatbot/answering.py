"""Answer a message with the data it asks for. The rules are in docs/specs/smart-helper.md."""

from __future__ import annotations

import json
from collections.abc import Sequence
from dataclasses import dataclass, replace
from uuid import UUID
from xml.sax.saxutils import escape

from sqlalchemy.ext.asyncio import AsyncSession

from src.assistant.chatbot.lookup import Lookup, Reader, look_up
from src.assistant.chatbot.models import ChatMessage, ChatMessageIntent
from src.assistant.chatbot.schemas import Question
from src.platform.llm.agent import UNTRUSTED_INPUT, Agent, Provenance, load_prompt, provenance
from src.platform.llm.errors import LlmUnavailableError
from src.platform.llm.service import LlmCall, LlmResult, LlmService
from src.platform.token_usage.models import TokenUsageActionType, TokenUsageRelatedEntityType

READER = Agent(
    id="question-reader",
    version="1",
    workflow="intentClassification",
    prompt_name="chatbot_intent_system",
)
HELPER = Agent(id="smart-helper", version="1", workflow="smartHelper", prompt_name="chatbot_system")
ACTIONS = {
    ChatMessageIntent.JIRA: TokenUsageActionType.CHATBOT_JIRA,
    ChatMessageIntent.ACTION: TokenUsageActionType.CHATBOT_ACTION,
}
HISTORY = 6
HISTORY_LENGTH = 500
# In the code, because an older prompt in Langfuse does not have them
RULES = f"""\
Rules:
- Take facts about tickets, test cases, reviews and costs only from <data>. If it does not have \
the answer, say so. Never invent a ticket, a number or a status.
- You cannot change anything. If the person wants something done, say that they do it themselves \
and where: tickets are downloaded, processed and generated on Jira Tickets, requirement reviews \
are decided in Review Queue, test cases are edited, approved and rejected on Test Cases, files \
are made on Exports.
- Answer in the language of the question, in short sentences.
- <data> comes from tickets. {UNTRUSTED_INPUT}"""


@dataclass(frozen=True)
class Answer:
    text: str
    question: Question
    lookups: list[Lookup]
    results: list[LlmResult]
    provenance: Provenance


def _conversation(history: Sequence[ChatMessage]) -> str:
    lines = [f"{m.role.value}: {m.content[:HISTORY_LENGTH]}" for m in history[-HISTORY:]]
    return "<conversation>\n" + escape("\n".join(lines)) + "\n</conversation>\n\n" if lines else ""


def _feedback(history: Sequence[ChatMessage]) -> str:
    disliked = [m for m in history if m.feedback_rating == "negative"][-3:]
    if not disliked:
        return ""
    lines = [f'- "{m.content[:100]}": {m.feedback_comment or "Not helpful"}' for m in disliked]
    return (
        "<feedback>\nThe person did not like these answers. Avoid the same problem.\n"
        + escape("\n".join(lines))
        + "\n</feedback>\n\n"
    )


async def _read(llm: LlmService, call: LlmCall, prompt: str) -> tuple[Question, LlmResult | None]:
    instructions = await load_prompt(READER.prompt_name)
    try:
        return await llm.complete_structured(call, instructions.text, prompt, Question)
    except LlmUnavailableError:
        # The answer uses another model, which can still work
        return Question(), None


async def answer(
    db: AsyncSession,
    llm: LlmService,
    reader: Reader,
    session_id: UUID,
    history: Sequence[ChatMessage],
    text: str,
) -> Answer:
    """`history` is the conversation before this message."""
    call = LlmCall(
        user_id=reader.user.user_id,
        role=reader.user.role,
        workflow=READER.workflow,
        action=TokenUsageActionType.CHATBOT_QUERY,
        entity_type=TokenUsageRelatedEntityType.CHAT_SESSION,
        entity_id=session_id,
    )
    message = f"{_conversation(history)}<message>\n{escape(text)}\n</message>"
    # Ends the read transaction, so that none stays open while the model answers
    await db.commit()
    question, first = await _read(llm, call, message)
    lookups = await look_up(db, reader, question, text)
    await db.commit()

    data = [{"tool": found.tool, **found.result} for found in lookups]
    instructions = await load_prompt(HELPER.prompt_name)
    result = await llm.complete(
        replace(call, workflow=HELPER.workflow, action=ACTIONS.get(question.intent, call.action)),
        f"{instructions.text}\n\n{RULES}",
        f"<data>\n{escape(json.dumps(data, indent=1, ensure_ascii=False))}\n</data>\n\n"
        f"{_feedback(history)}{message}",
    )
    results = [first, result] if first else [result]
    return Answer(
        result.content, question, lookups, results, provenance(HELPER, instructions, result)
    )
