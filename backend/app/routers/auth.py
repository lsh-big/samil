from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User
from ..schemas import LoginRequest, user_out
from ..security import create_access_token, get_current_user, verify_password
from ..services.activity import log_activity

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login")
def login(body: LoginRequest, request: Request, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == body.username.strip()).first()
    if not user or not verify_password(body.password, user.password_hash):
        log_activity(db, None, "login_failed", "user", None, f"로그인 실패: {body.username}", request=request)
        db.commit()
        raise HTTPException(401, "아이디 또는 비밀번호가 올바르지 않습니다.")
    if not user.is_active:
        raise HTTPException(403, "비활성화된 계정입니다. 관리자에게 문의하세요.")
    user.last_login_at = datetime.utcnow()
    log_activity(db, user, "login", "user", user.id, f"{user.full_name} 로그인", request=request)
    db.commit()
    return {"access_token": create_access_token(user), "token_type": "bearer", "user": user_out(user)}


@router.post("/logout")
def logout(request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    log_activity(db, user, "logout", "user", user.id, f"{user.full_name} 로그아웃", request=request)
    db.commit()
    return {"ok": True}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return user_out(user)
