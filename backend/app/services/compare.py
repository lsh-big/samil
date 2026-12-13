import difflib
from collections import Counter

from ..models import Drawing, DrawingVersion

DRAWING_FIELDS = {
    "drawing_no": "도면 번호", "title": "도면명", "product_model": "제품 모델명", "drawing_type": "도면 유형",
    "customer": "고객사", "export_country": "수출 국가", "designer": "설계 담당자", "floors": "운행 층수",
    "rated_load_kg": "정격하중(kg)", "speed_mps": "운행 속도(m/s)", "inverter_maker": "인버터 제조사",
    "control_method": "제어 방식", "review_status": "검토 상태", "tags": "검색 태그", "notes": "비고",
}
NOTICE = [
    "텍스트 비교는 PDF/DXF에서 추출 가능한 문자열만 대상으로 합니다.",
    "텍스트 변경만으로 실제 회로 연결이나 도면 형상이 변경되었다고 단정할 수 없습니다.",
    "전기적 연결 관계 및 형상 비교는 향후 CAD 전문 기능으로 제공될 예정입니다.",
    "비교 결과는 전문 설계자의 검토를 전제로 합니다.",
]


def _lines(text: str) -> list[str]:
    return [line.strip() for line in text.splitlines() if line.strip() and not line.startswith("[페이지 ")]


def compare_metadata(left: Drawing, right: Drawing, lv: DrawingVersion, rv: DrawingVersion) -> list[dict]:
    rows = []
    for key, label in DRAWING_FIELDS.items():
        a, b = getattr(left, key), getattr(right, key)
        rows.append({"field": key, "label": label, "left": a, "right": b, "changed": (a or "") != (b or "")})
    for key, label in {"version_label": "버전", "original_filename": "파일명", "file_ext": "파일 형식",
                       "page_count": "페이지 수", "file_size": "파일 크기(byte)"}.items():
        a, b = getattr(lv, key), getattr(rv, key)
        rows.append({"field": key, "label": label, "left": a, "right": b, "changed": a != b})
    return rows


def compare_text(left_text: str, right_text: str) -> dict:
    a, b = _lines(left_text), _lines(right_text)
    added, removed, modified = [], [], []
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if tag == "insert":
            added.extend(b[j1:j2])
        elif tag == "delete":
            removed.extend(a[i1:i2])
        elif tag == "replace":
            old, new = a[i1:i2], b[j1:j2]
            for k in range(max(len(old), len(new))):
                if k < len(old) and k < len(new):
                    modified.append({"before": old[k], "after": new[k]})
                elif k < len(old):
                    removed.append(old[k])
                else:
                    added.append(new[k])
    return {"added": added, "removed": removed, "modified": modified,
            "left_line_count": len(a), "right_line_count": len(b)}


def _set_diff(a: list, b: list) -> dict:
    return {"added": sorted(set(b) - set(a)), "removed": sorted(set(a) - set(b))}


def _count_diff(a: dict, b: dict) -> list[dict]:
    return [{"name": k, "left": a.get(k, 0), "right": b.get(k, 0)}
            for k in sorted(set(a) | set(b)) if a.get(k, 0) != b.get(k, 0)]


def compare_dxf(a: dict, b: dict) -> dict:
    ta = Counter(t["text"] for t in a.get("texts", []))
    tb = Counter(t["text"] for t in b.get("texts", []))
    return {
        "layers": _set_diff(a.get("layers", []), b.get("layers", [])),
        "blocks": _set_diff(a.get("blocks", []), b.get("blocks", [])),
        "block_inserts": _count_diff(a.get("block_inserts", {}), b.get("block_inserts", {})),
        "entity_counts": _count_diff(a.get("entity_counts", {}), b.get("entity_counts", {})),
        "texts": {"added": sorted((tb - ta).elements()), "removed": sorted((ta - tb).elements())},
    }


def compare_versions(lv: DrawingVersion, rv: DrawingVersion) -> dict:
    result = {
        "metadata": compare_metadata(lv.drawing, rv.drawing, lv, rv),
        "text": None,
        "dxf": None,
        "notice": NOTICE,
        "limitations": [],
    }
    text_capable = {"pdf", "dxf"}
    if lv.file_ext in text_capable and rv.file_ext in text_capable:
        if lv.analysis_status == rv.analysis_status == "analyzed":
            result["text"] = compare_text(lv.extracted_text, rv.extracted_text)
        else:
            result["limitations"].append("한쪽 이상의 파일 분석에 실패해 텍스트 비교를 생략했습니다.")
    else:
        result["limitations"].append("한쪽 이상이 텍스트 추출 미지원 형식(DWG/이미지)이므로 텍스트 비교를 생략했습니다.")
    if lv.file_ext == "dxf" and rv.file_ext == "dxf" and lv.analysis_status == rv.analysis_status == "analyzed":
        result["dxf"] = compare_dxf(lv.analysis, rv.analysis)
    if lv.file_ext != rv.file_ext:
        result["limitations"].append(f"파일 형식이 다릅니다 (.{lv.file_ext} / .{rv.file_ext}).")
    return result


def render_report(lv: DrawingVersion, rv: DrawingVersion, result: dict) -> str:
    out = ["S-Design AI 도면 비교 결과", "=" * 40,
           f"기존: {lv.drawing.drawing_no} {lv.drawing.title} (버전 {lv.version_label}, {lv.original_filename})",
           f"변경: {rv.drawing.drawing_no} {rv.drawing.title} (버전 {rv.version_label}, {rv.original_filename})", "",
           "[등록정보 변경]"]
    changed = [r for r in result["metadata"] if r["changed"]]
    out += [f"- {r['label']}: {r['left']} → {r['right']}" for r in changed] or ["- 변경 없음"]
    if result["text"]:
        t = result["text"]
        out += ["", f"[추출 텍스트] 추가 {len(t['added'])} / 삭제 {len(t['removed'])} / 수정 {len(t['modified'])}"]
        out += [f"+ {x}" for x in t["added"]] + [f"- {x}" for x in t["removed"]]
        out += [f"~ {m['before']} → {m['after']}" for m in t["modified"]]
    if result["dxf"]:
        d = result["dxf"]
        out += ["", "[DXF 구조]"]
        for key, label in (("layers", "레이어"), ("blocks", "블록"), ("texts", "텍스트")):
            out += [f"+ {label}: {x}" for x in d[key]["added"]] + [f"- {label}: {x}" for x in d[key]["removed"]]
        out += [f"~ 블록 배치 {x['name']}: {x['left']} → {x['right']}" for x in d["block_inserts"]]
        out += [f"~ 객체 {x['name']}: {x['left']} → {x['right']}" for x in d["entity_counts"]]
    out += ["", "[유의사항]"] + [f"- {n}" for n in result["notice"] + result["limitations"]]
    return "\n".join(out) + "\n"
