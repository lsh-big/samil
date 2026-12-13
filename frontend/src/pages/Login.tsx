import { Loader2, Lock, User } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ErrorBox } from '../components/ui'
import { useAuth } from '../lib/auth'

const DEMO_ACCOUNTS = [
  ['admin', '최고 관리자'], ['labadmin', '연구소 관리자'], ['designer', '설계 담당자'], ['production', '생산 담당자'], ['viewer', '일반 열람자'],
]

export default function Login() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  if (user) return <Navigate to={from} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(username, password)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-navy-900 p-12 text-white lg:flex">
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)', backgroundSize: '32px 32px' }} />
        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-electric-600 text-lg font-black">S</div>
          <div className="text-lg font-bold tracking-wide">S-Design AI</div>
        </div>
        <div className="relative">
          <h1 className="text-4xl font-bold leading-tight">설계자의 경험을 데이터로,<br />반복되는 설계를 AI로.</h1>
          <p className="mt-4 text-electric-400">Intelligent Engineering, Smarter Manufacturing.</p>
          <p className="mt-8 max-w-md text-sm leading-relaxed text-slate-400">
            제어반 제조기업을 위한 설계 지원 플랫폼. 설계도면 관리, 조건 기반 도면 검색, 버전 비교를 하나의 작업 공간에서 제공합니다.
          </p>
        </div>
        <div className="relative text-xs text-slate-500">© S-Design AI · 모든 샘플 데이터는 시연용(DEMO)입니다.</div>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5">
          <div>
            <h2 className="text-2xl font-bold text-navy-900 dark:text-white">로그인</h2>
            <p className="mt-1 text-sm text-slate-500">계정 정보를 입력하세요.</p>
          </div>
          {error && <ErrorBox message={error} />}
          <label className="block">
            <span className="label">아이디</span>
            <div className="relative">
              <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input className="input pl-9" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
            </div>
          </label>
          <label className="block">
            <span className="label">비밀번호</span>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input className="input pl-9" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
          </label>
          <button className="btn-primary w-full py-2.5" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} 로그인
          </button>
          <div className="rounded-md border border-slate-200 p-3 text-xs dark:border-navy-700">
            <div className="mb-2 font-medium text-slate-600 dark:text-slate-300">시연용 테스트 계정 (비밀번호: Demo1234!)</div>
            <div className="flex flex-wrap gap-1.5">
              {DEMO_ACCOUNTS.map(([id, label]) => (
                <button type="button" key={id} className="btn-secondary px-2 py-1 text-xs" onClick={() => { setUsername(id); setPassword('Demo1234!') }}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
