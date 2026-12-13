import json
from datetime import datetime
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse, Response
from pydantic import ValidationError
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import ACCESS_LEVELS, DRAWING_TYPES, REVIEW_STATUSES, ActivityLog, Drawing, DrawingVersion, Favorite, Project, User
from ..permissions import (DRAWING_DELETE, DRAWING_DOWNLOAD, DRAWING_READ, DRAWING_RESTRICTED, DRAWING_REVIEW,
                           DRAWING_WRITE, SETTINGS_MANAGE, has_permission)
from ..schemas import DrawingFields, DrawingUpdate, ReviewUpdate, activity_out, drawing_out, version_out
from ..security import require
from ..services.activity import log_activity
from ..services.analysis import SUPPORTED_PREVIEW, analyze_file, render_pdf_page
from ..services.storage import DRAWING_EXTENSIONS, read_upload, save_bytes, stored_path
from .deps import get_drawing_or_404, get_version_or_404, visible_drawings

router = APIRouter(prefix="/api/drawings", tags=["drawings"])

SORTS = {
    "updated_desc": Drawing.updated_at.desc(), "updated_asc": Drawing.updated_at.asc(),
    "created_desc": Drawing.created_at.desc(), "drawing_no": Drawing.drawing_no.asc(), "title": Drawing.title.asc(),
}


def favorite_ids(db: Session, user: User) -> set[int]:
    return {fid for (fid,) in db.query(Favorite.drawing_id).filter(Favorite.user_id == user.id)}


def next_label(version_no: int) -> str:
    label, n = "", version_no
    while n > 0:
        n, r = divmod(n - 1, 26)
        label = chr(65 + r) + label
    return label


def create_version(db: Session, drawing: Drawing, user: User | None, original: str, ext: str, data: bytes,
                   change_note: str, version_label: str | None = None, created_at: datetime | None = None) -> DrawingVersion:
    stored_name, sha = save_bytes(data, ext)
    status, pages, text, analysis = analyze_file(stored_path(stored_name), ext)
    version_no = (max((v.version_no for v in drawing.versions), default=0)) + 1
    if not version_label:
        used = {v.version_label for v in drawing.versions}
        n = version_no
        while next_label(n) in used:
            n += 1
        version_label = next_label(n)
    version = DrawingVersion(
        drawing=drawing, version_no=version_no, version_label=version_label.strip()[:20],
        original_filename=original, stored_name=stored_name, file_ext=ext, file_size=len(data), sha256=sha,
        page_count=pages, extracted_text=text, analysis=analysis, analysis_status=status, change_note=change_note,
        uploaded_by=user.id if user else None, created_at=created_at or datetime.utcnow(),
    )
    db.add(version)
    db.flush()
    drawing.current_version_id = version.id
    drawing.updated_at = created_at or datetime.utcnow()
    return version


def check_project(db: Session, project_id: int | None) -> None:
    if project_id is not None and not db.get(Project, project_id):
        raise HTTPException(400, "존재하지 않는 프로젝트입니다.")


@router.get("/options")
def options(db: Session = Depends(get_db), user: User = Depends(require(DRAWING_READ))):
    q = visible_drawings(db, user)

    def distinct(col):
        return sorted({v for (v,) in q.with_entities(col).distinct() if v})

    return {
        "drawing_types": sorted(set(DRAWING_TYPES) | set(distinct(Drawing.drawing_type))),
        "review_statuses": REVIEW_STATUSES, "access_levels": ACCESS_LEVELS,
        "customers": distinct(Drawing.customer), "countries": distinct(Drawing.export_country),
        "product_models": distinct(Drawing.product_model), "inverter_makers": distinct(Drawing.inverter_maker),
        "control_methods": distinct(Drawing.control_method), "designers": distinct(Drawing.designer),
        "projects": [{"id": p.id, "code": p.code, "name": p.name} for p in db.query(Project).order_by(Project.code)],
        "allowed_extensions": sorted(DRAWING_EXTENSIONS),
    }


