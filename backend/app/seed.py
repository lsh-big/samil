"""Demo data generator.

Usage (from backend/):  python -m app.seed [--reset]

All generated data is fictional and marked DEMO / NOT FOR PRODUCTION.
No real circuit or safety-circuit design is generated.
"""
import argparse
import io
import random
import shutil
from datetime import datetime, timedelta

import ezdxf
import fitz
from openpyxl import Workbook

from .config import get_settings
from .database import Base, SessionLocal, engine
from .models import PROJECT_STATUSES, ActivityLog, Drawing, Part, Project, TechDocument, User
from .routers.drawings import create_version
from .security import hash_password
from .services.storage import save_bytes, storage_root

DEMO_PASSWORD = "Demo1234!"
WATERMARK = "DEMO / NOT FOR PRODUCTION"
RNG = random.Random(20261214)
NOW = datetime.utcnow().replace(microsecond=0)

USERS = [
    ("admin", "관리자(데모)", "super_admin", "경영지원팀"),
    ("labadmin", "연구소장(데모)", "lab_admin", "기술연구소"),
    ("designer", "김설계(데모)", "designer", "설계팀"),
    ("designer2", "박도면(데모)", "designer", "설계팀"),
    ("production", "이생산(데모)", "production", "생산팀"),
    ("viewer", "최열람(데모)", "viewer", "영업팀"),
]
CUSTOMERS = [
    ("한빛건설(가상)", "대한민국"), ("미래타워개발(가상)", "대한민국"), ("Saigon Skyline JSC (DEMO)", "베트남"),
    ("Hanoi Metro Living (DEMO)", "베트남"), ("Jakarta Prima Tower (DEMO)", "인도네시아"),
    ("Manila Bay Homes (DEMO)", "필리핀"), ("Ulaanbaatar Center (DEMO)", "몽골"), ("Gulf Star Realty (DEMO)", "아랍에미리트"),
]
MODELS = ["SD-CP100", "SD-CP200", "SD-CP300", "SD-MR400"]
INVERTERS = ["DEMO-INV A사", "DEMO-INV B사", "DEMO-INV C사"]
CONTROLS = ["VVVF 인버터 제어", "VVVF 인버터 제어(MRL)", "군관리 제어(데모)"]
DRAWING_TYPES = ["제어반 외형도", "부품 배치도", "단자대 배치도", "덕트 배치도", "명판 도면"]
TYPE_CODES = {"제어반 외형도": "OL", "부품 배치도": "LY", "단자대 배치도": "TB", "덕트 배치도": "DT", "명판 도면": "NP"}
PART_CATEGORIES = ["인버터", "차단기", "릴레이", "전자접촉기", "전원공급장치", "메인보드", "단자대", "센서", "통신장치", "기타 부품"]
DOC_CATEGORIES = ["제품 매뉴얼", "부품 사양서", "연구개발 문서", "기술검토 보고서", "품질관리 문서", "고장 사례",
                  "유지보수 자료", "설계 표준", "인증 관련 문서", "제품 매뉴얼"]


def ago(days: int) -> datetime:
    return NOW - timedelta(days=days, hours=RNG.randint(0, 20), minutes=RNG.randint(0, 59))


# ---------------------------------------------------------------- PDF drawings
def _font(text: str) -> str:
    return "korea" if any(ord(ch) > 127 for ch in text) else "helv"


def _box(page, rect, label, fill=(0.93, 0.95, 0.99)):
    page.draw_rect(rect, color=(0.1, 0.2, 0.4), fill=fill, width=0.8)
    page.insert_textbox(rect + (4, 4, -4, -4), label, fontsize=8, fontname="helv", align=1)


