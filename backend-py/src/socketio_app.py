from __future__ import annotations

import socketio

from src.config import settings

sio = socketio.AsyncServer(
    async_mode="asgi",
    cors_allowed_origins=settings.cors_origins_list,
    logger=False,
    engineio_logger=False,
)


# ── /notifications namespace ─────────────────────────────────────────
@sio.on("subscribe", namespace="/notifications")
async def on_notifications_subscribe(sid: str, data: dict | None = None) -> None:
    if data and data.get("userId"):
        await sio.enter_room(sid, f"user:{data['userId']}", namespace="/notifications")


async def emit_notification(notification: dict, user_id: str | None = None) -> None:
    if user_id:
        await sio.emit("notification", notification, room=f"user:{user_id}", namespace="/notifications")
    else:
        await sio.emit("notification", notification, namespace="/notifications")


# ── /chatbot namespace ───────────────────────────────────────────────
@sio.on("joinSession", namespace="/chatbot")
async def on_chatbot_join_session(sid: str, data: dict | None = None) -> None:
    if data and data.get("sessionId"):
        await sio.enter_room(sid, f"session:{data['sessionId']}", namespace="/chatbot")


@sio.on("sendMessage", namespace="/chatbot")
async def on_chatbot_send_message(sid: str, data: dict | None = None) -> None:
    session_id = (data or {}).get("sessionId", "")
    await sio.emit("typing", {"sessionId": session_id, "isTyping": True}, to=sid, namespace="/chatbot")
    # Chatbot service handler will be wired in Phase 5
    await sio.emit("typing", {"sessionId": session_id, "isTyping": False}, to=sid, namespace="/chatbot")
    await sio.emit(
        "error",
        {"sessionId": session_id, "message": "Chatbot handler migration pending (Phase 5)."},
        to=sid,
        namespace="/chatbot",
    )


# ── Default namespace (evaluation events) ────────────────────────────
async def emit_evaluation_event(event_name: str, payload: dict) -> None:
    """Emit evaluation:queued | evaluation:progress | evaluation:completed | evaluation:failed."""
    await sio.emit(event_name, payload)