@router.get("")
def list_drawings(
    q: str = "", project_id: int | None = None, drawing_type: str = "", review_status: str = "", customer: str = "",
    export_country: str = "", product_model: str = "", favorites_only: bool = False, sort: str = "updated_desc",
    page: int = Query(1, ge=1), size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db), user: User = Depends(require(DRAWING_READ)),
):
    query = visible_drawings(db, user)
    if q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(or_(Drawing.drawing_no.ilike(like), Drawing.title.ilike(like), Drawing.tags.ilike(like),
                                 Drawing.customer.ilike(like), Drawing.product_model.ilike(like)))
    for col, value in ((Drawing.drawing_type, drawing_type), (Drawing.review_status, review_status),
                       (Drawing.customer, customer), (Drawing.export_country, export_country),
                       (Drawing.product_model, product_model)):
        if value:
            query = query.filter(col == value)
    if project_id:
        query = query.filter(Drawing.project_id == project_id)
    favs = favorite_ids(db, user)
    if favorites_only:
        query = query.filter(Drawing.id.in_(favs or {-1}))
    total = query.count()
    items = query.order_by(SORTS.get(sort, SORTS["updated_desc"])).offset((page - 1) * size).limit(size).all()
    return {"total": total, "page": page, "size": size, "items": [drawing_out(d, d.id in favs) for d in items]}


def _parse_fields(metadata: str) -> DrawingFields:
    try:
        return DrawingFields(**json.loads(metadata or "{}"))
    except (json.JSONDecodeError, TypeError):
        raise HTTPException(400, "도면 정보 형식이 올바르지 않습니다.")
    except ValidationError as exc:
        raise HTTPException(422, exc.errors(include_url=False, include_context=False))


@router.post("", status_code=201)
async def create_drawing(
    request: Request, metadata: str = Form(...), file: UploadFile = File(...), change_note: str = Form("최초 등록"),
    db: Session = Depends(get_db), user: User = Depends(require(DRAWING_WRITE)),
):
    fields = _parse_fields(metadata)
    if fields.access_level == "restricted" and not has_permission(user.role, DRAWING_RESTRICTED):
        raise HTTPException(403, "제한 등급 도면을 등록할 권한이 없습니다.")
    if db.query(Drawing).filter(Drawing.drawing_no == fields.drawing_no.strip()).first():
        raise HTTPException(409, f"이미 등록된 도면 번호입니다: {fields.drawing_no}")
    check_project(db, fields.project_id)
    original, ext, data = await read_upload(file, DRAWING_EXTENSIONS)
    drawing = Drawing(**fields.model_dump(), created_by=user.id, review_status=REVIEW_STATUSES[0])
    drawing.drawing_no = drawing.drawing_no.strip()
    db.add(drawing)
    db.flush()
    version = create_version(db, drawing, user, original, ext, data, change_note)
    log_activity(db, user, "drawing_create", "drawing", drawing.id,
                 f"도면 등록: {drawing.drawing_no} {drawing.title} (버전 {version.version_label})", request=request)
    db.commit()
    return drawing_out(get_drawing_or_404(db, user, drawing.id), detail=True)


@router.post("/bulk", status_code=201)
async def bulk_upload(
    request: Request, files: list[UploadFile] = File(...), project_id: int | None = Form(None),
    drawing_type: str = Form(""), db: Session = Depends(get_db), user: User = Depends(require(DRAWING_WRITE)),
):
    if len(files) > 20:
        raise HTTPException(400, "한 번에 최대 20개 파일까지 업로드할 수 있습니다.")
    check_project(db, project_id)
    created, errors = [], []
    for upload in files:
        try:
            original, ext, data = await read_upload(upload, DRAWING_EXTENSIONS)
            drawing_no = original.rsplit(".", 1)[0].strip()[:80]
            if db.query(Drawing).filter(Drawing.drawing_no == drawing_no).first():
                raise HTTPException(409, f"이미 등록된 도면 번호입니다: {drawing_no}")
            drawing = Drawing(drawing_no=drawing_no, title=drawing_no, project_id=project_id, drawing_type=drawing_type,
                              created_by=user.id, notes="다중 업로드로 등록됨 - 도면 정보를 보완하세요.")
            db.add(drawing)
            db.flush()
            create_version(db, drawing, user, original, ext, data, "다중 업로드 최초 등록")
            log_activity(db, user, "drawing_create", "drawing", drawing.id, f"도면 다중 등록: {drawing_no}", request=request)
            db.commit()
            created.append({"id": drawing.id, "drawing_no": drawing_no, "filename": original})
        except HTTPException as exc:
            db.rollback()
            errors.append({"filename": upload.filename, "error": exc.detail})
    return {"created": created, "errors": errors}


