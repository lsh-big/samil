import { Lock, Plus, Star, Upload } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import DrawingForm, { emptyForm, toPayload, type DrawingFormValue } from '../components/DrawingForm'
import { Badge, Card, DemoBadge, Empty, ErrorBox, Field, Modal, PageHeader, Pagination, ReviewBadge, Spinner } from '../components/ui'
import { api, qs } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fmtDate } from '../lib/format'
import type { Drawing, Options, Paged } from '../lib/types'
import { useAsync } from '../lib/useAsync'

const ACCEPT = '.pdf,.dxf,.dwg,.png,.jpg,.jpeg'

function UploadModal({ options, onClose, onDone }: { options: Options | null; onClose: () => void; onDone: (id: number) => void }) {
  const { can } = useAuth()
  const [form, setForm] = useState<DrawingFormValue>(emptyForm)
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!file) return setError('파일을 선택하세요.')
    const fd = new FormData()
    fd.append('metadata', JSON.stringify(toPayload(form)))
    fd.append('file', file)
    setBusy(true)
    setError(null)
    try {
      const d = await api.post<Drawing>('/api/drawings', fd)
      onDone(d.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title="설계도면 등록" onClose={onClose} wide
      footer={<><button className="btn-secondary" onClick={onClose}>취소</button><button className="btn-primary" form="upload-form" disabled={busy}>{busy ? '등록 중...' : '등록'}</button></>}>
      <form id="upload-form" onSubmit={submit} className="space-y-4">
        {error && <ErrorBox message={error} />}
        <Field label="도면 파일 * (PDF, DXF, DWG, PNG, JPG)">
          <input type="file" accept={ACCEPT} className="input" onChange={(e) => {
            const f = e.target.files?.[0] ?? null
            setFile(f)
            if (f && !form.drawing_no) setForm({ ...form, drawing_no: f.name.replace(/\.[^.]+$/, ''), title: form.title || f.name.replace(/\.[^.]+$/, '') })
          }} />
        </Field>
        <DrawingForm value={form} onChange={setForm} options={options} canRestrict={can('drawing:restricted')} />
      </form>
    </Modal>
  )
}

