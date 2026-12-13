import { ArrowLeft, Download, GitCompare, History, Lock, Pencil, Star, Trash2, Upload } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import DrawingForm, { toPayload, type DrawingFormValue } from '../components/DrawingForm'
import FilePreview from '../components/FilePreview'
import { Badge, Card, DemoBadge, Empty, ErrorBox, Field, Modal, Notice, PageHeader, ReviewBadge, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { ACTION_LABELS, fmtDate, fmtNum, fmtSize } from '../lib/format'
import type { Activity, Drawing, DxfAnalysis, Options, Version } from '../lib/types'
import { useAsync } from '../lib/useAsync'

const REVIEW_FLOW = ['작성 중', '검토 대기', '검토 중', '수정 요청', '승인 완료']
const REVIEWER_ONLY = new Set(['검토 중', '수정 요청', '승인 완료'])

function toForm(d: Drawing): DrawingFormValue {
  const s = (v: unknown) => (v === null || v === undefined ? '' : String(v))
  return {
    drawing_no: d.drawing_no, title: d.title, project_id: s(d.project_id), product_model: d.product_model, drawing_type: d.drawing_type,
    customer: d.customer, export_country: d.export_country, designer: d.designer, floors: s(d.floors), rated_load_kg: s(d.rated_load_kg),
    speed_mps: s(d.speed_mps), inverter_maker: d.inverter_maker, control_method: d.control_method, notes: d.notes,
    tags: d.tags.join(', '), access_level: d.access_level,
  }
}

function Spec({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-b border-slate-100 py-1.5 text-sm last:border-0 dark:border-navy-800">
      <span className="shrink-0 text-slate-500">{label}</span><span className="text-right font-medium">{value || '-'}</span>
    </div>
  )
}

function DxfInfo({ a }: { a: DxfAnalysis }) {
  return (
    <div className="space-y-3 text-sm">
      <div className="text-xs text-slate-500">DXF 버전 {a.dxf_version}</div>
      <div><div className="label">레이어 ({a.layers.length})</div><div className="flex flex-wrap gap-1">{a.layers.map((l) => <Badge key={l}>{l}</Badge>)}</div></div>
      <div><div className="label">블록 배치</div><div className="flex flex-wrap gap-1">{Object.entries(a.block_inserts).map(([k, v]) => <Badge key={k} tone="blue">{k} × {v}</Badge>)}</div></div>
      <div><div className="label">객체 수</div><div className="flex flex-wrap gap-1">{Object.entries(a.entity_counts).map(([k, v]) => <Badge key={k}>{k} {v}</Badge>)}</div></div>
      <div><div className="label">텍스트 ({a.texts.length})</div>
        <ul className="max-h-48 overflow-y-auto rounded border border-slate-200 p-2 font-mono text-xs dark:border-navy-700">
          {a.texts.map((t, i) => <li key={i}><span className="text-slate-400">[{t.layer}]</span> {t.text}</li>)}
        </ul>
      </div>
    </div>
  )
}

export default function DrawingDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { can } = useAuth()
  const detail = useAsync(() => api.get<Drawing>(`/api/drawings/${id}`), [id])
  const history = useAsync(() => api.get<Activity[]>(`/api/drawings/${id}/history`), [id])
  const options = useAsync(() => api.get<Options>('/api/drawings/options'), [])
  const [selected, setSelected] = useState<Version | null>(null)
  const [modal, setModal] = useState<'edit' | 'version' | 'review' | 'delete' | null>(null)
  const [tab, setTab] = useState<'preview' | 'text' | 'history'>('preview')
  const [error, setError] = useState<string | null>(null)
  const d = detail.data

  useEffect(() => {
    if (d) setSelected((s) => d.versions?.find((v) => v.id === s?.id) ?? d.current_version)
  }, [d])

  if (detail.loading && !d) return <Spinner />
  if (detail.error) return <ErrorBox message={detail.error} onRetry={detail.reload} />
  if (!d) return null

  const refresh = () => { detail.reload(); history.reload() }
  const run = async (fn: () => Promise<unknown>) => {
    setError(null)
    try { await fn(); refresh(); setModal(null) } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }

  return (
    <div className="space-y-4">
      <Link to="/drawings" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-electric-600"><ArrowLeft className="h-4 w-4" />도면 목록</Link>
      <PageHeader title={d.title} subtitle={`${d.drawing_no} · ${d.project_name ?? '프로젝트 미지정'}`}
        badge={<div className="flex gap-1"><ReviewBadge status={d.review_status} />{d.is_demo && <DemoBadge />}{d.access_level === 'restricted' && <Badge tone="purple"><Lock className="h-3 w-3" />제한</Badge>}</div>}
        actions={<>
          <button className="btn-secondary" onClick={() => run(() => api.post(`/api/drawings/${d.id}/favorite`))}>
            <Star className={`h-4 w-4 ${d.favorite ? 'fill-amber-400 text-amber-400' : ''}`} />{d.favorite ? '즐겨찾기 해제' : '즐겨찾기'}
          </button>
          {can('drawing:download') && selected && (
            <button className="btn-secondary" onClick={() => api.download(`/api/drawings/versions/${selected.id}/download`, selected.original_filename).catch((e) => setError(e.message))}>
              <Download className="h-4 w-4" />다운로드
            </button>
          )}
          {d.version_count > 1 && <button className="btn-secondary" onClick={() => {
            const [latest, prev] = d.versions!
            navigate(`/compare?left=${prev.id}&right=${latest.id}`)
          }}><GitCompare className="h-4 w-4" />이전 버전과 비교</button>}
          <button className="btn-secondary" onClick={() => setModal('review')}><History className="h-4 w-4" />검토 상태</button>
          {can('drawing:write') && <>
            <button className="btn-secondary" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" />정보 수정</button>
            <button className="btn-primary" onClick={() => setModal('version')}><Upload className="h-4 w-4" />새 버전 등록</button>
          </>}
          {can('drawing:delete') && <button className="btn-ghost text-red-600" onClick={() => setModal('delete')}><Trash2 className="h-4 w-4" />삭제</button>}
        </>} />
      {error && <ErrorBox message={error} />}
      {d.is_demo && <Notice tone="amber">이 도면은 시연용 가상 데이터(DEMO / NOT FOR PRODUCTION)입니다. 실제 제작에 사용할 수 없습니다.</Notice>}

      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <Card bodyClass="p-0">
          <div className="flex items-center gap-1 border-b border-slate-200 px-3 pt-2 dark:border-navy-700">
            {([['preview', '미리보기'], ['text', d.current_version?.file_ext === 'dxf' ? 'DXF 분석' : '추출 텍스트'], ['history', '변경 이력']] as const).map(([k, label]) => (
              <button key={k} onClick={() => setTab(k)} className={`border-b-2 px-3 py-2 text-sm ${tab === k ? 'border-electric-600 font-medium text-electric-600' : 'border-transparent text-slate-500'}`}>{label}</button>
            ))}
            {selected && <span className="ml-auto pb-1 text-xs text-slate-500">버전 {selected.version_label} · {selected.original_filename}</span>}
          </div>
          <div className="p-3">
            {tab === 'preview' && <FilePreview version={selected} />}
            {tab === 'text' && (
              selected?.file_ext === 'dxf' && d.analysis && 'layers' in d.analysis && selected.id === d.current_version?.id ? <DxfInfo a={d.analysis as DxfAnalysis} />
                : d.extracted_text && selected?.id === d.current_version?.id ? <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3 text-xs dark:bg-navy-950">{d.extracted_text}</pre>
                : <Empty message={selected?.id !== d.current_version?.id ? '추출 정보는 현재 버전 기준으로 표시됩니다.' : (d.analysis as { message?: string } | null)?.message ?? '추출된 텍스트가 없습니다.'} />
            )}
            {tab === 'history' && (history.data?.length ? (
              <ul className="divide-y divide-slate-100 dark:divide-navy-800">
                {history.data.map((a) => (
                  <li key={a.id} className="py-2.5 text-sm">
                    <div className="flex items-center gap-2"><Badge tone="blue">{ACTION_LABELS[a.action] ?? a.action}</Badge><span className="flex-1">{a.summary}</span></div>
                    <div className="mt-0.5 text-xs text-slate-400">{a.user} · {fmtDate(a.created_at, true)}</div>
                    {a.action === 'drawing_update' && Object.keys(a.details).length > 0 && (
                      <ul className="mt-1 text-xs text-slate-500">{Object.entries(a.details).map(([k, v]) => <li key={k}>{k}: {String((v as unknown[])[0] ?? '-')} → {String((v as unknown[])[1] ?? '-')}</li>)}</ul>
                    )}
                    {typeof a.details.comment === 'string' && a.details.comment && <div className="mt-1 text-xs text-slate-500">의견: {a.details.comment}</div>}
                  </li>
                ))}
              </ul>
            ) : <Empty message="변경 이력이 없습니다." />)}
          </div>
        </Card>

        <div className="space-y-4">
          <Card title="도면 정보">
            <Spec label="도면 번호" value={<span className="font-mono text-xs">{d.drawing_no}</span>} />
            <Spec label="프로젝트" value={d.project_name} />
            <Spec label="제품 모델" value={d.product_model} />
            <Spec label="도면 유형" value={d.drawing_type} />
            <Spec label="고객사" value={d.customer} />
            <Spec label="수출 국가" value={d.export_country} />
            <Spec label="설계 담당자" value={d.designer} />
            <Spec label="운행 층수" value={fmtNum(d.floors, '층')} />
            <Spec label="정격하중" value={fmtNum(d.rated_load_kg, ' kg')} />
            <Spec label="운행 속도" value={d.speed_mps !== null ? `${d.speed_mps} m/s` : '-'} />
            <Spec label="인버터 제조사" value={d.inverter_maker} />
            <Spec label="제어 방식" value={d.control_method} />
            <Spec label="등록일" value={fmtDate(d.created_at)} />
            <Spec label="최종 수정일" value={fmtDate(d.updated_at, true)} />
            <Spec label="외부 AI 분석" value={d.allow_external_ai ? '허용' : '비허용 (기본값)'} />
            {d.tags.length > 0 && <div className="flex flex-wrap gap-1 pt-2">{d.tags.map((t) => <Badge key={t} tone="blue">#{t}</Badge>)}</div>}
            {d.notes && <p className="mt-2 rounded bg-slate-50 p-2 text-xs text-slate-600 dark:bg-navy-800 dark:text-slate-300">{d.notes}</p>}
          </Card>
          <Card title={`버전 (${d.version_count})`} bodyClass="p-0">
            <ul className="divide-y divide-slate-100 dark:divide-navy-800">
              {d.versions?.map((v) => (
                <li key={v.id}>
                  <button onClick={() => setSelected(v)} className={`w-full px-4 py-2.5 text-left text-sm ${selected?.id === v.id ? 'bg-electric-500/10' : 'hover:bg-slate-50 dark:hover:bg-navy-800'}`}>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">버전 {v.version_label}</span>
                      {v.id === d.current_version?.id && <Badge tone="green">현재</Badge>}
                      <span className="ml-auto text-xs uppercase text-slate-400">.{v.file_ext} · {fmtSize(v.file_size)}</span>
                    </div>
                    <div className="text-xs text-slate-500">{v.change_note}</div>
                    <div className="text-xs text-slate-400">{v.uploaded_by ?? '-'} · {fmtDate(v.created_at, true)}</div>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      {modal === 'edit' && <EditModal d={d} options={options.data} error={error} onClose={() => setModal(null)} onSave={(p) => run(() => api.put(`/api/drawings/${d.id}`, p))} canRestrict={can('drawing:restricted')} canAi={can('settings:manage')} />}
      {modal === 'version' && <VersionModal error={error} onClose={() => setModal(null)} onSave={(fd) => run(() => api.post(`/api/drawings/${d.id}/versions`, fd))} />}
      {modal === 'review' && <ReviewModal current={d.review_status} canReview={can('drawing:review')} canWrite={can('drawing:write')} error={error}
        onClose={() => setModal(null)} onSave={(status, comment) => run(() => api.patch(`/api/drawings/${d.id}/review`, { status, comment, version_id: d.current_version?.id }))} />}
      {modal === 'delete' && (
        <Modal title="도면 삭제" onClose={() => setModal(null)} footer={<><button className="btn-secondary" onClick={() => setModal(null)}>취소</button>
          <button className="btn-danger" onClick={() => api.del(`/api/drawings/${d.id}`).then(() => navigate('/drawings')).catch((e) => setError(e.message))}>삭제</button></>}>
          {error && <ErrorBox message={error} />}
          <p className="text-sm">{d.drawing_no} 도면을 목록에서 삭제합니다. 원본 파일과 모든 버전은 서버에 보존되며 삭제 기록이 남습니다.</p>
        </Modal>
      )}
    </div>
  )
}

function EditModal({ d, options, error, onClose, onSave, canRestrict, canAi }: {
  d: Drawing; options: Options | null; error: string | null; onClose: () => void; onSave: (p: Record<string, unknown>) => void; canRestrict: boolean; canAi: boolean
}) {
  const [form, setForm] = useState(toForm(d))
  const [ai, setAi] = useState(d.allow_external_ai)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const p = toPayload(form, false)
    if (canAi) p.allow_external_ai = ai
    onSave(p)
  }
  return (
    <Modal title="도면 정보 수정" onClose={onClose} wide footer={<><button className="btn-secondary" onClick={onClose}>취소</button><button className="btn-primary" form="edit-form">저장</button></>}>
      <form id="edit-form" onSubmit={submit} className="space-y-3">
        {error && <ErrorBox message={error} />}
        <DrawingForm value={form} onChange={setForm} options={options} editNo={false} canRestrict={canRestrict} />
        {canAi && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ai} onChange={(e) => setAi(e.target.checked)} />외부 AI 분석 허용 (최고 관리자 전용, Phase 2 AI 기능에서 사용)</label>}
      </form>
    </Modal>
  )
}

function VersionModal({ error, onClose, onSave }: { error: string | null; onClose: () => void; onSave: (fd: FormData) => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [note, setNote] = useState('')
  const [label, setLabel] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!file) return
    const fd = new FormData()
    fd.append('file', file)
    fd.append('change_note', note)
    fd.append('version_label', label)
    onSave(fd)
  }
  return (
    <Modal title="새 버전 등록" onClose={onClose} footer={<><button className="btn-secondary" onClick={onClose}>취소</button><button className="btn-primary" form="ver-form" disabled={!file || !note.trim()}>등록</button></>}>
      <form id="ver-form" onSubmit={submit} className="space-y-3">
        {error && <ErrorBox message={error} />}
        <Field label="파일 *"><input type="file" className="input" accept=".pdf,.dxf,.dwg,.png,.jpg,.jpeg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
        <Field label="버전명 (비우면 자동: A, B, C...)"><input className="input" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={20} /></Field>
        <Field label="변경 사유 *"><textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <p className="text-xs text-slate-500">기존 버전과 원본 파일은 그대로 보존됩니다. 새 버전을 등록하면 검토 상태가 '작성 중'으로 바뀌며, 다시 검토 요청해야 합니다.</p>
      </form>
    </Modal>
  )
}

function ReviewModal({ current, canReview, canWrite, error, onClose, onSave }: {
  current: string; canReview: boolean; canWrite: boolean; error: string | null; onClose: () => void; onSave: (s: string, c: string) => void
}) {
  const [status, setStatus] = useState(current)
  const [comment, setComment] = useState('')
  const allowed = (s: string) => (REVIEWER_ONLY.has(s) ? canReview : canWrite)
  return (
    <Modal title="검토 상태 변경" onClose={onClose} footer={<><button className="btn-secondary" onClick={onClose}>취소</button><button className="btn-primary" disabled={status === current} onClick={() => onSave(status, comment)}>변경</button></>}>
      <div className="space-y-3">
        {error && <ErrorBox message={error} />}
        <div className="flex flex-wrap gap-2">
          {REVIEW_FLOW.map((s) => (
            <button key={s} disabled={!allowed(s)} onClick={() => setStatus(s)} className={`btn ${status === s ? 'bg-electric-600 text-white' : 'btn-secondary'}`}>{s}</button>
          ))}
        </div>
        <Field label="검토 의견"><textarea className="input" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
        <p className="text-xs text-slate-500">검토 중·수정 요청·승인 완료는 연구소 관리자 이상만 지정할 수 있습니다. 변경 내역은 검토·승인 기록으로 저장됩니다.</p>
      </div>
    </Modal>
  )
}
