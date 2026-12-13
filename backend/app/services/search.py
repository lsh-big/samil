"""Metadata / extracted-text drawing search with transparent scoring.

Score = sum(earned weight) / sum(condition weight) * 100.
Each condition reports whether it matched fully, partially or not at all.
The matcher is kept behind ``search_drawings`` so a vector/semantic backend can be
added later without changing the API contract.
"""
import re
from dataclasses import dataclass, field

from sqlalchemy.orm import Session

from ..models import Drawing

STOPWORDS = {
    "찾아줘", "찾아", "보여줘", "알려줘", "검색", "도면", "도면을", "설계도면", "자료", "설계자료", "관련",
    "엘리베이터", "제어반", "수출용", "수출", "이상", "이하", "초과", "미만", "있는", "해줘", "줘", "및", "그리고",
}
PARTICLES = ("으로", "에서", "을", "를", "이", "가", "은", "는", "의", "용", "로", "에", "와", "과")
COUNTRY_ALIASES = {
    "한국": "대한민국", "국내": "대한민국", "korea": "대한민국", "vietnam": "베트남", "indonesia": "인도네시아",
    "philippines": "필리핀", "mongolia": "몽골", "uae": "아랍에미리트",
}
WEIGHTS = {
    "drawing_no": 3, "product_model": 3, "floors": 2, "rated_load_kg": 2, "speed_mps": 2, "export_country": 2,
    "customer": 2, "inverter_maker": 2, "drawing_type": 2, "title": 1, "tags": 1, "keyword": 1,
}
LABELS = {
    "drawing_no": "도면 번호", "product_model": "제품 모델", "floors": "운행 층수", "rated_load_kg": "정격하중",
    "speed_mps": "운행 속도", "export_country": "설치 국가", "customer": "고객사", "inverter_maker": "인버터 제조사",
    "drawing_type": "도면 유형", "title": "도면명", "tags": "검색 태그", "keyword": "키워드",
}


@dataclass
class Condition:
    field: str
    value: str | int | float
    op: str = "contains"  # contains | eq | gte | lte | gt | lt
    source: str = "filter"  # filter | query

    @property
    def weight(self) -> int:
        return WEIGHTS[self.field]

    def describe(self) -> str:
        ops = {"eq": "=", "gte": "≥", "lte": "≤", "gt": ">", "lt": "<", "contains": "포함"}
        return f"{LABELS[self.field]} {ops[self.op]} {self.value}"


@dataclass
class ParsedQuery:
    conditions: list[Condition] = field(default_factory=list)
    ignored_terms: list[str] = field(default_factory=list)


def _strip_particle(token: str) -> str:
    for p in PARTICLES:
        if len(token) > len(p) + 1 and token.endswith(p):
            return token[: -len(p)]
    return token


def parse_query(drawings: list[Drawing], query: str) -> ParsedQuery:
    parsed = ParsedQuery()
    text = query.strip()
    if not text:
        return parsed
    remaining = text

    for m in re.finditer(r"(\d+)\s*층\s*(이상|이하|초과|미만)?", text):
        op = {"이상": "gte", "이하": "lte", "초과": "gt", "미만": "lt"}.get(m.group(2) or "", "eq")
        parsed.conditions.append(Condition("floors", int(m.group(1)), op, "query"))
        remaining = remaining.replace(m.group(0), " ")
    m = re.search(r"(\d{1,3}(?:,\d{3})+|\d+)\s*kg", text, re.I)
    if m:
        parsed.conditions.append(Condition("rated_load_kg", int(m.group(1).replace(",", "")), "eq", "query"))
        remaining = remaining.replace(m.group(0), " ")
    m = re.search(r"(\d+(?:\.\d+)?)\s*m/s", text, re.I)
    if m:
        parsed.conditions.append(Condition("speed_mps", float(m.group(1)), "eq", "query"))
        remaining = remaining.replace(m.group(0), " ")

    lower = remaining.lower()
    known: dict[str, set[str]] = {
        f: {getattr(d, f) for d in drawings if getattr(d, f)}
        for f in ("export_country", "customer", "inverter_maker", "drawing_type", "product_model", "drawing_no")
    }
    for alias, country in COUNTRY_ALIASES.items():
        if alias in lower and country in known["export_country"]:
            parsed.conditions.append(Condition("export_country", country, "contains", "query"))
            lower = lower.replace(alias, " ")
    for fname in ("drawing_no", "product_model", "export_country", "customer", "inverter_maker", "drawing_type"):
        for value in sorted(known[fname], key=len, reverse=True):
            probe = re.sub(r"\(.*?\)", "", value).strip().lower()
            if probe and probe in lower:
                parsed.conditions.append(Condition(fname, value, "contains", "query"))
                lower = lower.replace(probe, " ")
                break

    for raw in re.split(r"[\s,.?!·/]+", lower):
        token = _strip_particle(raw.strip())
        if not token:
            continue
        if token in STOPWORDS or raw in STOPWORDS or len(token) < 2:
            parsed.ignored_terms.append(raw)
            continue
        parsed.conditions.append(Condition("keyword", token, "contains", "query"))
    return parsed


