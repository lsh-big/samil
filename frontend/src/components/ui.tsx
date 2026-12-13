import { AlertTriangle, Inbox, Loader2, X } from 'lucide-react'
import type { ReactNode } from 'react'

export function Card({ title, actions, children, className = '', bodyClass = 'p-4' }: {
  title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClass?: string
}) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-navy-700">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</h2>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  )
}

export function PageHeader({ title, subtitle, actions, badge }: {
  title: string; subtitle?: string; actions?: ReactNode; badge?: ReactNode
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-bold text-navy-900 dark:text-white">{title}</h1>
          {badge}
        </div>
        {subtitle && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

const BADGE_TONES: Record<string, string> = {
  gray: 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300',
  blue: 'bg-electric-500/10 text-electric-700 dark:text-electric-400',
  green: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  red: 'bg-red-500/10 text-red-700 dark:text-red-400',
  purple: 'bg-violet-500/10 text-violet-700 dark:text-violet-400',
}

export function Badge({ children, tone = 'gray', className = '' }: { children: ReactNode; tone?: keyof typeof BADGE_TONES | string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium ${BADGE_TONES[tone] ?? BADGE_TONES.gray} ${className}`}>
      {children}
    </span>
  )
}

export const REVIEW_TONE: Record<string, string> = {
  '작성 중': 'gray', '검토 대기': 'amber', '검토 중': 'blue', '수정 요청': 'red', '승인 완료': 'green',
}

export function ReviewBadge({ status }: { status: string }) {
  return <Badge tone={REVIEW_TONE[status] ?? 'gray'}>{status}</Badge>
}

export function DemoBadge() {
  return <Badge tone="red">DEMO</Badge>
}

export function Spinner({ label = '불러오는 중...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin" /> {label}
    </div>
  )
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1">{message}</div>
      {onRetry && <button className="text-xs font-medium underline" onClick={onRetry}>다시 시도</button>}
    </div>
  )
}

export function Notice({ children, tone = 'blue' }: { children: ReactNode; tone?: 'blue' | 'amber' }) {
  const cls = tone === 'amber'
    ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300'
    : 'border-electric-500/30 bg-electric-500/5 text-electric-700 dark:text-electric-400'
  return <div className={`rounded-md border p-3 text-xs leading-relaxed ${cls}`}>{children}</div>
}

export function Empty({ message = '데이터가 없습니다.' }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-sm text-slate-400">
      <Inbox className="h-6 w-6" /> {message}
    </div>
  )
}

export function Modal({ title, onClose, children, footer, wide = false }: {
  title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4" onMouseDown={onClose}>
      <div className={`card flex max-h-[90vh] w-full flex-col ${wide ? 'max-w-4xl' : 'max-w-lg'}`} onMouseDown={(e) => e.stopPropagation()}>
        <header className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-navy-700">
          <h3 className="font-semibold">{title}</h3>
          <button className="btn-ghost p-1" onClick={onClose} aria-label="닫기"><X className="h-4 w-4" /></button>
        </header>
        <div className="overflow-y-auto p-5">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-navy-700">{footer}</footer>}
      </div>
    </div>
  )
}

export function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
    </label>
  )
}

export function Pagination({ page, size, total, onChange }: { page: number; size: number; total: number; onChange: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size))
  return (
    <div className="flex items-center justify-between px-4 py-3 text-xs text-slate-500">
      <span>총 {total.toLocaleString()}건</span>
      <div className="flex items-center gap-1">
        <button className="btn-secondary px-2 py-1" disabled={page <= 1} onClick={() => onChange(page - 1)}>이전</button>
        <span className="px-2">{page} / {pages}</span>
        <button className="btn-secondary px-2 py-1" disabled={page >= pages} onClick={() => onChange(page + 1)}>다음</button>
      </div>
    </div>
  )
}
