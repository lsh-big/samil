from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User
from ..permissions import DRAWING_READ
from ..schemas import SearchRequest, drawing_out
from ..security import require
from ..services.activity import log_activity
from ..services.search import build_conditions, search_drawings
from .deps import visible_drawings
from .drawings import favorite_ids

router = APIRouter(prefix="/api/search", tags=["search"])


@router.post("/drawings")
def search(body: SearchRequest, request: Request, db: Session = Depends(get_db),
           user: User = Depends(require(DRAWING_READ))):
    drawings = visible_drawings(db, user).all()
    parsed = build_conditions(drawings, body.query, body.filters)
    conditions = [{"condition": c.describe(), "field": c.field, "source": c.source, "weight": c.weight}
                  for c in parsed.conditions]
    if not parsed.conditions:
        return {"conditions": [], "ignored_terms": parsed.ignored_terms, "results": [], "total": 0,
                "message": "검색 조건을 인식하지 못했습니다. 도면명, 층수, 국가 등의 조건을 입력하세요."}
    results = search_drawings(drawings, parsed.conditions, body.limit)
    favs = favorite_ids(db, user)
    log_activity(db, user, "drawing_search", "search", None, f"도면 검색: {body.query or '(필터 검색)'}",
                 {"conditions": conditions, "result_count": len(results)}, request)
    db.commit()
    return {
        "conditions": conditions, "ignored_terms": parsed.ignored_terms, "total": len(results),
        "method": "메타데이터·추출 텍스트 조건 일치 (일치도 = 일치한 조건 가중치 합 / 전체 조건 가중치 합)",
        "results": [{"drawing": drawing_out(d, d.id in favs), **score} for d, score in results],
    }
