from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User
from ..permissions import ROLE_LABELS, USER_MANAGE
from ..schemas import UserCreate, UserUpdate, user_out
from ..security import hash_password, require
from ..services.activity import log_activity

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("/roles")
def roles(_: User = Depends(require(USER_MANAGE))):
    return [{"value": r.value, "label": label} for r, label in ROLE_LABELS.items()]


@router.get("")
def list_users(db: Session = Depends(get_db), _: User = Depends(require(USER_MANAGE))):
    return [user_out(u) for u in db.query(User).order_by(User.id)]


@router.post("", status_code=201)
def create_user(body: UserCreate, request: Request, db: Session = Depends(get_db),
                admin: User = Depends(require(USER_MANAGE))):
    if db.query(User).filter(User.username == body.username).first():
        raise HTTPException(409, "이미 사용 중인 아이디입니다.")
    user = User(username=body.username, full_name=body.full_name, email=body.email, department=body.department,
                role=body.role.value, password_hash=hash_password(body.password))
    db.add(user)
    db.flush()
    log_activity(db, admin, "user_create", "user", user.id, f"사용자 등록: {user.username} ({body.role.value})",
                 request=request)
    db.commit()
    return user_out(user)


@router.put("/{user_id}")
def update_user(user_id: int, body: UserUpdate, request: Request, db: Session = Depends(get_db),
                admin: User = Depends(require(USER_MANAGE))):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "사용자를 찾을 수 없습니다.")
    if user.id == admin.id and (body.is_active is False or (body.role and body.role.value != user.role)):
        raise HTTPException(400, "본인 계정의 역할 변경 또는 비활성화는 할 수 없습니다.")
    changes = {}
    for key in ("full_name", "email", "department", "is_active"):
        value = getattr(body, key)
        if value is not None and value != getattr(user, key):
            changes[key] = [getattr(user, key), value]
            setattr(user, key, value)
    if body.role and body.role.value != user.role:
        changes["role"] = [user.role, body.role.value]
        user.role = body.role.value
    if body.password:
        user.password_hash = hash_password(body.password)
        changes["password"] = "변경됨"
    log_activity(db, admin, "user_update", "user", user.id, f"사용자 수정: {user.username}", changes, request)
    db.commit()
    return user_out(user)
