import { Clock, FileClock, FileStack, FolderOpen, Layers, PackageSearch, ScrollText, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Badge, Card, DemoBadge, Empty, ErrorBox, PageHeader, ReviewBadge, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { ACTION_LABELS, fmtDate } from '../lib/format'
import type { Activity, Drawing, Project } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { useTheme } from '../lib/theme'

interface DashboardData {
  stats: Record<'total_drawings' | 'active_projects' | 'parts' | 'documents' | 'pending_review' | 'new_this_month', number>
  monthly_drawings: { month: string; count: number }[]
  project_status: { status: string; count: number }[]
  drawing_types: { type: string; count: number }[]
  recent_changes: Activity[]
  recent_views: (Drawing & { viewed_at: string })[]
  recent_documents: { id: number; title: string; category: string; version: string; is_demo: boolean; created_at: string }[]
  review_projects: Project[]
  recent_activity: Activity[]
  generated_at: string
}

const COLORS = ['#1f7cff', '#0b4fbf', '#4da3ff', '#24406f', '#7cb8ff', '#94a3b8']

function Stat({ icon: Icon, label, value, to }: { icon: LucideIcon; label: string; value: number; to?: string }) {
  const body = (
    <div className="card flex items-center gap-3 p-4 transition-colors hover:border-electric-500/50">
      <div className="rounded-md bg-electric-500/10 p-2.5 text-electric-600 dark:text-electric-400"><Icon className="h-5 w-5" /></div>
      <div>
        <div className="text-xs text-slate-500">{label}</div>
        <div className="text-2xl font-bold text-navy-900 dark:text-white">{value.toLocaleString()}</div>
      </div>
    </div>
  )
  return to ? <Link to={to}>{body}</Link> : body
}

export default function Dashboard() {
  const { data, error, loading, reload } = useAsync(() => api.get<DashboardData>('/api/dashboard'), [])
  const { dark } = useTheme()
  const axis = dark ? '#94a3b8' : '#64748b'
  if (loading && !data) return <Spinner />
  if (error) return <ErrorBox message={error} onRetry={reload} />
  if (!data) return null
  const s = data.stats

  return (
    <div className="space-y-5">
      <PageHeader title="대시보드" subtitle={`연구개발 및 설계 현황 · 집계 시각 ${fmtDate(data.generated_at, true)}`} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
        <Stat icon={FileStack} label="전체 설계도면" value={s.total_drawings} to="/drawings" />
        <Stat icon={FolderOpen} label="진행 중 프로젝트" value={s.active_projects} to="/projects" />
        <Stat icon={PackageSearch} label="등록 부품" value={s.parts} to="/parts" />
        <Stat icon={ScrollText} label="기술문서" value={s.documents} to="/documents" />
        <Stat icon={FileClock} label="검토 대기 도면" value={s.pending_review} to="/drawings?review_status=검토 대기" />
        <Stat icon={Layers} label="금월 신규 도면" value={s.new_this_month} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="월별 도면 등록 현황 (최근 12개월)" className="xl:col-span-2">
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={data.monthly_drawings}>
                <CartesianGrid strokeDasharray="3 3" stroke={dark ? '#1a2d55' : '#e2e8f0'} vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: axis }} tickFormatter={(m: string) => m.slice(2).replace('-', '.')} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: axis }} width={28} />
                <Tooltip formatter={(v) => [`${v}건`, '등록']} contentStyle={{ fontSize: 12 }} />
                <Bar dataKey="count" fill="#1f7cff" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="도면 유형별 분포">
          <div className="h-64">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={data.drawing_types} dataKey="count" nameKey="type" innerRadius={50} outerRadius={85} paddingAngle={2}>
                  {data.drawing_types.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v, n) => [`${v}건`, n]} contentStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
            {data.drawing_types.map((t, i) => (
              <span key={t.type} className="flex items-center gap-1"><i className="h-2 w-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />{t.type} {t.count}</span>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="프로젝트 진행 상태">
          <div className="space-y-2">
            {data.project_status.map((p) => {
              const max = Math.max(1, ...data.project_status.map((x) => x.count))
              return (
                <div key={p.status} className="flex items-center gap-2 text-xs">
                  <span className="w-20 shrink-0 text-slate-500">{p.status}</span>
                  <div className="h-2 flex-1 rounded bg-slate-100 dark:bg-navy-800"><div className="h-2 rounded bg-electric-500" style={{ width: `${(p.count / max) * 100}%` }} /></div>
                  <span className="w-6 text-right font-medium">{p.count}</span>
                </div>
              )
            })}
          </div>
        </Card>
        <Card title="최근 설계 변경 내역" className="xl:col-span-2" bodyClass="p-0">
          {data.recent_changes.length ? (
            <ul className="divide-y divide-slate-100 dark:divide-navy-800">
              {data.recent_changes.map((a) => (
                <li key={a.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <Badge tone="blue">{ACTION_LABELS[a.action] ?? a.action}</Badge>
                  <Link to={`/drawings/${a.entity_id}`} className="flex-1 truncate hover:text-electric-600">{a.summary}</Link>
                  <span className="shrink-0 text-xs text-slate-400">{a.user} · {fmtDate(a.created_at)}</span>
                </li>
              ))}
            </ul>
          ) : <Empty />}
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
        <Card title="최근 열람한 도면" bodyClass="p-0">
          {data.recent_views.length ? (
            <ul className="divide-y divide-slate-100 dark:divide-navy-800">
              {data.recent_views.map((d) => (
                <li key={d.id} className="px-4 py-2.5 text-sm">
                  <Link to={`/drawings/${d.id}`} className="block truncate font-medium hover:text-electric-600">{d.title}</Link>
                  <div className="flex items-center gap-1 text-xs text-slate-400"><Clock className="h-3 w-3" />{d.drawing_no} · {fmtDate(d.viewed_at, true)}</div>
                </li>
              ))}
            </ul>
          ) : <Empty message="최근 열람한 도면이 없습니다." />}
        </Card>
        <Card title="최근 등록된 기술자료" bodyClass="p-0">
          {data.recent_documents.length ? (
            <ul className="divide-y divide-slate-100 dark:divide-navy-800">
              {data.recent_documents.map((d) => (
                <li key={d.id} className="px-4 py-2.5 text-sm">
                  <div className="truncate font-medium">{d.title}</div>
                  <div className="flex items-center gap-1 text-xs text-slate-400">{d.category} · v{d.version} · {fmtDate(d.created_at)} {d.is_demo && <DemoBadge />}</div>
                </li>
              ))}
            </ul>
          ) : <Empty />}
        </Card>
        <Card title="검토가 필요한 프로젝트" bodyClass="p-0">
          {data.review_projects.length ? (
            <ul className="divide-y divide-slate-100 dark:divide-navy-800">
              {data.review_projects.map((p) => (
                <li key={p.id} className="px-4 py-2.5 text-sm">
                  <div className="truncate font-medium">{p.name}</div>
                  <div className="flex items-center gap-1 text-xs text-slate-400"><ReviewBadge status={p.status === '수정 요청' ? '수정 요청' : '검토 중'} />{p.code} · 납기 {fmtDate(p.due_date)}</div>
                </li>
              ))}
            </ul>
          ) : <Empty message="검토 대기 프로젝트가 없습니다." />}
        </Card>
        <Card title="최근 사용자 활동" bodyClass="p-0">
          <ul className="divide-y divide-slate-100 dark:divide-navy-800">
            {data.recent_activity.map((a) => (
              <li key={a.id} className="px-4 py-2 text-xs">
                <div className="truncate"><span className="font-medium">{a.user}</span> · {ACTION_LABELS[a.action] ?? a.action}</div>
                <div className="truncate text-slate-400">{a.summary} · {fmtDate(a.created_at, true)}</div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  )
}
