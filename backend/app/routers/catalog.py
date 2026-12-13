"""Read-only listings for Phase 2 modules (projects, parts, technical documents)."""
from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Drawing, Part, Project, TechDocument, User
from ..permissions import DRAWING_READ
from ..schemas import iso, project_out
from ..security import require

router = APIRouter(prefix="/api", tags=["catalog"])


@router.get("/projects")
def projects(db: Session = Depends(get_db), _: User = Depends(require(DRAWING_READ))):
    counts = dict(db.query(Drawing.project_id, func.count(Drawing.id)).filter(Drawing.is_deleted.is_(False))
                  .group_by(Drawing.project_id).all())
    return [project_out(p, counts.get(p.id, 0)) for p in db.query(Project).order_by(Project.code)]


@router.get("/parts")
def parts(q: str = "", category: str = "", page: int = Query(1, ge=1), size: int = Query(25, ge=1, le=100),
          db: Session = Depends(get_db), _: User = Depends(require(DRAWING_READ))):
    query = db.query(Part)
    if q:
        like = f"%{q}%"
        query = query.filter(or_(Part.code.ilike(like), Part.name.ilike(like), Part.model_name.ilike(like),
                                 Part.manufacturer.ilike(like)))
    if category:
        query = query.filter(Part.category == category)
    total = query.count()
    items = query.order_by(Part.code).offset((page - 1) * size).limit(size)
    categories = [c for (c,) in db.query(Part.category).distinct().order_by(Part.category)]
    return {"total": total, "categories": categories, "items": [
        {"id": p.id, "code": p.code, "name": p.name, "category": p.category, "manufacturer": p.manufacturer,
         "model_name": p.model_name, "spec": p.spec, "unit_price": p.unit_price, "supplier": p.supplier,
         "stock_qty": p.stock_qty, "is_demo": p.is_demo, "updated_at": iso(p.updated_at)} for p in items]}


@router.get("/documents")
def documents(db: Session = Depends(get_db), _: User = Depends(require(DRAWING_READ))):
    return [{"id": t.id, "title": t.title, "category": t.category, "version": t.version,
             "original_filename": t.original_filename, "is_demo": t.is_demo, "created_at": iso(t.created_at)}
            for t in db.query(TechDocument).order_by(TechDocument.created_at.desc())]
