# S-Design AI

> 설계자의 경험을 데이터로, 반복되는 설계를 AI로.
> Intelligent Engineering, Smarter Manufacturing.

엘리베이터 제어반 등 제어반 제조기업의 설계 업무를 위한 B2B 설계 지원 플랫폼입니다.
최초 적용 대상은 삼일엘텍이며, 테넌트 설정(`backend/tenants/*.json`)으로 다른 제조기업에도 적용할 수 있게 구성했습니다.

**이 저장소의 모든 샘플 데이터는 가상의 시연용 데이터입니다.** 실제 삼일엘텍 설계자료·기술정보는 포함하지 않으며, 생성되는 모든 샘플 도면에는 `DEMO / NOT FOR PRODUCTION` 표시가 들어갑니다. 실제 승강기 안전회로 자동설계 기능은 구현하지 않습니다.

## 구성

| 영역 | 기술 |
| --- | --- |
| Frontend (`frontend/`) | React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, Recharts, React Router |
| Backend (`backend/`) | Python 3.11+, FastAPI, SQLAlchemy 2, Pydantic 2, JWT(PyJWT), bcrypt |
| 파일 처리 | PyMuPDF(PDF 텍스트 추출·페이지 렌더링), ezdxf(DXF 레이어·블록·텍스트), pandas/openpyxl(샘플 BOM) |
| DB | SQLite (SQLAlchemy 기반이라 PostgreSQL로 전환 가능) |

```
backend/
  app/
    main.py          FastAPI 앱, 라우터 등록, 오류 처리
    config.py        환경변수 설정 (.env)
    models.py        SQLAlchemy 모델
    permissions.py   역할·권한 정의
    security.py      비밀번호 해시, JWT, 권한 검사
    routers/         auth, users, dashboard, drawings, search, compare, catalog, system
    services/        storage(업로드 검증), analysis(PDF/DXF), search(점수 계산), compare, activity
    seed.py          시연용 데이터 생성
  tenants/           테넌트(고객사) 설정
  tests/             API 테스트 (pytest)
frontend/
  src/
    lib/             API 클라이언트, 인증, 테마, 타입
    components/      레이아웃, UI, 미리보기, 도면 입력 폼
    pages/           화면
```

## 실행 방법

필요 환경: Python 3.11 이상, Node.js 20 이상.

### Windows PowerShell

```powershell
# 1) 백엔드
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env          # 선택: 설정 변경 시
python -m app.seed --reset           # DB 초기화 + 시연용 데이터·테스트 계정 생성
uvicorn app.main:app --reload --port 8000

# 2) 프론트엔드 (새 PowerShell 창)
cd frontend
npm install
npm run dev
```

PowerShell에서 `Activate.ps1` 실행이 막히면 `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`를 한 번 실행하세요.

### macOS / Linux

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python -m app.seed --reset
uvicorn app.main:app --reload --port 8000

