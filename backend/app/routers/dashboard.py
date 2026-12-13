from collections import Counter
from datetime import datetime

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import PROJECT_STATUSES, ActivityLog, Drawing, Part, Project, TechDocument, User
from ..permissions import ACTIVITY_READ, DRAWING_READ, has_permission
from ..schemas import activity_out, drawing_out, iso, project_out
from ..security import require
from .deps import visible_drawings

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


def month_keys(n: int = 12) -> list[str]:
    now = datetime.utcnow()
    keys = []
    y, m = now.year, now.month
    for _ in range(n):
        keys.append(f"{y:04d}-{m:02d}")
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    return list(reversed(keys))


@router.get("")
def dashboard(db: Session = Depends(get_db), user: User = Depends(require(DRAWING_READ))):
    drawings = visible_drawings(db, user).all()
    this_month = datetime.utcnow().strftime("%Y-%m")
    months = month_keys()
    monthly = Counter(d.created_at.strftime("%Y-%m") for d in drawings)
    active_statuses = PROJECT_STATUSES[:6]
    project_counts = dict(db.query(Project.status, func.count(Project.id)).group_by(Project.status).all())
    visible_ids = {d.id for d in drawings}

    recent_views, seen = [], set()
    for log in (db.query(ActivityLog).filter(ActivityLog.user_id == user.id, ActivityLog.action == "drawing_view")
                .order_by(ActivityLog.created_at.desc()).limit(100)):
        if log.entity_id in visible_ids and log.entity_id not in seen:
            seen.add(log.entity_id)
            d = next(x for x in drawings if x.id == log.entity_id)
            recent_views.append({**drawing_out(d), "viewed_at": iso(log.created_at)})
        if len(recent_views) >= 6:
            break

    changes = (db.query(ActivityLog)
               .filter(ActivityLog.action.in_(["drawing_create", "drawing_update", "drawing_version", "drawing_review",
                                               "drawing_approve"]), ActivityLog.entity_id.in_(visible_ids or {-1}))
               .order_by(ActivityLog.created_at.desc()).limit(8))
    activity = db.query(ActivityLog)
    if not has_permission(user.role, ACTIVITY_READ):
        activity = activity.filter(ActivityLog.user_id == user.id)
    review_projects = (db.query(Project).filter(Project.status.in_(["설계 검토", "수정 요청"]))
                       .order_by(Project.due_date.asc()).limit(6))

    return {
        "stats": {
            "total_drawings": len(drawings),
            "active_projects": sum(project_counts.get(s, 0) for s in active_statuses),
            "parts": db.query(func.count(Part.id)).scalar(),
            "documents": db.query(func.count(TechDocument.id)).scalar(),
            "pending_review": sum(1 for d in drawings if d.review_status in ("검토 대기", "검토 중")),
            "new_this_month": monthly.get(this_month, 0),
        },
        "monthly_drawings": [{"month": k, "count": monthly.get(k, 0)} for k in months],
        "project_status": [{"status": s, "count": project_counts.get(s, 0)} for s in PROJECT_STATUSES],
        "drawing_types": [{"type": t, "count": c} for t, c in Counter(d.drawing_type or "미분류" for d in drawings).most_common()],
        "review_status": [{"status": s, "count": c} for s, c in Counter(d.review_status for d in drawings).most_common()],
        "recent_changes": [activity_out(a) for a in changes],
        "recent_views": recent_views,
        "recent_documents": [{"id": t.id, "title": t.title, "category": t.category, "version": t.version,
                              "is_demo": t.is_demo, "created_at": iso(t.created_at)}
                             for t in db.query(TechDocument).order_by(TechDocument.created_at.desc()).limit(6)],
        "review_projects": [project_out(p) for p in review_projects],
        "recent_activity": [activity_out(a) for a in activity.order_by(ActivityLog.created_at.desc()).limit(10)],
        "generated_at": iso(datetime.utcnow()),
    }
