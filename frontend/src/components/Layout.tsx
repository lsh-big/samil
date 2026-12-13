import {
  Activity, Bot, Boxes, Box, ClipboardList, Cpu, Factory, FileSearch, FileText, FolderKanban, GitCompare,
  LayoutDashboard, LibraryBig, LogOut, Menu, Moon, PanelsTopLeft, Search, Settings, ShieldCheck, Sun, Users, X,
  type LucideIcon, Calculator, BadgeCheck,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useTheme } from '../lib/theme'

interface NavItem { to: string; label: string; icon: LucideIcon; phase?: 'read' | 'planned'; perm?: string }

const NAV: { section: string; items: NavItem[] }[] = [
  { section: 'WORKSPACE', items: [
    { to: '/', label: '대시보드', icon: LayoutDashboard },
    { to: '/projects', label: '설계 프로젝트', icon: FolderKanban, phase: 'read' },
  ] },
  { section: 'AI ENGINEERING', items: [
    { to: '/assistant', label: 'AI 설계 어시스턴트', icon: Bot, phase: 'planned' },
    { to: '/search', label: 'AI 도면 검색', icon: FileSearch },
    { to: '/drawings', label: '설계도면 관리', icon: PanelsTopLeft },
    { to: '/compare', label: '도면 비교', icon: GitCompare },
    { to: '/orders', label: '고객 주문서 분석', icon: ClipboardList, phase: 'planned' },
  ] },
  { section: 'ENGINEERING DATA', items: [
    { to: '/parts', label: '부품 데이터베이스', icon: Boxes, phase: 'read' },
    { to: '/bom', label: 'BOM 관리', icon: LibraryBig, phase: 'planned' },
    { to: '/documents', label: '기술문서 관리', icon: FileText, phase: 'read' },
  ] },
  { section: 'SYSTEM', items: [
    { to: '/users', label: '사용자 관리', icon: Users, perm: 'user:manage' },
    { to: '/activity', label: '활동 기록', icon: Activity, perm: 'activity:read' },
    { to: '/settings', label: '환경 설정', icon: Settings },
  ] },
]

const FUTURE: { label: string; icon: LucideIcon }[] = [
  { label: 'CAD 자동설계', icon: Cpu }, { label: '3D 제어반 설계', icon: Box }, { label: '제조원가 분석', icon: Calculator },
  { label: '생산관리 연동', icon: Factory }, { label: '품질관리', icon: BadgeCheck },
]

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { can } = useAuth()
  return (
    <nav className="flex h-full flex-col overflow-y-auto bg-navy-900 text-slate-300">
      <div className="flex items-center gap-2.5 border-b border-navy-700 px-5 py-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-electric-600 text-sm font-black text-white">S</div>
        <div>
          <div className="text-sm font-bold tracking-wide text-white">S-Design AI</div>
          <div className="text-[10px] text-slate-400">Intelligent Engineering</div>
        </div>
      </div>
      <div className="flex-1 space-y-5 px-3 py-4">
        {NAV.map((group) => (
          <div key={group.section}>
            <div className="mb-1.5 px-2 text-[10px] font-semibold tracking-widest text-slate-500">{group.section}</div>
            {group.items.filter((i) => !i.perm || can(i.perm)).map((item) => (
              <NavLink key={item.to} to={item.to} end={item.to === '/'} onClick={onNavigate}
                className={({ isActive }) => `mb-0.5 flex items-center gap-2.5 rounded-md px-2 py-2 text-sm transition-colors ${
                  isActive ? 'bg-electric-600 text-white' : 'hover:bg-navy-800 hover:text-white'}`}>
                <item.icon className="h-4 w-4 shrink-0" />
                <span className="flex-1 truncate">{item.label}</span>
                {item.phase === 'planned' && <span className="rounded bg-navy-700 px-1 text-[10px] text-slate-400">개발 예정</span>}
                {item.phase === 'read' && <span className="rounded bg-navy-700 px-1 text-[10px] text-slate-400">조회</span>}
              </NavLink>
            ))}
          </div>
        ))}
        <div>
          <div className="mb-1.5 px-2 text-[10px] font-semibold tracking-widest text-slate-500">향후 확장 예정</div>
          {FUTURE.map((f) => (
            <div key={f.label} className="flex cursor-default items-center gap-2.5 px-2 py-1.5 text-sm text-slate-500" title="개발 예정 기능입니다.">
              <f.icon className="h-4 w-4" /><span className="flex-1">{f.label}</span>
              <span className="text-[10px]">개발 예정</span>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-navy-700 px-5 py-3 text-[10px] leading-relaxed text-slate-500">
        설계자의 경험을 데이터로,<br />반복되는 설계를 AI로.
      </div>
    </nav>
  )
}

export default function Layout() {
  const { user, logout } = useAuth()
  const { dark, toggle } = useTheme()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [mobileOpen, setMobileOpen] = useState(false)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (q.trim()) navigate(`/search?q=${encodeURIComponent(q.trim())}`)
  }

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="hidden w-64 shrink-0 lg:block"><Sidebar /></aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-64"><Sidebar onNavigate={() => setMobileOpen(false)} /></div>
          <button className="flex-1 bg-navy-950/60" aria-label="메뉴 닫기" onClick={() => setMobileOpen(false)}>
            <X className="ml-auto mr-4 mt-4 h-5 w-5 text-white" />
          </button>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 dark:border-navy-700 dark:bg-navy-900">
          <button className="btn-ghost p-1.5 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="메뉴 열기"><Menu className="h-5 w-5" /></button>
          <form onSubmit={submit} className="relative max-w-xl flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" placeholder="통합 검색: 도면명, 도면 번호, 고객사, 국가, 층수 (예: 베트남 20층 이상)"
              value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
          <div className="ml-auto flex items-center gap-2">
            <button className="btn-ghost p-2" onClick={toggle} title={dark ? '라이트 모드' : '다크 모드'} aria-label="테마 전환">
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <div className="hidden text-right sm:block">
              <div className="text-sm font-medium">{user?.full_name}</div>
              <div className="flex items-center justify-end gap-1 text-[11px] text-slate-500"><ShieldCheck className="h-3 w-3" />{user?.role_label}</div>
            </div>
            <button className="btn-ghost p-2" title="로그아웃" aria-label="로그아웃" onClick={async () => { await logout(); navigate('/login') }}>
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-4 md:p-6"><Outlet /></main>
      </div>
    </div>
  )
}
