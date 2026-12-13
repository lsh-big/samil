from urllib.parse import quote

from fastapi import APIRouter, Depends, Request
from fastapi.responses import Response
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User
from ..permissions import DRAWING_READ
from ..schemas import version_out
from ..security import require
from ..services.activity import log_activity
from ..services.compare import compare_versions, render_report
from .deps import get_version_or_404

router = APIRouter(prefix="/api/compare", tags=["compare"])


@router.get("")
def compare(left: int, right: int, request: Request, db: Session = Depends(get_db),
            user: User = Depends(require(DRAWING_READ))):
    lv, rv = get_version_or_404(db, user, left), get_version_or_404(db, user, right)
    result = compare_versions(lv, rv)
    log_activity(db, user, "drawing_compare", "drawing", lv.drawing_id,
                 f"도면 비교: {lv.drawing.drawing_no}({lv.version_label}) ↔ {rv.drawing.drawing_no}({rv.version_label})",
                 request=request)
    db.commit()
    return {"left": {**version_out(lv), "drawing_no": lv.drawing.drawing_no, "title": lv.drawing.title},
            "right": {**version_out(rv), "drawing_no": rv.drawing.drawing_no, "title": rv.drawing.title}, **result}


@router.get("/report")
def report(left: int, right: int, db: Session = Depends(get_db), user: User = Depends(require(DRAWING_READ))):
    lv, rv = get_version_or_404(db, user, left), get_version_or_404(db, user, right)
    text = render_report(lv, rv, compare_versions(lv, rv))
    name = f"compare_{lv.drawing.drawing_no}_{lv.version_label}_vs_{rv.drawing.drawing_no}_{rv.version_label}.txt"
    return Response("\ufeff" + text, media_type="text/plain; charset=utf-8",
                    headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(name)}"})
