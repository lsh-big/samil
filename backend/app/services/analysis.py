"""File analysis. Only formats that are actually supported are analysed."""
from collections import Counter
from pathlib import Path

import fitz

SUPPORTED_PREVIEW = {"pdf", "png", "jpg", "jpeg"}


def analyze_pdf(path: Path) -> dict:
    with fitz.open(path) as doc:
        pages = [page.get_text("text") for page in doc]
        return {
            "page_count": len(pages),
            "text": "\n".join(f"[페이지 {i + 1}]\n{t.strip()}" for i, t in enumerate(pages)),
            "pages": [t.strip() for t in pages],
        }


def analyze_dxf(path: Path) -> dict:
    import ezdxf

    doc = ezdxf.readfile(path)
    msp = doc.modelspace()
    entity_counts = Counter(e.dxftype() for e in msp)
    texts = []
    for e in msp.query("TEXT MTEXT"):
        value = e.dxf.text if e.dxftype() == "TEXT" else e.text
        texts.append({"text": value, "layer": e.dxf.layer})
    inserts = Counter(e.dxf.name for e in msp.query("INSERT"))
    blocks = sorted(b.name for b in doc.blocks if not b.name.startswith("*"))
    return {
        "dxf_version": doc.dxfversion,
        "layers": sorted(layer.dxf.name for layer in doc.layers),
        "blocks": blocks,
        "block_inserts": dict(sorted(inserts.items())),
        "entity_counts": dict(sorted(entity_counts.items())),
        "texts": texts,
    }


def analyze_file(path: Path, ext: str) -> tuple[str, int, str, dict]:
    """Returns (status, page_count, extracted_text, analysis)."""
    try:
        if ext == "pdf":
            result = analyze_pdf(path)
            return "analyzed", result["page_count"], result["text"], {"pages": result["pages"]}
        if ext == "dxf":
            result = analyze_dxf(path)
            text = "\n".join(t["text"] for t in result["texts"])
            return "analyzed", 0, text, result
        if ext == "dwg":
            return "unsupported", 0, "", {"message": "DWG는 원본 보관·다운로드만 지원합니다. 분석은 향후 CAD SDK 연동 시 제공됩니다."}
        if ext in {"png", "jpg", "jpeg"}:
            return "image", 1, "", {"message": "이미지 파일은 미리보기만 지원합니다. (OCR 미지원)"}
    except Exception as exc:  # noqa: BLE001 - analysis failure must not block upload
        return "failed", 0, "", {"error": f"파일 분석 실패: {exc}"}
    return "none", 0, "", {}


MAX_PREVIEW_PIXELS = 25_000_000


def render_pdf_page(path: Path, page_no: int, zoom: float) -> bytes:
    with fitz.open(path) as doc:
        if page_no < 1 or page_no > len(doc):
            raise IndexError(page_no)
        page = doc[page_no - 1]
        area = max(page.rect.width * page.rect.height, 1.0)
        zoom = min(zoom, (MAX_PREVIEW_PIXELS / area) ** 0.5)
        pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), alpha=False)
        return pix.tobytes("png")