function BulkModal({ options, onClose, onDone }: { options: Options | null; onClose: () => void; onDone: () => void }) {
  const [files, setFiles] = useState<File[]>([])
  const [projectId, setProjectId] = useState('')
  const [type, setType] = useState('')
  const [result, setResult] = useState<{ created: { drawing_no: string }[]; errors: { filename: string; error: string }[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    const fd = new FormData()
    files.forEach((f) => fd.append('files', f))
    if (projectId) fd.append('project_id', projectId)
    fd.append('drawing_type', type)
    setBusy(true)
    setError(null)
    try {
      setResult(await api.post('/api/drawings/bulk', fd))
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title="다중 파일 업로드" onClose={onClose}
      footer={result ? <button className="btn-primary" onClick={onClose}>닫기</button>
        : <><button className="btn-secondary" onClick={onClose}>취소</button><button className="btn-primary" disabled={!files.length || busy} onClick={submit}>{busy ? '업로드 중...' : `${files.length}개 업로드`}</button></>}>
      {result ? (
        <div className="space-y-2 text-sm">
          <div>등록 완료 {result.created.length}건, 실패 {result.errors.length}건</div>
          {result.created.map((c) => <div key={c.drawing_no} className="text-emerald-600">✓ {c.drawing_no}</div>)}
          {result.errors.map((e) => <div key={e.filename} className="text-red-600">✕ {e.filename}: {String(e.error)}</div>)}
          <p className="text-xs text-slate-500">파일명이 도면 번호·도면명으로 등록됩니다. 상세 화면에서 도면 정보를 보완하세요.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {error && <ErrorBox message={error} />}
          <Field label="파일 선택 (최대 20개)"><input type="file" multiple accept={ACCEPT} className="input" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} /></Field>
          <Field label="프로젝트 (선택)">
            <select className="input" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">(미지정)</option>
              {options?.projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
            </select>
          </Field>
          <Field label="도면 유형 (선택)">
            <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">(선택)</option>
              {options?.drawing_types.map((t) => <option key={t}>{t}</option>)}
            </select>
          </Field>
        </div>
      )}
    </Modal>
  )
}

export default function Drawings() {
  const { can } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [modal, setModal] = useState<'single' | 'bulk' | null>(null)
  const filters = {
    q: params.get('q') ?? '', drawing_type: params.get('drawing_type') ?? '', review_status: params.get('review_status') ?? '',
    export_country: params.get('export_country') ?? '', customer: params.get('customer') ?? '', project_id: params.get('project_id') ?? '',
    favorites_only: params.get('favorites_only') === 'true', sort: params.get('sort') ?? 'updated_desc', page: Number(params.get('page') ?? 1),
  }
  const [q, setQ] = useState(filters.q)
  const options = useAsync(() => api.get<Options>('/api/drawings/options'), [])
  const list = useAsync(() => api.get<Paged<Drawing>>(`/api/drawings${qs({ ...filters, size: 20 })}`), [params.toString()])

  const update = (patch: Record<string, string | number | boolean>) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v === '' || v === false ? next.delete(k) : next.set(k, String(v))))
    if (!('page' in patch)) next.delete('page')
    setParams(next)
  }

  const toggleFav = async (d: Drawing) => {
    const res = await api.post<{ favorite: boolean }>(`/api/drawings/${d.id}/favorite`)
    list.setData((prev) => prev && { ...prev, items: prev.items.map((x) => (x.id === d.id ? { ...x, favorite: res.favorite } : x)) })
  }

  const o = options.data
  return (
    <div>
      <PageHeader title="설계도면 관리" subtitle="도면 등록, 버전 관리, 검토 상태와 변경 이력을 관리합니다."
        actions={can('drawing:write') && <>
          <button className="btn-secondary" onClick={() => setModal('bulk')}><Upload className="h-4 w-4" />다중 업로드</button>
          <button className="btn-primary" onClick={() => setModal('single')}><Plus className="h-4 w-4" />도면 등록</button>
        </>} />
      <Card bodyClass="p-0">
        <div className="flex flex-wrap items-end gap-2 border-b border-slate-200 p-3 dark:border-navy-700">
          <form className="min-w-[220px] flex-1" onSubmit={(e) => { e.preventDefault(); update({ q }) }}>
            <input className="input" placeholder="도면 번호, 도면명, 태그, 고객사, 모델 검색" value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
          <select className="input w-auto" value={filters.drawing_type} onChange={(e) => update({ drawing_type: e.target.value })} aria-label="도면 유형">
            <option value="">전체 유형</option>{o?.drawing_types.map((t) => <option key={t}>{t}</option>)}
          </select>
          <select className="input w-auto" value={filters.review_status} onChange={(e) => update({ review_status: e.target.value })} aria-label="검토 상태">
            <option value="">전체 검토 상태</option>{o?.review_statuses.map((t) => <option key={t}>{t}</option>)}
          </select>
          <select className="input w-auto" value={filters.export_country} onChange={(e) => update({ export_country: e.target.value })} aria-label="국가">
            <option value="">전체 국가</option>{o?.countries.map((t) => <option key={t}>{t}</option>)}
          </select>
          <select className="input w-auto" value={filters.project_id} onChange={(e) => update({ project_id: e.target.value })} aria-label="프로젝트">
            <option value="">전체 프로젝트</option>{o?.projects.map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
          </select>
          <select className="input w-auto" value={filters.sort} onChange={(e) => update({ sort: e.target.value })} aria-label="정렬">
            <option value="updated_desc">최근 수정순</option><option value="created_desc">최근 등록순</option>
            <option value="drawing_no">도면 번호순</option><option value="title">도면명순</option>
          </select>
          <label className="flex items-center gap-1.5 px-2 py-2 text-sm">
            <input type="checkbox" checked={filters.favorites_only} onChange={(e) => update({ favorites_only: e.target.checked })} /> 즐겨찾기만
          </label>
        </div>
        {list.error ? <div className="p-4"><ErrorBox message={list.error} onRetry={list.reload} /></div>
          : list.loading && !list.data ? <Spinner />
          : !list.data?.items.length ? <Empty message="조건에 맞는 도면이 없습니다." />
          : (
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead><tr>
                  <th className="w-8"></th><th>도면 번호</th><th>도면명</th><th>유형</th><th>고객사 / 국가</th><th>층수</th>
                  <th>버전</th><th>검토 상태</th><th>최종 수정</th>
                </tr></thead>
                <tbody>
                  {list.data.items.map((d) => (
                    <tr key={d.id} className="cursor-pointer" onClick={() => navigate(`/drawings/${d.id}`)}>
                      <td onClick={(e) => { e.stopPropagation(); toggleFav(d) }}>
                        <Star className={`h-4 w-4 ${d.favorite ? 'fill-amber-400 text-amber-400' : 'text-slate-300 hover:text-amber-400'}`} aria-label="즐겨찾기" />
                      </td>
                      <td className="whitespace-nowrap font-mono text-xs">{d.drawing_no}</td>
                      <td><div className="flex items-center gap-1.5"><Link to={`/drawings/${d.id}`} className="font-medium hover:text-electric-600" onClick={(e) => e.stopPropagation()}>{d.title}</Link>
                        {d.is_demo && <DemoBadge />}{d.access_level === 'restricted' && <Badge tone="purple"><Lock className="h-3 w-3" />제한</Badge>}</div></td>
                      <td className="whitespace-nowrap text-xs">{d.drawing_type || '-'}</td>
                      <td className="text-xs">{d.customer || '-'}<div className="text-slate-400">{d.export_country}</div></td>
                      <td className="text-xs">{d.floors ? `${d.floors}층` : '-'}</td>
                      <td className="text-xs">{d.current_version?.version_label} <span className="uppercase text-slate-400">.{d.current_version?.file_ext}</span>{d.version_count > 1 && <span className="text-slate-400"> ({d.version_count})</span>}</td>
                      <td><ReviewBadge status={d.review_status} /></td>
                      <td className="whitespace-nowrap text-xs text-slate-500">{fmtDate(d.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        {list.data && list.data.total > 0 && <Pagination page={filters.page} size={20} total={list.data.total} onChange={(p) => update({ page: p })} />}
      </Card>
      {modal === 'single' && <UploadModal options={o} onClose={() => setModal(null)} onDone={(id) => navigate(`/drawings/${id}`)} />}
      {modal === 'bulk' && <BulkModal options={o} onClose={() => { setModal(null); list.reload() }} onDone={() => { list.reload(); options.reload() }} />}
    </div>
  )
}
