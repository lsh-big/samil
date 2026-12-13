from fastapi import HTTPException
from sqlalchemy.orm import Query, Session, selectinload

from ..models import Drawing, DrawingVersion, User
from ..permissions import DRAWING_RESTRICTED, has_permission


def visible_drawings(db: Session, user: User) -> Query:
    q = db.query(Drawing).options(selectinload(Drawing.versions), selectinload(Drawing.project))
    q = q.filter(Drawing.is_deleted.is_(False))
    if not has_permission(user.role, DRAWING_RESTRICTED):
        q = q.filter(Drawing.access_level == "normal")
    return q


def get_drawing_or_404(db: Session, user: User, drawing_id: int) -> Drawing:
    drawing = visible_drawings(db, user).filter(Drawing.id == drawing_id).first()
    if not drawing:
        raise HTTPException(404, "도면을 찾을 수 없거나 접근 권한이 없습니다.")
    return drawing


def get_version_or_404(db: Session, user: User, version_id: int) -> DrawingVersion:
    version = db.get(DrawingVersion, version_id)
    if not version:
        raise HTTPException(404, "도면 버전을 찾을 수 없습니다.")
    get_drawing_or_404(db, user, version.drawing_id)
    return version