@router.get("/{drawing_id}")
def get_drawing(drawing_id: int, request: Request, db: Session = Depends(get_db),
                user: User = Depends(require(DRAWING_READ))):
    drawing = get_drawing_or_404(db, user, drawing_id)
    log_activity(db, user, "drawing_view", "drawing", drawing.id, f"도면 열람: {drawing.drawing_no}", request=request)
    db.commit()
    return drawing_out(drawing, drawing.id in favorite_ids(db, user), detail=True)


@router.put("/{drawing_id}")
def update_drawing(drawing_id: int, body: DrawingUpdate, request: Request, db: Session = Depends(get_db),
                   user: User = Depends(require(DRAWING_WRITE))):
    drawing = get_drawing_or_404(db, user, drawing_id)
    data = body.model_dump(exclude_unset=True)
    if "allow_external_ai" in data and not has_permission(user.role, SETTINGS_MANAGE):
        raise HTTPException(403, "외부 AI 분석 허용은 최고 관리자만 변경할 수 있습니다.")
    if data.get("access_level") == "restricted" and not has_permission(user.role, DRAWING_RESTRICTED):
        raise HTTPException(403, "제한 등급을 지정할 권한이 없습니다.")
    if "project_id" in data:
        check_project(db, data["project_id"])
    changes = {}
    for key, value in data.items():
        old = getattr(drawing, key)
        if old != value:
            changes[key] = [old, value]
            setattr(drawing, key, value)
    if changes:
        drawing.updated_at = datetime.utcnow()
        log_activity(db, user, "drawing_update", "drawing", drawing.id,
                     f"도면 정보 수정: {drawing.drawing_no} ({', '.join(changes)})", changes, request)
        db.commit()
    return drawing_out(drawing, drawing.id in favorite_ids(db, user), detail=True)


@router.delete("/{drawing_id}")
def delete_drawing(drawing_id: int, request: Request, db: Session = Depends(get_db),
                   user: User = Depends(require(DRAWING_DELETE))):
    drawing = get_drawing_or_404(db, user, drawing_id)
    drawing.is_deleted = True
    drawing.updated_at = datetime.utcnow()
    log_activity(db, user, "drawing_delete", "drawing", drawing.id,
                 f"도면 삭제: {drawing.drawing_no} (원본 및 버전 파일은 보존)", request=request)
    db.commit()
    return {"ok": True}


@router.post("/{drawing_id}/versions", status_code=201)
async def add_version(
    drawing_id: int, request: Request, file: UploadFile = File(...), change_note: str = Form(...),
    version_label: str = Form(""), db: Session = Depends(get_db), user: User = Depends(require(DRAWING_WRITE)),
):
    drawing = get_drawing_or_404(db, user, drawing_id)
    if not change_note.strip():
        raise HTTPException(400, "변경 사유를 입력하세요.")
    label = version_label.strip() or None
    if label and any(v.version_label == label for v in drawing.versions):
        raise HTTPException(409, f"이미 존재하는 버전명입니다: {label}")
    original, ext, data = await read_upload(file, DRAWING_EXTENSIONS)
    version = create_version(db, drawing, user, original, ext, data, change_note.strip(), label)
    if drawing.review_status != "작성 중":
        drawing.review_status = "작성 중"
    log_activity(db, user, "drawing_version", "drawing", drawing.id,
                 f"새 버전 등록: {drawing.drawing_no} 버전 {version.version_label} - {change_note.strip()}",
                 request=request)
    db.commit()
    return version_out(version)


@router.patch("/{drawing_id}/review")
def update_review(drawing_id: int, body: ReviewUpdate, request: Request, db: Session = Depends(get_db),
                  user: User = Depends(require(DRAWING_READ))):
    drawing = get_drawing_or_404(db, user, drawing_id)
    if body.status not in REVIEW_STATUSES:
        raise HTTPException(400, "올바르지 않은 검토 상태입니다.")
    reviewer_only = {"검토 중", "수정 요청", "승인 완료"}
    needed = DRAWING_REVIEW if body.status in reviewer_only else DRAWING_WRITE
    if not has_permission(user.role, needed):
        raise HTTPException(403, f"'{body.status}' 상태로 변경할 권한이 없습니다.")
    if body.status == "승인 완료" and body.version_id != drawing.current_version_id:
        raise HTTPException(409, "검토한 버전이 최신 버전이 아닙니다. 최신 버전을 확인한 뒤 다시 승인하세요.")
    old = drawing.review_status
    drawing.review_status = body.status
    drawing.updated_at = datetime.utcnow()
    action = "drawing_approve" if body.status == "승인 완료" else "drawing_review"
    log_activity(db, user, action, "drawing", drawing.id, f"검토 상태 변경: {drawing.drawing_no} {old} → {body.status}",
                 {"from": old, "to": body.status, "comment": body.comment}, request)
    db.commit()
    return drawing_out(drawing, drawing.id in favorite_ids(db, user), detail=True)


