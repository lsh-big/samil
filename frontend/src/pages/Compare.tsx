import { Download, GitCompare, Minus, Pencil, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import FilePreview from '../components/FilePreview'
import { Badge, Card, Empty, ErrorBox, Field, Notice, PageHeader, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { fmtDate } from '../lib/format'
import type { Drawing, Paged, Version } from '../lib/types'
import { useAsync } from '../lib/useAsync'

interface Side extends Version { drawing_no: string; title: string }
interface DxfDiff {
  layers: { added: string[]; removed: string[] }; blocks: { added: string[]; removed: string[] }
  block_inserts: { name: string; left: number; right: number }[]; entity_counts: { name: string; left: number; right: number }[]
  texts: { added: string[]; removed: string[] }
}
interface CompareResult {
  left: Side; right: Side
  metadata: { field: string; label: string; left: unknown; right: unknown; changed: boolean }[]
  text: { added: string[]; removed: string[]; modified: { before: string; after: string }[]; left_line_count: number; right_line_count: number } | null
  dxf: DxfDiff | null
  notice: string[]; limitations: string[]
}

function VersionPicker({ label, value, onChange, drawings, hint }: { label: string; value: string; onChange: (v: string) => void; drawings: Drawing[]; hint?: string }) {
  const [drawingId, setDrawingId] = useState('')
  const detail = useAsync(() => (drawingId ? api.get<Drawing>(`/api/drawings/${drawingId}`) : Promise.resolve(null)), [drawingId])
  useEffect(() => {
    if (value && !drawingId) {
      const owner = drawings.find((d) => d.current_version?.id === Number(value) || (!!hint && d.drawing_no === hint))
      if (owner) setDrawingId(String(owner.id))
    }
  }, [value, drawings, drawingId, hint])
  return (
    <div className="grid flex-1 grid-cols-2 gap-2">
      <Field label={`${label} 도면`}>
        <select className="input" value={drawingId} onChange={(e) => { setDrawingId(e.target.value); onChange('') }}>
          <option value="">도면 선택</option>
          {drawings.map((d) => <option key={d.id} value={d.id}>{d.drawing_no} · {d.title}</option>)}
        </select>
      </Field>
      <Field label="버전">
        <select className="input" value={value} onChange={(e) => onChange(e.target.value)} disabled={!detail.data}>
          <option value="">버전 선택</option>
          {detail.data?.versions?.map((v) => <option key={v.id} value={v.id}>버전 {v.version_label} (.{v.file_ext}, {fmtDate(v.created_at)})</option>)}
        </select>
      </Field>
    </div>
  )
}

function Section({ icon, tone, title, items }: { icon: React.ReactNode; tone: string; title: string; items: React.ReactNode[] }) {
  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5 text-sm font-medium">{icon}{title} <Badge tone={tone}>{items.length}</Badge></div>
      {items.length ? <ul className="max-h-60 space-y-0.5 overflow-y-auto rounded border border-slate-200 p-2 font-mono text-xs dark:border-navy-700">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
        : <div className="text-xs text-slate-400">없음</div>}
    </div>
  )
}

export default function Compare() {
  const [params, setParams] = useSearchParams()
  const left = params.get('left') ?? ''
  const right = params.get('right') ?? ''
  const drawings = useAsync(async () => {
    const items: Drawing[] = []
    for (let page = 1; ; page++) {
      const res = await api.get<Paged<Drawing>>(`/api/drawings?size=100&sort=drawing_no&page=${page}`)
      items.push(...res.items)
      if (!res.items.length || items.length >= res.total) return { ...res, items }
    }
  }, [])
  const result = useAsync(() => (left && right ? api.get<CompareResult>(`/api/compare?left=${left}&right=${right}`) : Promise.resolve(null)), [left, right])
  const [page, setPage] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [error, setError] = useState<string | null>(null)
  const r = result.data
  const setSide = (k: 'left' | 'right') => (v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v); else next.delete(k)
    setParams(next)
  }
  const list = drawings.data?.items ?? []

  return (
    <div className="space-y-4">
      <PageHeader title="도면 비교" subtitle="두 도면 또는 같은 도면의 서로 다른 버전을 비교합니다."
        actions={r && <button className="btn-secondary" onClick={() => api.download(`/api/compare/report?left=${left}&right=${right}`, 'compare.txt').catch((e) => setError(e.message))}><Download className="h-4 w-4" />비교 결과 다운로드</button>} />
      <Card>
        <div className="flex flex-col gap-3 lg:flex-row">
          <VersionPicker key={`l-${list.length}`} label="기존" value={left} onChange={setSide('left')} drawings={list} hint={r?.left.drawing_no} />
          <div className="hidden items-end pb-2 lg:flex"><GitCompare className="h-5 w-5 text-slate-400" /></div>
          <VersionPicker key={`r-${list.length}`} label="변경" value={right} onChange={setSide('right')} drawings={list} hint={r?.right.drawing_no} />
        </div>
      </Card>
      {error && <ErrorBox message={error} />}
      {!left || !right ? <Card><Empty message="비교할 두 버전을 선택하세요. 도면 상세 화면의 '이전 버전과 비교' 또는 검색 결과의 '비교 대상 추가'로도 이동할 수 있습니다." /></Card>
        : result.loading ? <Spinner label="비교 중..." />
        : result.error ? <ErrorBox message={result.error} />
        : r && (
          <>
            <div className="grid gap-4 lg:grid-cols-2">
              {[r.left, r.right].map((side, i) => (
                <Card key={i} title={<span>{i === 0 ? '기존' : '변경'} · {side.drawing_no} <span className="font-normal text-slate-500">버전 {side.version_label}</span></span>}>
                  <FilePreview version={side} height="h-[55vh]" page={page} onPageChange={setPage} zoom={zoom} onZoomChange={setZoom} />
                </Card>
              ))}
            </div>

            <Card title="변경 사항 요약">
              <div className="space-y-5">
                <div>
                  <div className="mb-2 text-sm font-medium">도면 등록정보 비교 <Badge tone="amber">{r.metadata.filter((m) => m.changed).length}건 변경</Badge></div>
                  <div className="overflow-x-auto">
                    <table className="table-base">
                      <thead><tr><th>항목</th><th>기존</th><th>변경</th></tr></thead>
                      <tbody>{r.metadata.map((m) => (
                        <tr key={m.field} className={m.changed ? 'bg-amber-50 dark:bg-amber-950/20' : ''}>
                          <td className="text-xs text-slate-500">{m.label}</td><td className="text-xs">{String(m.left ?? '-')}</td>
                          <td className={`text-xs ${m.changed ? 'font-semibold text-amber-700 dark:text-amber-400' : ''}`}>{String(m.right ?? '-')}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                </div>
                {r.text && (
                  <div>
                    <div className="mb-2 text-sm font-medium">추출 텍스트 비교 <span className="text-xs font-normal text-slate-500">({r.text.left_line_count}줄 → {r.text.right_line_count}줄)</span></div>
                    <div className="grid gap-4 md:grid-cols-3">
                      <Section icon={<Plus className="h-4 w-4 text-emerald-600" />} tone="green" title="추가된 항목" items={r.text.added.map((x) => <span className="text-emerald-700 dark:text-emerald-400">+ {x}</span>)} />
                      <Section icon={<Minus className="h-4 w-4 text-red-600" />} tone="red" title="삭제된 항목" items={r.text.removed.map((x) => <span className="text-red-700 dark:text-red-400">- {x}</span>)} />
                      <Section icon={<Pencil className="h-4 w-4 text-amber-600" />} tone="amber" title="수정된 항목" items={r.text.modified.map((m) => <span><span className="text-red-600 line-through">{m.before}</span><br /><span className="text-emerald-700 dark:text-emerald-400">→ {m.after}</span></span>)} />
                    </div>
                  </div>
                )}
                {r.dxf && (
                  <div>
                    <div className="mb-2 text-sm font-medium">DXF 구조 비교</div>
                    <div className="grid gap-4 md:grid-cols-3">
                      <Section icon={<Plus className="h-4 w-4 text-emerald-600" />} tone="green" title="추가" items={[...r.dxf.layers.added.map((x) => `레이어: ${x}`), ...r.dxf.blocks.added.map((x) => `블록: ${x}`), ...r.dxf.texts.added.map((x) => `텍스트: ${x}`)]} />
                      <Section icon={<Minus className="h-4 w-4 text-red-600" />} tone="red" title="삭제" items={[...r.dxf.layers.removed.map((x) => `레이어: ${x}`), ...r.dxf.blocks.removed.map((x) => `블록: ${x}`), ...r.dxf.texts.removed.map((x) => `텍스트: ${x}`)]} />
                      <Section icon={<Pencil className="h-4 w-4 text-amber-600" />} tone="amber" title="수량 변경" items={[...r.dxf.block_inserts.map((x) => `블록 배치 ${x.name}: ${x.left} → ${x.right}`), ...r.dxf.entity_counts.map((x) => `객체 ${x.name}: ${x.left} → ${x.right}`)]} />
                    </div>
                  </div>
                )}
                <Notice tone="amber"><ul className="list-disc pl-4">{[...r.notice, ...r.limitations].map((n) => <li key={n}>{n}</li>)}</ul></Notice>
              </div>
            </Card>
          </>
        )}
    </div>
  )
}