def drawing_pdf(meta: dict, rev: str, components: list[str], notes: list[str], size_text: str) -> bytes:
    doc = fitz.open()
    page = doc.new_page(width=1191, height=842)
    page.draw_rect(fitz.Rect(20, 20, 1171, 822), color=(0, 0, 0), width=1.5)
    page.draw_rect(fitz.Rect(20, 20, 1171, 48), color=(0.8, 0, 0), fill=(1, 0.92, 0.92), width=0.8)
    page.insert_text((32, 39), f"{WATERMARK}  -  시연용 가상 도면 (실제 제작에 사용 금지)", fontname="korea",
                     fontsize=11, color=(0.75, 0, 0))

    panel = fitz.Rect(70, 90, 520, 780)
    page.draw_rect(panel, color=(0, 0, 0), width=1.2)
    page.insert_text((70, 82), f"CONTROL PANEL ENCLOSURE (SIMPLIFIED) {size_text}", fontsize=9)
    cols, x0, y0, w, h = 2, 95, 115, 190, 70
    for i, comp in enumerate(components):
        r, c = divmod(i, cols)
        _box(page, fitz.Rect(x0 + c * (w + 20), y0 + r * (h + 18), x0 + c * (w + 20) + w, y0 + r * (h + 18) + h),
             comp)
    page.draw_rect(fitz.Rect(95, 700, 495, 760), color=(0.3, 0.3, 0.3), fill=(0.95, 0.95, 0.95), width=0.6)
    page.insert_textbox(fitz.Rect(99, 718, 491, 756), "TERMINAL / DUCT AREA (DEMO)", fontsize=8, align=1)

    spec = [
        ("PROJECT", meta["project"]), ("MODEL", meta["product_model"]), ("TYPE", meta["drawing_type"]),
        ("CUSTOMER", meta["customer"]), ("COUNTRY", meta["export_country"]), ("FLOORS", f"{meta['floors']}F"),
        ("RATED LOAD", f"{meta['rated_load_kg']} kg"), ("SPEED", f"{meta['speed_mps']} m/s"),
        ("INVERTER", meta["inverter_maker"]), ("CONTROL", meta["control_method"]),
    ]
    y = 100
    page.insert_text((580, y), "SPECIFICATION (DEMO DATA)", fontsize=11)
    for k, v in spec:
        y += 20
        page.insert_text((580, y), k, fontsize=9, color=(0.3, 0.3, 0.3))
        page.insert_text((690, y), str(v), fontname=_font(str(v)), fontsize=9)
    y += 34
    page.insert_text((580, y), "COMPONENT LIST", fontsize=11)
    for i, comp in enumerate(components, 1):
        y += 16
        page.insert_text((580, y), f"{i:02d}. {comp}", fontsize=9)
    y += 30
    page.insert_text((580, y), "NOTES", fontsize=11)
    for n in notes:
        y += 16
        page.insert_text((580, y), f"- {n}", fontname=_font(n), fontsize=9)

    tb = fitz.Rect(760, 640, 1171, 822)
    page.draw_rect(tb, color=(0, 0, 0), width=1.2)
    rows = [("DRAWING NO", meta["drawing_no"]), ("TITLE", meta["title"]), ("REVISION", rev),
            ("DATE", meta["date"]), ("DESIGNER", meta["designer"]), ("ISSUED BY", "S-Design AI DEMO")]
    for i, (k, v) in enumerate(rows):
        yy = 640 + i * 30
        if i:
            page.draw_line((760, yy), (1171, yy), width=0.5)
        page.insert_text((768, yy + 19), k, fontsize=8, color=(0.3, 0.3, 0.3))
        page.insert_text((860, yy + 19), str(v), fontname=_font(str(v)), fontsize=10)
    page.draw_line((850, 640), (850, 822), width=0.5)

    page.insert_text((300, 560), WATERMARK, fontsize=54, color=(0.85, 0.1, 0.1), fill_opacity=0.18,
                     morph=(fitz.Point(300, 560), fitz.Matrix(-25)))
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def text_pdf(title: str, category: str, lines: list[str]) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 50), f"{WATERMARK} - 시연용 가상 문서", fontname="korea", fontsize=10, color=(0.75, 0, 0))
    page.insert_text((50, 90), title, fontname="korea", fontsize=16)
    page.insert_text((50, 115), f"분류: {category}", fontname="korea", fontsize=10)
    y = 150
    for line in lines:
        page.insert_text((50, y), line, fontname="korea", fontsize=10)
        y += 18
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


