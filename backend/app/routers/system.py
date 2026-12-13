from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..config import get_settings, get_tenant
from ..database import get_db
from ..models import ActivityLog, User
from ..permissions import ACTIVITY_READ
from ..schemas import activity_out
from ..security import get_current_user, require

router = APIRouter(prefix="/api", tags=["system"])

FEATURES = [
    {"key": "dashboard", "phase": 1, "status": "available"},
    {"key": "drawings", "phase": 1, "status": "available"},
    {"key": "drawing_search", "phase": 1, "status": "available"},
    {"key": "drawing_compare", "phase": 1, "status": "available"},
    {"key": "users", "phase": 1, "status": "available"},
    {"key": "activity", "phase": 1, "status": "available"},
    {"key": "projects", "phase": 2, "status": "read_only"},
    {"key": "parts", "phase": 2, "status": "read_only"},
    {"key": "documents", "phase": 2, "status": "read_only"},
    {"key": "ai_assistant", "phase": 2, "status": "planned"},
    {"key": "order_analysis", "phase": 2, "status": "planned"},
    {"key": "bom", "phase": 2, "status": "planned"},
    {"key": "cad_auto_design", "phase": 3, "status": "planned"},
]


@router.get("/health")
def health():
    return {"status": "ok"}


@router.get("/system/info")
def info(_: User = Depends(get_current_user)):
    s = get_settings()
    return {
        "app_name": s.app_name, "tenant": get_tenant(), "ai_connected": s.ai_connected,
        "openai_key_configured": bool(s.openai_api_key), "external_ai_enabled": s.external_ai_enabled,
        "max_upload_mb": s.max_upload_mb, "database": s.database_url.split(":", 1)[0], "features": FEATURES,
    }


@router.get("/activity")
def activity(action: str = "", user_id: int | None = None, page: int = Query(1, ge=1),
             size: int = Query(50, ge=1, le=200), db: Session = Depends(get_db), _: User = Depends(require(ACTIVITY_READ))):
    q = db.query(ActivityLog)
    if action:
        q = q.filter(ActivityLog.action == action)
    if user_id:
        q = q.filter(ActivityLog.user_id == user_id)
    total = q.count()
    items = q.order_by(ActivityLog.created_at.desc()).offset((page - 1) * size).limit(size)
    actions = [a for (a,) in db.query(ActivityLog.action).distinct().order_by(ActivityLog.action)]
    return {"total": total, "actions": actions, "items": [activity_out(a) for a in items]}
