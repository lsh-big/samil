from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from .models import ActivityLog, Drawing, DrawingVersion, Project, User
from .permissions import ROLE_LABELS, Role, permissions_for


def check_password_bytes(v: str) -> str:
    if len(v.encode("utf-8")) > 72:
        raise ValueError("비밀번호는 UTF-8 기준 72바이트 이하여야 합니다.")
    return v


class LoginRequest(BaseModel):
    username: str
    password: str


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_.-]+$")
    full_name: str = Field(min_length=1, max_length=100)
    email: str = ""
    department: str = ""
    role: Role
    password: str = Field(min_length=8, max_length=128)

    @field_validator("password")
    @classmethod
    def _bcrypt_limit(cls, v: str) -> str:
        return check_password_bytes(v)


class UserUpdate(BaseModel):
    full_name: str | None = None
    email: str | None = None
    department: str | None = None
    role: Role | None = None
    is_active: bool | None = None
    password: str | None = Field(default=None, min_length=8, max_length=128)

    @field_validator("password")
    @classmethod
    def _bcrypt_limit(cls, v: str | None) -> str | None:
        return check_password_bytes(v) if v is not None else v


class DrawingFields(BaseModel):
    drawing_no: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=200)
    project_id: int | None = None
    product_model: str = ""
    drawing_type: str = ""
    customer: str = ""
    export_country: str = ""
    designer: str = ""
    floors: int | None = Field(default=None, ge=1, le=300)
    rated_load_kg: int | None = Field(default=None, ge=0, le=100000)
    speed_mps: float | None = Field(default=None, ge=0, le=30)
    inverter_maker: str = ""
    control_method: str = ""
    notes: str = ""
    tags: str = ""
    access_level: str = Field(default="normal", pattern="^(normal|restricted)$")


class DrawingUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    project_id: int | None = None
    product_model: str | None = None
    drawing_type: str | None = None
    customer: str | None = None
    export_country: str | None = None
    designer: str | None = None
    floors: int | None = Field(default=None, ge=1, le=300)
    rated_load_kg: int | None = Field(default=None, ge=0, le=100000)
    speed_mps: float | None = Field(default=None, ge=0, le=30)
    inverter_maker: str | None = None
    control_method: str | None = None
    notes: str | None = None
    tags: str | None = None
    access_level: str | None = Field(default=None, pattern="^(normal|restricted)$")
    allow_external_ai: bool | None = None


class ReviewUpdate(BaseModel):
    status: str
    comment: str = ""
    version_id: int | None = None


class SearchRequest(BaseModel):
    query: str = ""
    filters: dict = {}
    limit: int = Field(default=30, ge=1, le=100)


def iso(dt: datetime | None) -> str | None:
    return dt.isoformat() + "Z" if dt else None


def user_out(u: User) -> dict:
    return {
        "id": u.id, "username": u.username, "full_name": u.full_name, "email": u.email,
        "department": u.department, "role": u.role, "role_label": ROLE_LABELS.get(Role(u.role), u.role),
        "is_active": u.is_active, "created_at": iso(u.created_at), "last_login_at": iso(u.last_login_at),
        "permissions": permissions_for(u.role),
    }


def project_out(p: Project, drawing_count: int | None = None) -> dict:
    return {
        "id": p.id, "code": p.code, "name": p.name, "customer": p.customer, "country": p.country,
        "product_model": p.product_model, "status": p.status, "manager": p.manager.full_name if p.manager else None,
        "due_date": iso(p.due_date), "description": p.description, "is_demo": p.is_demo,
        "created_at": iso(p.created_at), "updated_at": iso(p.updated_at), "drawing_count": drawing_count,
    }


def version_out(v: DrawingVersion) -> dict:
    return {
        "id": v.id, "drawing_id": v.drawing_id, "version_no": v.version_no, "version_label": v.version_label,
        "original_filename": v.original_filename, "file_ext": v.file_ext, "file_size": v.file_size,
        "sha256": v.sha256, "page_count": v.page_count, "analysis_status": v.analysis_status,
        "change_note": v.change_note, "uploaded_by": v.uploader.full_name if v.uploader else None,
        "created_at": iso(v.created_at),
    }


def drawing_out(d: Drawing, favorite: bool = False, detail: bool = False) -> dict:
    cv = d.current_version
    out = {
        "id": d.id, "drawing_no": d.drawing_no, "title": d.title, "project_id": d.project_id,
        "project_name": d.project.name if d.project else None, "product_model": d.product_model,
        "drawing_type": d.drawing_type, "customer": d.customer, "export_country": d.export_country,
        "designer": d.designer, "floors": d.floors, "rated_load_kg": d.rated_load_kg, "speed_mps": d.speed_mps,
        "inverter_maker": d.inverter_maker, "control_method": d.control_method, "review_status": d.review_status,
        "notes": d.notes, "tags": d.tag_list, "access_level": d.access_level,
        "allow_external_ai": d.allow_external_ai, "is_demo": d.is_demo, "favorite": favorite,
        "created_at": iso(d.created_at), "updated_at": iso(d.updated_at),
        "current_version": version_out(cv) if cv else None, "version_count": len(d.versions),
    }
    if detail:
        out["versions"] = [version_out(v) for v in reversed(d.versions)]
        out["analysis"] = cv.analysis if cv and cv.file_ext == "dxf" else (
            {"message": cv.analysis.get("message") or cv.analysis.get("error")} if cv and cv.file_ext != "pdf" else None)
        out["extracted_text"] = cv.extracted_text if cv else ""
    return out


def activity_out(a: ActivityLog) -> dict:
    return {
        "id": a.id, "user": a.user.full_name if a.user else "시스템", "username": a.user.username if a.user else None,
        "action": a.action, "entity_type": a.entity_type, "entity_id": a.entity_id, "summary": a.summary,
        "details": a.details, "ip_address": a.ip_address, "created_at": iso(a.created_at),
    }