@router.post("/{drawing_id}/favorite")
def toggle_favorite(drawing_id: int, db: Session = Depends(get_db), user: User = Depends(require(DRAWING_READ))):
    drawing = get_drawing_or_404(db, user, drawing_id)
    fav = db.query(Favorite).filter_by(user_id=user.id, drawing_id=drawing.id).first()
    if fav:
        db.delete(fav)
    else:
        db.add(Favorite(user_id=user.id, drawing_id=drawing.id))
    db.commit()
    return {"favorite": fav is None}


@router.get("/{drawing_id}/history")
def history(drawing_id: int, db: Session = Depends(get_db), user: User = Depends(require(DRAWING_READ))):
    drawing = get_drawing_or_404(db, user, drawing_id)
    logs = (db.query(ActivityLog).filter(ActivityLog.entity_type == "drawing", ActivityLog.entity_id == drawing.id,
                                         ActivityLog.action != "drawing_view")
            .order_by(ActivityLog.created_at.desc()).limit(200))
    return [activity_out(a) for a in logs]


@router.get("/versions/{version_id}/preview")
def preview_info(version_id: int, db: Session = Depends(get_db), user: User = Depends(require(DRAWING_READ))):
    v = get_version_or_404(db, user, version_id)
    pdf_failed = v.file_ext == "pdf" and not v.page_count
    previewable = v.file_ext in SUPPORTED_PREVIEW and not pdf_failed
    return {"version_id": v.id, "file_ext": v.file_ext, "previewable": previewable,
            "page_count": v.page_count if v.file_ext == "pdf" else (1 if previewable else 0),
            "message": None if previewable else
            "PDF 분석에 실패해 미리보기를 제공할 수 없습니다. 원본을 다운로드하여 확인하세요." if pdf_failed else
            ("DWG 미리보기는 지원하지 않습니다. 원본을 다운로드하여 CAD 프로그램에서 확인하세요." if v.file_ext == "dwg"
             else "DXF는 도면 이미지 미리보기 대신 추출된 레이어·블록·텍스트 정보를 제공합니다.")}


@router.get("/versions/{version_id}/pages/{page_no}")
def preview_page(version_id: int, page_no: int, zoom: float = Query(1.5, ge=0.5, le=4),
                 db: Session = Depends(get_db), user: User = Depends(require(DRAWING_READ))):
    v = get_version_or_404(db, user, version_id)
    path = stored_path(v.stored_name)
    if v.file_ext in {"png", "jpg", "jpeg"}:
        return FileResponse(path, media_type="image/png" if v.file_ext == "png" else "image/jpeg")
    if v.file_ext != "pdf":
        raise HTTPException(400, "이 파일 형식은 미리보기를 지원하지 않습니다.")
    try:
        png = render_pdf_page(path, page_no, zoom)
    except IndexError:
        raise HTTPException(404, "페이지 번호가 범위를 벗어났습니다.")
    return Response(png, media_type="image/png", headers={"Cache-Control": "no-store"})


@router.get("/versions/{version_id}/download")
def download(version_id: int, request: Request, db: Session = Depends(get_db),
             user: User = Depends(require(DRAWING_DOWNLOAD))):
    v = get_version_or_404(db, user, version_id)
    path = stored_path(v.stored_name)
    log_activity(db, user, "drawing_download", "drawing", v.drawing_id,
                 f"도면 다운로드: {v.drawing.drawing_no} 버전 {v.version_label} ({v.original_filename})", request=request)
    db.commit()
    return FileResponse(path, media_type="application/octet-stream",
                        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(v.original_filename)}"})


@router.get("/stats/count")
def count(db: Session = Depends(get_db), user: User = Depends(require(DRAWING_READ))):
    return {"total": visible_drawings(db, user).with_entities(func.count(Drawing.id)).scalar()}
