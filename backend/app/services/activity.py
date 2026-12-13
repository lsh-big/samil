from fastapi import Request
from sqlalchemy.orm import Session

from ..models import ActivityLog, User


def log_activity(
    db: Session,
    user: User | None,
    action: str,
    entity_type: str = "",
    entity_id: int | None = None,
    summary: str = "",
    details: dict | None = None,
    request: Request | None = None,
) -> ActivityLog:
    entry = ActivityLog(
        user_id=user.id if user else None,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        summary=summary,
        details=details or {},
        ip_address=(request.client.host if request and request.client else ""),
    )
    db.add(entry)
    return entry
