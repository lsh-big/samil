import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Card, DemoBadge, Empty, ErrorBox, Notice, PageHeader, Pagination, Spinner } from '../components/ui'
import { api, qs } from '../lib/api'
import { fmtDate } from '../lib/format'
import type { Project } from '../lib/types'
import { useAsync } from '../lib/useAsync'

const PHASE2 = <Badge tone="amber">조회 전용 · 관리 기능 Phase 2</Badge>

export function Projects() {
  const { data, error, loading } = useAsync(() => api.get<Project[]>('/api/projects'), [])
  return (
    <div>
      <PageHeader title="설계 프로젝트" subtitle="프로젝트별 진행 상태와 연결된 도면을 조회합니다." badge={PHASE2} />
      <Notice tone="amber">프로젝트 등록·상태 변경·주문서/BOM 연결은 Phase 2에서 제공됩니다. 현재는 등록된 프로젝트 조회와 도면 연결 확인만 가능합니다.</Notice>
      <Card className="mt-4" bodyClass="p-0">
        {loading ? <Spinner /> : error ? <div className="p-4"><ErrorBox message={error} /></div> : !data?.length ? <Empty /> : (
          <div className="overflow-x-auto"><table className="table-base">
            <thead><tr><th>코드</th><th>프로젝트명</th><th>고객사</th><th>국가</th><th>모델</th><th>상태</th><th>담당</th><th>납기</th><th>도면</th></tr></thead>
            <tbody>{data.map((p) => (
              <tr key={p.id}>
                <td className="font-mono text-xs">{p.code}</td>
                <td><span className="font-medium">{p.name}</span> {p.is_demo && <DemoBadge />}</td>
                <td className="text-xs">{p.customer}</td><td className="text-xs">{p.country}</td><td className="text-xs">{p.product_model}</td>
                <td><Badge tone={p.status === '수정 요청' ? 'red' : p.status === '설계 검토' ? 'amber' : ['승인 완료', '완료', '생산 전달'].includes(p.status) ? 'green' : 'blue'}>{p.status}</Badge></td>
                <td className="text-xs">{p.manager ?? '-'}</td><td className="text-xs">{fmtDate(p.due_date)}</td>
                <td><Link className="text-xs text-electric-600 hover:underline" to={`/drawings?project_id=${p.id}`}>{p.drawing_count}건 보기</Link></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </div>
  )
}

interface PartRow { id: number; code: string; name: string; category: string; manufacturer: string; model_name: string; spec: string; unit_price: number; supplier: string; stock_qty: number; is_demo: boolean }

export function Parts() {
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  const { data, error, loading } = useAsync(() => api.get<{ total: number; categories: string[]; items: PartRow[] }>(`/api/parts${qs({ q: search, category, page, size: 25 })}`), [search, category, page])
  return (
    <div>
      <PageHeader title="부품 데이터베이스" subtitle="제어반 부품을 조회합니다." badge={PHASE2} />
      <Notice tone="amber">부품 등록·수정, 이미지/사양서 첨부, Excel 일괄 등록·다운로드는 Phase 2에서 제공됩니다. 현재 목록은 시연용 가상 부품 데이터입니다.</Notice>
      <Card className="mt-4" bodyClass="p-0">
        <div className="flex flex-wrap gap-2 border-b border-slate-200 p-3 dark:border-navy-700">
          <form className="flex-1" onSubmit={(e) => { e.preventDefault(); setPage(1); setSearch(q) }}><input className="input" placeholder="부품 코드, 부품명, 모델, 제조사" value={q} onChange={(e) => setQ(e.target.value)} /></form>
          <select className="input w-auto" value={category} onChange={(e) => { setPage(1); setCategory(e.target.value) }} aria-label="분류">
            <option value="">전체 분류</option>{data?.categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        {loading && !data ? <Spinner /> : error ? <div className="p-4"><ErrorBox message={error} /></div> : !data?.items.length ? <Empty /> : (
          <>
            <div className="overflow-x-auto"><table className="table-base">
              <thead><tr><th>부품 코드</th><th>부품명</th><th>분류</th><th>제조사</th><th>모델명</th><th>사양</th><th className="text-right">단가</th><th>공급업체</th><th className="text-right">재고</th></tr></thead>
              <tbody>{data.items.map((p) => (
                <tr key={p.id}>
                  <td className="font-mono text-xs">{p.code}</td><td className="text-sm">{p.name} {p.is_demo && <DemoBadge />}</td><td className="text-xs">{p.category}</td>
                  <td className="text-xs">{p.manufacturer}</td><td className="text-xs">{p.model_name}</td><td className="text-xs text-slate-500">{p.spec}</td>
                  <td className="text-right text-xs">{p.unit_price.toLocaleString()}원</td><td className="text-xs">{p.supplier}</td>
                  <td className={`text-right text-xs ${p.stock_qty < 20 ? 'font-semibold text-red-600' : ''}`}>{p.stock_qty}</td>
                </tr>
              ))}</tbody>
            </table></div>
            <Pagination page={page} size={25} total={data.total} onChange={setPage} />
          </>
        )}
      </Card>
    </div>
  )
}

interface Doc { id: number; title: string; category: string; version: string; original_filename: string; is_demo: boolean; created_at: string }

export function Documents() {
  const { data, error, loading } = useAsync(() => api.get<Doc[]>('/api/documents'), [])
  return (
    <div>
      <PageHeader title="기술문서 관리" subtitle="제품 매뉴얼, 사양서, 기술검토 보고서 등 등록 문서를 조회합니다." badge={PHASE2} />
      <Notice tone="amber">문서 업로드·미리보기·버전 관리·AI 어시스턴트 연동은 Phase 2에서 제공됩니다.</Notice>
      <Card className="mt-4" bodyClass="p-0">
        {loading ? <Spinner /> : error ? <div className="p-4"><ErrorBox message={error} /></div> : !data?.length ? <Empty /> : (
          <div className="overflow-x-auto"><table className="table-base">
            <thead><tr><th>문서명</th><th>분류</th><th>버전</th><th>파일</th><th>등록일</th></tr></thead>
            <tbody>{data.map((d) => (
              <tr key={d.id}><td className="font-medium">{d.title} {d.is_demo && <DemoBadge />}</td><td className="text-xs">{d.category}</td>
                <td className="text-xs">v{d.version}</td><td className="text-xs text-slate-500">{d.original_filename}</td><td className="text-xs">{fmtDate(d.created_at)}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </div>
  )
}