# 새 터미널
cd frontend && npm install && npm run dev
```

브라우저에서 http://localhost:5173 을 엽니다. API 문서는 http://localhost:8000/docs 에서 볼 수 있습니다.

### DB 초기화

- `python -m app.seed --reset` : DB와 저장 파일을 지우고 시연용 데이터를 다시 만듭니다.
- `python -m app.seed` : 데이터가 이미 있으면 아무것도 하지 않습니다.
- DB 파일: `backend/data/sdesign.db`, 업로드·샘플 파일: `backend/storage/` (둘 다 git에 포함하지 않음)

### 테스트 계정

`python -m app.seed`로 생성됩니다. 비밀번호는 모두 `Demo1234!` 입니다 (로컬 시연 전용, 운영 환경에서는 반드시 변경).

| 아이디 | 역할 | 주요 권한 |
| --- | --- | --- |
| admin | 최고 관리자 | 전체 권한, 사용자 관리, 외부 AI 허용 설정 |
| labadmin | 연구소 관리자 | 도면 등록·수정·삭제, 검토·승인, 활동 기록 |
| designer, designer2 | 설계 담당자 | 도면 등록·수정·버전 등록, 검토 요청, 제한 도면 열람 |
| production | 생산 담당자 | 열람, 다운로드 |
| viewer | 일반 열람자 | 열람 (다운로드 불가, 제한 도면 비노출) |

### 테스트·빌드

```bash
cd backend && python -m pytest        # API 테스트
cd frontend && npm run build && npm run lint
```

## 기능 현황

### Phase 1 (구현)

- **로그인·권한**: JWT 로그인/로그아웃, bcrypt 해시, 5개 역할, 모든 API에서 권한 검사, 제한 도면 접근 통제, 비활성 계정 차단
- **레이아웃**: 고정 사이드바, 상단 통합 검색(AI 도면 검색으로 연결), 다크 모드, 태블릿·모바일 메뉴
- **대시보드**: DB 집계 기반 통계 6종, 월별 도면 등록 차트, 도면 유형 분포, 프로젝트 상태, 최근 변경·열람·기술자료·검토 필요 프로젝트·사용자 활동
- **설계도면 관리**: PDF/DXF/DWG/PNG/JPG 업로드(단일·다중), 확장자·파일 시그니처·용량 검증, 메타데이터 19개 항목, 검색·필터·정렬·페이지, 즐겨찾기, 수정, 삭제(원본 보존, 목록에서만 숨김), 새 버전 등록(이전 버전 보존), 변경 이력, 검토 상태(작성 중 → 검토 대기 → 검토 중 → 수정 요청/승인 완료)
- **미리보기**: PDF는 서버에서 페이지 이미지로 렌더링(페이지 이동·확대/축소), PNG/JPG 미리보기, DXF는 레이어·블록·객체 수·텍스트 표시, DWG는 원본 저장·다운로드만 지원(화면에 명시)
- **AI 도면 검색**: 자연어 문장에서 조건 추출(층수 범위, 정격하중, 속도, 국가, 고객사, 모델, 인버터, 도면 유형 등) + 상세 조건. 일치도 = 일치한 조건 가중치 합 ÷ 전체 조건 가중치 합 × 100이며, 결과마다 조건별 일치/부분/불일치 근거를 표시합니다. PDF 추출 텍스트도 검색합니다.
- **도면 비교**: 두 도면 또는 두 버전 선택, 동시 미리보기(페이지·배율 동기화), 등록정보 비교, PDF 추출 텍스트 추가/삭제/수정, DXF 레이어·블록·텍스트·객체 수 비교, 비교 결과 TXT 다운로드
- **활동 기록**: 로그인(실패 포함), 열람, 다운로드, 등록, 수정, 삭제, 검토·승인, 검색, 사용자 변경 기록
- **사용자 관리**: 사용자 등록·수정, 역할 지정, 비밀번호 변경, 계정 비활성화
- **시연용 데이터**: 사용자 6명, 프로젝트 10건, 도면 24건(PDF 20 + DXF 4, 버전 비교용 PDF 5쌍), 부품 100개, 기술문서 10건, BOM Excel 10개, 주문서 TXT 10개

### Phase 2 이후 (미구현 또는 조회 전용)

| 메뉴 | 현재 상태 |
| --- | --- |
| 설계 프로젝트 | 조회 전용 (등록·수정은 Phase 2) |
| 부품 데이터베이스 | 조회·검색 전용 (등록, Excel 업로드는 Phase 2) |
| 기술문서 관리 | 목록 조회 전용 (업로드·미리보기는 Phase 2) |
| AI 설계 어시스턴트 | 미구현, 화면에 "개발 예정" 표시 |
| 고객 주문서 분석 | 미구현 (시연용 주문서 TXT 파일만 `backend/storage/samples/orders`에 생성) |
| BOM 관리 | 미구현 (시연용 BOM Excel만 `backend/storage/samples/bom`에 생성) |
| CAD 자동설계, 3D 설계, 원가 분석, 생산·품질 연동 | 사이드바에 "개발 예정"으로만 표시 |

### 알려진 제한

- AI 도면 검색은 메타데이터·추출 텍스트 기반 규칙 검색입니다. 의미(벡터) 검색과 OpenAI 연동은 아직 없습니다 (`services/search.py`에 확장 지점).
- 텍스트 비교는 추출 가능한 문자열만 비교하며, 회로 연결 관계나 도형 변경은 판단하지 않습니다.
- DWG는 분석·미리보기를 지원하지 않습니다. 스캔 이미지 PDF는 OCR이 없어 텍스트가 추출되지 않습니다.
- 생성된 샘플 PDF에서 한글과 영문이 섞인 값은 글꼴 특성상 글자 간격이 넓게 보일 수 있습니다.
- DB 마이그레이션 도구(Alembic)는 아직 없으며, 앱 시작 시 테이블을 생성합니다.

## 보안 메모

- `SECRET_KEY`를 지정하지 않으면 최초 실행 시 임의 키를 만들어 `backend/data/.secret_key`에 저장합니다. 운영 환경에서는 `SECRET_KEY`를 직접 지정하고 테스트 계정 비밀번호를 변경하세요.
- OpenAI API 키는 서버 `.env`에만 두며 프론트엔드로 전달하지 않습니다. 외부 AI 전송은 기본 비활성(`EXTERNAL_AI_ENABLED=false`)이고, 도면별 외부 AI 허용 여부는 최고 관리자만 바꿀 수 있습니다.
- 업로드 파일은 확장자 허용 목록, 파일 시그니처, 용량으로 검증하고 서버가 만든 임의 파일명으로 저장합니다(경로 조작 방지).
- AI 및 자동 분석 결과는 전문 설계자의 검토를 전제로 합니다.

## 주요 API

| Method | Path | 설명 |
| --- | --- | --- |
| POST | /api/auth/login | 로그인 |
| GET | /api/auth/me | 현재 사용자 |
| GET | /api/dashboard | 대시보드 집계 |
| GET/POST | /api/drawings | 도면 목록 / 등록 |
| POST | /api/drawings/bulk | 다중 업로드 |
| GET/PUT/DELETE | /api/drawings/{id} | 상세 / 수정 / 삭제 |
| POST | /api/drawings/{id}/versions | 새 버전 등록 |
| PATCH | /api/drawings/{id}/review | 검토 상태 변경 |
| POST | /api/drawings/{id}/favorite | 즐겨찾기 토글 |
| GET | /api/drawings/versions/{vid}/pages/{n} | PDF 페이지 이미지 |
| GET | /api/drawings/versions/{vid}/download | 원본 다운로드 |
| POST | /api/search/drawings | 조건 검색 + 점수 근거 |
| GET | /api/compare?left=&right= | 버전 비교 |
| GET | /api/compare/report | 비교 결과 TXT |
| GET | /api/projects, /api/parts, /api/documents | 조회 전용 목록 |
| GET/POST/PUT | /api/users | 사용자 관리 |
| GET | /api/activity | 활동 기록 |

전체 명세는 백엔드 실행 후 `/docs`(Swagger UI)를 참고하세요.
