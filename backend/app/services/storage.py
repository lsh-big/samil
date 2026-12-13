import hashlib
import re
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile

from ..config import get_settings

DRAWING_EXTENSIONS = {"pdf", "dxf", "dwg", "png", "jpg", "jpeg"}
MAGIC = {
    "pdf": [b"%PDF"],
    "png": [b"\x89PNG"],
    "jpg": [b"\xff\xd8\xff"],
    "jpeg": [b"\xff\xd8\xff"],
    "dwg": [b"AC10"],
}


def storage_root() -> Path:
    root = Path(get_settings().storage_dir)
    root.mkdir(parents=True, exist_ok=True)
    return root


def safe_filename(name: str) -> str:
    name = Path(name or "file").name
    name = re.sub(r"[^\w.\- ()가-힣]", "_", name).strip(" .")
    return name[:200] or "file"


def file_ext(name: str) -> str:
    return Path(name).suffix.lower().lstrip(".")


def validate_content(ext: str, data: bytes) -> None:
    if not data:
        raise HTTPException(400, "빈 파일은 업로드할 수 없습니다.")
    max_bytes = get_settings().max_upload_mb * 1024 * 1024
    if len(data) > max_bytes:
        raise HTTPException(413, f"파일 크기는 최대 {get_settings().max_upload_mb}MB입니다.")
    signatures = MAGIC.get(ext)
    if signatures and not any(data.startswith(sig) for sig in signatures):
        raise HTTPException(400, f"파일 내용이 .{ext} 형식과 일치하지 않습니다.")
    if ext == "dxf":
        head = data[:2048].decode("utf-8", errors="ignore")
        if "SECTION" not in head and not data.startswith(b"AutoCAD Binary DXF"):
            raise HTTPException(400, "파일 내용이 DXF 형식과 일치하지 않습니다.")


async def read_upload(upload: UploadFile, allowed: set[str]) -> tuple[str, str, bytes]:
    original = safe_filename(upload.filename or "")
    ext = file_ext(original)
    if ext not in allowed:
        raise HTTPException(400, f"지원하지 않는 파일 형식입니다: .{ext or '?'} (허용: {', '.join(sorted(allowed))})")
    max_bytes = get_settings().max_upload_mb * 1024 * 1024
    chunks, size = [], 0
    while chunk := await upload.read(1024 * 1024):
        size += len(chunk)
        if size > max_bytes:
            raise HTTPException(413, f"파일 크기는 최대 {get_settings().max_upload_mb}MB입니다.")
        chunks.append(chunk)
    data = b"".join(chunks)
    validate_content(ext, data)
    return original, ext, data


def save_bytes(data: bytes, ext: str, subdir: str = "drawings") -> tuple[str, str]:
    folder = storage_root() / subdir
    folder.mkdir(parents=True, exist_ok=True)
    stored_name = f"{subdir}/{uuid.uuid4().hex}.{ext}"
    (storage_root() / stored_name).write_bytes(data)
    return stored_name, hashlib.sha256(data).hexdigest()


def stored_path(stored_name: str) -> Path:
    root = storage_root().resolve()
    path = (root / stored_name).resolve()
    if root not in path.parents:
        raise HTTPException(400, "잘못된 파일 경로입니다.")
    if not path.exists():
        raise HTTPException(404, "저장된 파일을 찾을 수 없습니다.")
    return path