# ---------------------------------------------------------------- DXF drawings
def drawing_dxf(meta: dict, rev: str, extra: bool) -> bytes:
    doc = ezdxf.new("R2010")
    for name, color in (("OUTLINE", 7), ("COMPONENTS", 5), ("TEXT", 3), ("TITLE", 1)):
        doc.layers.add(name, color=color)
    if extra:
        doc.layers.add("ANNOTATION", color=6)
    blocks = {"MAINBOARD": (180, 120), "INVERTER": (160, 220), "BREAKER": (60, 90), "TERMINAL": (300, 40),
              "RELAY": (40, 50)}
    if extra:
        blocks["SPD"] = (60, 60)
    for name, (w, h) in blocks.items():
        blk = doc.blocks.new(name)
        blk.add_lwpolyline([(0, 0), (w, 0), (w, h), (0, h)], close=True)
        blk.add_text(name, dxfattribs={"height": 10}).set_placement((5, h / 2))
    msp = doc.modelspace()
    msp.add_lwpolyline([(0, 0), (800, 0), (800, 1800), (0, 1800)], close=True, dxfattribs={"layer": "OUTLINE"})
    placements = [("MAINBOARD", 60, 1500), ("INVERTER", 300, 1350), ("BREAKER", 60, 1250), ("BREAKER", 140, 1250),
                  ("RELAY", 60, 1100), ("RELAY", 120, 1100), ("RELAY", 180, 1100), ("TERMINAL", 60, 200)]
    if extra:
        placements += [("SPD", 520, 1250), ("RELAY", 240, 1100)]
    for name, x, y in placements:
        msp.add_blockref(name, (x, y), dxfattribs={"layer": "COMPONENTS"})
    texts = [WATERMARK, f"DRAWING NO: {meta['drawing_no']}", f"TITLE: {meta['title']}", f"REV: {rev}",
             f"MODEL: {meta['product_model']}", "PANEL W800 x H1800 x D400 (DEMO)"]
    if extra:
        texts += ["REV B: SPD ADDED, RELAY +1 (DEMO)"]
        texts[-2] = "PANEL W800 x H1900 x D400 (DEMO)"
    for i, t in enumerate(texts):
        msp.add_text(t, dxfattribs={"height": 18, "layer": "TITLE" if i < 4 else "TEXT"}).set_placement((900, 1700 - i * 40))
    if extra:
        msp.add_text("CHECK CLEARANCE (DEMO)", dxfattribs={"height": 14, "layer": "ANNOTATION"}).set_placement((520, 1200))
    stream = io.StringIO()
    doc.write(stream)
    return stream.getvalue().encode("utf-8")


# ---------------------------------------------------------------- seed
def reset() -> None:
    Base.metadata.drop_all(bind=engine)
    root = storage_root()
    if root.exists():
        shutil.rmtree(root)


