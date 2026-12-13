import { CheckCircle2, CircleDashed, GitCompare, Search as SearchIcon, XCircle } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { usePageImage } from '../components/FilePreview'
import { Badge, Card, DemoBadge, Empty, ErrorBox, Field, Notice, PageHeader, ReviewBadge, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { fmtDate } from '../lib/format'
import type { Drawing, Options } from '../lib/types'
import { useAsync } from '../lib/useAsync'

interface Reason { condition: string; weight: number; earned: number; result: 'full' | 'partial' | 'none'; detail: string; source: string }
interface Result { drawing: Drawing; score: number; earned_weight: number; total_weight: number; reasons: Reason[] }
interface SearchResponse { conditions: { condition: string; source: string; weight: number }[]; ignored_terms: string[]; results: Result[]; total: number; method?: string; message?: string }

const FILTER_KEYS = ['product_model', 'floors_min', 'floors_max', 'rated_load_kg', 'speed_mps', 'export_country', 'customer', 'inverter_maker', 'drawing_type', 'title', 'drawing_no', 'tags'] as const
type Filters = Record<(typeof FILTER_KEYS)[number], string>
const emptyFilters = Object.fromEntries(FILTER_KEYS.map((k) => [k, ''])) as Filters
const EXAMPLES = ['베트남 수출용 20층 이상 엘리베이터 제어반 도면을 찾아줘', '인도네시아 부품 배치도', 'SD-CP300 1000kg 1.75m/s', '서지 보호기']

function Thumb({ d }: { d: Drawing }) {
  const v = d.current_version
  const previewable = !!v && ['pdf', 'png', 'jpg', 'jpeg'].includes(v.file_ext)
  const { url } = usePageImage(previewable ? v!.id : undefined, 1, 0.5)
  return (
    <div className="flex h-28 w-40 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-50 dark:border-navy-700 dark:bg-navy-800">
      {url ? <img src={url} alt="" className="h-full w-full object-contain bg-white" /> : <span className="text-xs uppercase text-slate-400">{previewable ? '...' : `.${v?.file_ext ?? ''}`}</span>}
    </div>
  )
}

export default function SearchPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const [filters, setFilters] = useState<Filters>(emptyFilters)
  const [res, setRes] = useState<SearchResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [compareIds, setCompareIds] = useState<Result[]>([])
  const options = useAsync(() => api.get<Options>('/api/drawings/options'), [])

  const run = async (q: string, f: Filters) => {
    setLoading(true)
    setError(null)
    try {
      const clean = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '').map(([k, v]) => [k, ['floors_min', 'floors_max', 'rated_load_kg', 'speed_mps'].includes(k) ? Number(v) : v]))
      setRes(await api.post<SearchResponse>('/api/search/drawings', { query: q, filters: clean }))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const q = params.get('q') ?? ''
    setQuery(q)
    if (q) run(q, emptyFilters)
  }, [params])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (query !== (params.get('q') ?? '')) setParams(query ? { q: query } : {})
    run(query, filters)
  }

  const set = (k: keyof Filters) => (e: { target: { value: string } }) => setFilters({ ...filters, [k]: e.target.value })
  const o = options.data
  const toggleCompare = (r: Result) => setCompareIds((ids) => (ids.some((x) => x.drawing.id === r.drawing.id) ? ids.filter((x) => x.drawing.id !== r.drawing.id) : [...ids.slice(-1), r]))

  return (
    <div className="space-y-4">
      <PageHeader title="AI 도면 검색" subtitle="요구사항 문장 또는 상세 조건으로 기존 설계도면 중 유사한 자료를 찾습니다."
        badge={<Badge tone="amber">메타데이터·텍스트 기반</Badge>} />
      <Card>
        <form onSubmit={submit} className="space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input className="input py-2.5 pl-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="예: 베트남 수출용 20층 이상 엘리베이터 제어반 도면을 찾아줘" />
            </div>
            <button className="btn-primary px-5">검색</button>
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            <span className="py-1 text-slate-400">예시:</span>
            {EXAMPLES.map((ex) => <button type="button" key={ex} className="btn-secondary px-2 py-1 text-xs" onClick={() => { setQuery(ex); setParams({ q: ex }) }}>{ex}</button>)}
          </div>
          <details className="rounded border border-slate-200 p-3 dark:border-navy-700">
            <summary className="cursor-pointer text-sm font-medium">상세 조건</summary>
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
              <Field label="제품 모델"><select className="input" value={filters.product_model} onChange={set('product_model')}><option value=""></option>{o?.product_models.map((x) => <option key={x}>{x}</option>)}</select></Field>
              <Field label="층수 이상"><input type="number" className="input" value={filters.floors_min} onChange={set('floors_min')} /></Field>
              <Field label="층수 이하"><input type="number" className="input" value={filters.floors_max} onChange={set('floors_max')} /></Field>
              <Field label="정격하중 (kg)"><input type="number" className="input" value={filters.rated_load_kg} onChange={set('rated_load_kg')} /></Field>
              <Field label="운행 속도 (m/s)"><input type="number" step={0.05} className="input" value={filters.speed_mps} onChange={set('speed_mps')} /></Field>
              <Field label="설치 국가"><select className="input" value={filters.export_country} onChange={set('export_country')}><option value=""></option>{o?.countries.map((x) => <option key={x}>{x}</option>)}</select></Field>
              <Field label="고객사"><select className="input" value={filters.customer} onChange={set('customer')}><option value=""></option>{o?.customers.map((x) => <option key={x}>{x}</option>)}</select></Field>
              <Field label="인버터 제조사"><select className="input" value={filters.inverter_maker} onChange={set('inverter_maker')}><option value=""></option>{o?.inverter_makers.map((x) => <option key={x}>{x}</option>)}</select></Field>
              <Field label="도면 유형"><select className="input" value={filters.drawing_type} onChange={set('drawing_type')}><option value=""></option>{o?.drawing_types.map((x) => <option key={x}>{x}</option>)}</select></Field>
              <Field label="도면명"><input className="input" value={filters.title} onChange={set('title')} /></Field>
              <Field label="도면 번호"><input className="input" value={filters.drawing_no} onChange={set('drawing_no')} /></Field>
              <Field label="검색 태그"><input className="input" value={filters.tags} onChange={set('tags')} /></Field>
            </div>
            <div className="mt-3 flex justify-end"><button type="button" className="btn-ghost text-xs" onClick={() => setFilters(emptyFilters)}>조건 초기화</button></div>
          </details>
        </form>
      </Card>

      {compareIds.length > 0 && (
        <div className="card flex items-center gap-3 p-3 text-sm">
          <GitCompare className="h-4 w-4 text-electric-600" />
          <span className="flex-1">비교 대상: {compareIds.map((r) => r.drawing.drawing_no).join(' ↔ ')}</span>
          <button className="btn-ghost text-xs" onClick={() => setCompareIds([])}>비우기</button>
          <button className="btn-primary" disabled={compareIds.length < 2} onClick={() => navigate(`/compare?left=${compareIds[0].drawing.current_version!.id}&right=${compareIds[1].drawing.current_version!.id}`)}>비교하기</button>
        </div>
      )}

      {error && <ErrorBox message={error} />}
      {loading && <Spinner label="검색 중..." />}
      {res && !loading && (
        <>
          <Notice>
            <div className="font-medium">인식된 검색 조건</div>
            <div className="mt-1 flex flex-wrap gap-1">{res.conditions.map((c, i) => <Badge key={i} tone="blue">{c.condition} (가중치 {c.weight})</Badge>)}</div>
            {res.ignored_terms.length > 0 && <div className="mt-1 text-slate-500">일반 용어로 제외: {res.ignored_terms.join(', ')}</div>}
            {res.method && <div className="mt-1 text-slate-500">{res.method}. AI 의미 검색은 연결되어 있지 않습니다.</div>}
          </Notice>
          {res.message && <ErrorBox message={res.message} />}
          {res.results.length === 0 && !res.message && <Card><Empty message="일치하는 등록 도면이 없습니다." /></Card>}
          <div className="space-y-3">
            {res.results.map((r) => (
              <div key={r.drawing.id} className="card flex flex-col gap-4 p-4 md:flex-row">
                <Thumb d={r.drawing} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/drawings/${r.drawing.id}`} className="font-semibold hover:text-electric-600">{r.drawing.title}</Link>
                    <ReviewBadge status={r.drawing.review_status} />{r.drawing.is_demo && <DemoBadge />}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    <span className="font-mono">{r.drawing.drawing_no}</span> · 버전 {r.drawing.current_version?.version_label} · 최종 수정 {fmtDate(r.drawing.updated_at)}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1 text-xs">
                    {[r.drawing.product_model, r.drawing.export_country, r.drawing.customer, r.drawing.floors && `${r.drawing.floors}층`, r.drawing.rated_load_kg && `${r.drawing.rated_load_kg}kg`, r.drawing.speed_mps && `${r.drawing.speed_mps}m/s`, r.drawing.inverter_maker]
                      .filter(Boolean).map((x) => <Badge key={String(x)}>{x}</Badge>)}
                  </div>
                  <ul className="mt-2 space-y-0.5 text-xs">
                    {r.reasons.map((reason, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        {reason.result === 'full' ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" /> : reason.result === 'partial' ? <CircleDashed className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" /> : <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300" />}
                        <span><span className="font-medium">{reason.condition}</span> — {reason.detail} <span className="text-slate-400">({reason.earned}/{reason.weight})</span></span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex shrink-0 flex-row items-center gap-2 md:w-36 md:flex-col md:items-stretch">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-electric-600">{r.score}%</div>
                    <div className="text-[11px] text-slate-500">일치도 ({r.earned_weight}/{r.total_weight})</div>
                  </div>
                  <Link to={`/drawings/${r.drawing.id}`} className="btn-secondary text-xs">도면 열람</Link>
                  <button className="btn-secondary text-xs" onClick={() => toggleCompare(r)} disabled={!r.drawing.current_version}>
                    {compareIds.some((x) => x.drawing.id === r.drawing.id) ? '비교 대상 해제' : '비교 대상 추가'}
                  </button>
                  <button className="btn-secondary text-xs" disabled title="부품 목록 연동은 Phase 2(BOM 관리)에서 제공됩니다.">관련 부품 (Phase 2)</button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