def _num_match(cond: Condition, actual: float | None, tolerance: float) -> tuple[float, str]:
    if actual is None:
        return 0.0, "도면에 값이 등록되지 않음"
    v = float(cond.value)
    checks = {"gte": actual >= v, "lte": actual <= v, "gt": actual > v, "lt": actual < v}
    if cond.op in checks:
        return (1.0, f"등록값 {actual:g} 조건 충족") if checks[cond.op] else (0.0, f"등록값 {actual:g} 조건 불충족")
    if actual == v:
        return 1.0, f"등록값 {actual:g} 일치"
    if abs(actual - v) <= tolerance:
        return 0.5, f"등록값 {actual:g} (허용 오차 ±{tolerance:g} 이내 근접, 50% 반영)"
    return 0.0, f"등록값 {actual:g} 불일치"


def _text_match(cond: Condition, drawing: Drawing) -> tuple[float, str]:
    needle = str(cond.value).lower()
    if cond.field == "keyword":
        version = drawing.current_version
        sources = {
            "도면명": drawing.title, "도면 번호": drawing.drawing_no, "검색 태그": drawing.tags, "비고": drawing.notes,
            "프로젝트": drawing.project.name if drawing.project else "", "제어 방식": drawing.control_method,
            "추출 텍스트": version.extracted_text if version else "",
        }
        hits = [name for name, value in sources.items() if value and needle in value.lower()]
        return (1.0, f"{', '.join(hits)}에서 발견") if hits else (0.0, "등록 정보·추출 텍스트에 없음")
    actual = getattr(drawing, cond.field) or ""
    if needle in actual.lower():
        return 1.0, f"등록값 '{actual}' 일치"
    return 0.0, f"등록값 '{actual or '-'}' 불일치"


def score_drawing(drawing: Drawing, conditions: list[Condition]) -> dict:
    reasons, earned_total, weight_total = [], 0.0, 0
    for cond in conditions:
        if cond.field == "floors":
            ratio, detail = _num_match(cond, drawing.floors, 2)
        elif cond.field == "rated_load_kg":
            ratio, detail = _num_match(cond, drawing.rated_load_kg, float(cond.value) * 0.1)
        elif cond.field == "speed_mps":
            ratio, detail = _num_match(cond, drawing.speed_mps, 0.25)
        else:
            ratio, detail = _text_match(cond, drawing)
        earned = cond.weight * ratio
        earned_total += earned
        weight_total += cond.weight
        reasons.append({
            "condition": cond.describe(), "field": cond.field, "source": cond.source, "weight": cond.weight,
            "earned": earned, "result": "full" if ratio == 1 else "partial" if ratio > 0 else "none", "detail": detail,
        })
    score = round(earned_total / weight_total * 100, 1) if weight_total else 0.0
    return {"score": score, "earned_weight": earned_total, "total_weight": weight_total, "reasons": reasons}


def build_conditions(drawings: list[Drawing], query: str, filters: dict) -> ParsedQuery:
    parsed = parse_query(drawings, query)
    numeric_ops = {"floors_min": ("floors", "gte"), "floors_max": ("floors", "lte"), "floors": ("floors", "eq"),
                   "rated_load_kg": ("rated_load_kg", "eq"), "speed_mps": ("speed_mps", "eq")}
    for key, (fname, op) in numeric_ops.items():
        if filters.get(key) not in (None, ""):
            parsed.conditions.append(Condition(fname, filters[key], op))
    for fname in ("drawing_no", "product_model", "export_country", "customer", "inverter_maker", "drawing_type", "title", "tags"):
        if filters.get(fname):
            parsed.conditions.append(Condition(fname, str(filters[fname]).strip()))
    return parsed


def search_drawings(drawings: list[Drawing], conditions: list[Condition], limit: int = 50) -> list[tuple[Drawing, dict]]:
    scored = [(d, score_drawing(d, conditions)) for d in drawings]
    scored = [item for item in scored if item[1]["score"] > 0]
    scored.sort(key=lambda item: (-item[1]["score"], -item[0].updated_at.timestamp()))
    return scored[:limit]