def seed(do_reset: bool = False) -> None:
    if do_reset:
        reset()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    if db.query(User).count():
        print("이미 데이터가 존재합니다. 초기화하려면 --reset 옵션을 사용하세요.")
        return

    users = {}
    for username, name, role, dept in USERS:
        u = User(username=username, full_name=name, role=role, department=dept, email=f"{username}@demo.local",
                 password_hash=hash_password(DEMO_PASSWORD), created_at=ago(400))
        db.add(u)
        users[username] = u
    db.flush()
    designers = [users["designer"], users["designer2"]]

    projects = []
    statuses = PROJECT_STATUSES + ["설계 진행", "설계 검토"]
    for i in range(10):
        customer, country = CUSTOMERS[i % len(CUSTOMERS)]
        floors = RNG.choice([8, 12, 15, 20, 24, 30, 35])
        p = Project(code=f"DEMO-PJ-{2026000 + i + 1}", name=f"[DEMO] {customer.split(' (')[0].split('(')[0]} {floors}층 제어반",
                    customer=customer, country=country, product_model=MODELS[i % len(MODELS)], status=statuses[i],
                    manager_id=designers[i % 2].id, due_date=NOW + timedelta(days=RNG.randint(-20, 90)),
                    description="시연용 가상 프로젝트입니다.", is_demo=True, created_at=ago(330 - i * 30))
        p.updated_at = p.created_at
        p._floors = floors  # transient helper
        db.add(p)
        projects.append(p)
    db.flush()

    base_components = ["MAIN CONTROL BOARD (DEMO)", "INVERTER UNIT (DEMO)", "MAIN BREAKER (DEMO)",
                       "POWER SUPPLY 24V (DEMO)", "RELAY GROUP (DEMO)", "CONTACTOR GROUP (DEMO)",
                       "COMMUNICATION UNIT (DEMO)"]
    review_cycle = ["승인 완료", "검토 대기", "작성 중", "검토 중", "승인 완료", "수정 요청", "승인 완료", "검토 대기"]
    drawings = []
    for i in range(20):
        p = projects[i % 10]
        dtype = DRAWING_TYPES[i % len(DRAWING_TYPES)]
        created = ago(350 - i * 17)
        meta = {
            "drawing_no": f"DEMO-{TYPE_CODES[dtype]}-{p.product_model[-3:]}-{i + 1:03d}",
            "title": f"{p._floors}층 {p.product_model} {dtype}", "project": p.code, "product_model": p.product_model,
            "drawing_type": dtype, "customer": p.customer, "export_country": p.country, "floors": p._floors,
            "rated_load_kg": RNG.choice([630, 800, 1000, 1150, 1350, 1600]),
            "speed_mps": RNG.choice([1.0, 1.5, 1.75, 2.0, 2.5, 3.0]), "inverter_maker": INVERTERS[i % 3],
            "control_method": CONTROLS[i % 3], "designer": designers[i % 2].full_name,
            "date": created.strftime("%Y-%m-%d"),
        }
        tags = ["DEMO", p.country, dtype, f"{p._floors}층"]
        if p.country != "대한민국":
            tags.append("수출")
        d = Drawing(drawing_no=meta["drawing_no"], title=meta["title"], project_id=p.id,
                    product_model=meta["product_model"], drawing_type=dtype, customer=p.customer,
                    export_country=p.country, designer=meta["designer"], floors=meta["floors"],
                    rated_load_kg=meta["rated_load_kg"], speed_mps=meta["speed_mps"],
                    inverter_maker=meta["inverter_maker"], control_method=meta["control_method"],
                    review_status=review_cycle[i % len(review_cycle)], tags=",".join(tags),
                    notes="시연용 가상 도면입니다. 실제 제작에 사용할 수 없습니다.",
                    access_level="restricted" if i in (6, 13) else "normal", is_demo=True,
                    created_by=designers[i % 2].id, created_at=created, updated_at=created)
        db.add(d)
        db.flush()
        comps = base_components[: 5 + i % 3]
        pdf_a = drawing_pdf(meta, "A", comps, ["REV A: 최초 작성 (DEMO)", "치수 단위: mm"], "W800 x H1800 x D400")
        create_version(db, d, designers[i % 2], f"{meta['drawing_no']}_A.pdf", "pdf", pdf_a, "최초 등록", "A", created)
        log = ActivityLog(user_id=designers[i % 2].id, action="drawing_create", entity_type="drawing", entity_id=d.id,
                          summary=f"도면 등록: {d.drawing_no} {d.title} (버전 A)", created_at=created)
        db.add(log)
        if i < 5:
            changed = created + timedelta(days=RNG.randint(5, 15))
            comps_b = comps[:1] + ["INVERTER UNIT 15kW (DEMO)"] + comps[2:] + ["SURGE PROTECTOR (DEMO)"]
            notes_b = ["REV B: 인버터 용량 변경, 서지 보호기 추가 (DEMO)", "치수 단위: mm"]
            pdf_b = drawing_pdf({**meta, "date": changed.strftime("%Y-%m-%d")}, "B", comps_b, notes_b,
                                "W800 x H1900 x D400")
            create_version(db, d, designers[i % 2], f"{meta['drawing_no']}_B.pdf", "pdf", pdf_b,
                           "인버터 용량 변경 및 서지 보호기 추가 (시연용)", "B", changed)
            db.add(ActivityLog(user_id=designers[i % 2].id, action="drawing_version", entity_type="drawing",
                               entity_id=d.id, summary=f"새 버전 등록: {d.drawing_no} 버전 B", created_at=changed))
        drawings.append(d)

    for j in range(4):
        p = projects[j * 2]
        created = ago(200 - j * 40)
        meta = {"drawing_no": f"DEMO-DXF-{p.product_model[-3:]}-{j + 1:03d}", "title": f"{p.product_model} 외형 DXF",
                "product_model": p.product_model}
        d = Drawing(drawing_no=meta["drawing_no"], title=meta["title"], project_id=p.id, product_model=p.product_model,
                    drawing_type="제어반 외형도", customer=p.customer, export_country=p.country,
                    designer=designers[j % 2].full_name, floors=p._floors, rated_load_kg=1000, speed_mps=1.75,
                    inverter_maker=INVERTERS[j % 3], control_method=CONTROLS[0], review_status="검토 대기",
                    tags=f"DEMO,DXF,{p.country}", notes="시연용 가상 DXF 도면입니다.", is_demo=True,
                    created_by=designers[j % 2].id, created_at=created, updated_at=created)
        db.add(d)
        db.flush()
        create_version(db, d, designers[j % 2], f"{meta['drawing_no']}_A.dxf", "dxf", drawing_dxf(meta, "A", False),
                       "최초 등록", "A", created)
        db.add(ActivityLog(user_id=designers[j % 2].id, action="drawing_create", entity_type="drawing", entity_id=d.id,
                           summary=f"도면 등록: {d.drawing_no} {d.title} (버전 A)", created_at=created))
        if j == 0:
            changed = created + timedelta(days=9)
            create_version(db, d, designers[0], f"{meta['drawing_no']}_B.dxf", "dxf", drawing_dxf(meta, "B", True),
                           "SPD 추가 및 외함 높이 변경 (시연용)", "B", changed)

    makers = ["DEMO 전기", "가상산전", "샘플일렉트릭", "테스트부품"]
    for k in range(100):
        cat = PART_CATEGORIES[k % len(PART_CATEGORIES)]
        db.add(Part(code=f"DEMO-PT-{k + 1:04d}", name=f"{cat} 샘플 {k // 10 + 1}", category=cat,
                    manufacturer=makers[k % 4], model_name=f"DM-{cat[:1]}{100 + k}",
                    spec="시연용 가상 사양 (DEMO)", unit_price=RNG.randrange(5, 900) * 1000,
                    supplier=f"가상공급사 {k % 5 + 1}", stock_qty=RNG.randint(0, 300), is_demo=True,
                    created_at=ago(300 - k), updated_at=ago(100 - k // 2)))

    for k, cat in enumerate(DOC_CATEGORIES):
        title = f"[DEMO] {cat} 샘플 문서 {k + 1:02d}"
        lines = ["이 문서는 시연용 가상 문서입니다.", "실제 제품 정보나 설계 기준을 포함하지 않습니다.",
                 f"키워드: 인버터, 제어반, {cat}"]
        stored, _ = save_bytes(text_pdf(title, cat, lines), "pdf", "documents")
        db.add(TechDocument(title=title, category=cat, version=f"1.{k % 3}", original_filename=f"DEMO_DOC_{k + 1:02d}.pdf",
                            stored_name=stored, extracted_text="\n".join(lines), is_demo=True, created_at=ago(120 - k * 9)))

    sample_dir = storage_root() / "samples"
    (sample_dir / "bom").mkdir(parents=True, exist_ok=True)
    (sample_dir / "orders").mkdir(parents=True, exist_ok=True)
    for k in range(10):
        wb = Workbook()
        ws = wb.active
        ws.title = "BOM (DEMO)"
        ws.append([WATERMARK])
        ws.append(["프로젝트", projects[k].code])
        ws.append(["부품 코드", "부품명", "수량", "단가"])
        for n in range(8):
            code = f"DEMO-PT-{(k * 8 + n) % 100 + 1:04d}"
            ws.append([code, f"샘플 부품 {n + 1}", RNG.randint(1, 6), RNG.randrange(5, 500) * 1000])
        wb.save(sample_dir / "bom" / f"DEMO_BOM_{projects[k].code}.xlsx")
        p = projects[k]
        (sample_dir / "orders" / f"DEMO_ORDER_{k + 1:02d}.txt").write_text(
            f"{WATERMARK}\n[시연용 가상 고객 주문서]\n고객사: {p.customer}\n설치 국가: {p.country}\n"
            f"프로젝트명: {p.name}\n제품 종류: 엘리베이터 제어반\n운행 층수: {p._floors}층\n"
            f"정격하중: {RNG.choice([800, 1000, 1350])}kg\n운행 속도: {RNG.choice([1.5, 1.75, 2.5])}m/s\n"
            f"전원 사양: 3상 380V 60Hz (가상)\n기타 요청사항: 시연용 데이터\n", encoding="utf-8")

    db.add(ActivityLog(user_id=users["admin"].id, action="seed", entity_type="system",
                       summary="시연용 샘플 데이터 생성", created_at=NOW))
    db.commit()
    print(f"샘플 데이터 생성 완료: 사용자 {len(USERS)}명, 프로젝트 10건, 도면 {len(drawings) + 4}건, 부품 100개, 기술문서 10건")
    print(f"샘플 BOM/주문서 파일: {sample_dir}")
    print("테스트 계정 (비밀번호 공통: %s)" % DEMO_PASSWORD)
    for username, name, role, _ in USERS:
        print(f"  {username:<12} {role:<12} {name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="S-Design AI 샘플 데이터 생성")
    parser.add_argument("--reset", action="store_true", help="기존 DB와 저장 파일을 삭제하고 다시 생성")
    args = parser.parse_args()
    print(f"DB: {get_settings().database_url}")
    seed(args.reset)
