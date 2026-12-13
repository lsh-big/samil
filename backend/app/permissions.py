from enum import Enum


class Role(str, Enum):
    super_admin = "super_admin"
    lab_admin = "lab_admin"
    designer = "designer"
    production = "production"
    viewer = "viewer"


ROLE_LABELS = {
    Role.super_admin: "최고 관리자",
    Role.lab_admin: "연구소 관리자",
    Role.designer: "설계 담당자",
    Role.production: "생산 담당자",
    Role.viewer: "일반 열람자",
}

DRAWING_READ = "drawing:read"
DRAWING_DOWNLOAD = "drawing:download"
DRAWING_WRITE = "drawing:write"
DRAWING_DELETE = "drawing:delete"
DRAWING_REVIEW = "drawing:review"
DRAWING_RESTRICTED = "drawing:restricted"
USER_MANAGE = "user:manage"
ACTIVITY_READ = "activity:read"
SETTINGS_MANAGE = "settings:manage"

ROLE_PERMISSIONS: dict[Role, set[str]] = {
    Role.super_admin: {
        DRAWING_READ, DRAWING_DOWNLOAD, DRAWING_WRITE, DRAWING_DELETE, DRAWING_REVIEW,
        DRAWING_RESTRICTED, USER_MANAGE, ACTIVITY_READ, SETTINGS_MANAGE,
    },
    Role.lab_admin: {
        DRAWING_READ, DRAWING_DOWNLOAD, DRAWING_WRITE, DRAWING_DELETE, DRAWING_REVIEW,
        DRAWING_RESTRICTED, ACTIVITY_READ,
    },
    Role.designer: {DRAWING_READ, DRAWING_DOWNLOAD, DRAWING_WRITE, DRAWING_RESTRICTED},
    Role.production: {DRAWING_READ, DRAWING_DOWNLOAD},
    Role.viewer: {DRAWING_READ},
}


def has_permission(role: str, permission: str) -> bool:
    try:
        return permission in ROLE_PERMISSIONS[Role(role)]
    except ValueError:
        return False


def permissions_for(role: str) -> list[str]:
    try:
        return sorted(ROLE_PERMISSIONS[Role(role)])
    except ValueError:
        return []
