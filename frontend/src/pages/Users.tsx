import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Badge, Card, ErrorBox, Field, Modal, PageHeader, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fmtDate } from '../lib/format'
import type { User } from '../lib/types'
import { useAsync } from '../lib/useAsync'

interface Form { username: string; full_name: string; email: string; department: string; role: string; password: string; is_active: boolean }

export default function UsersPage() {
  const { user: me } = useAuth()
  const users = useAsync(() => api.get<User[]>('/api/users'), [])
  const roles = useAsync(() => api.get<{ value: string; label: string }[]>('/api/users/roles'), [])
  const [editing, setEditing] = useState<User | 'new' | null>(null)
  const [form, setForm] = useState<Form>({ username: '', full_name: '', email: '', department: '', role: 'viewer', password: '', is_active: true })
  const [error, setError] = useState<string | null>(null)

  const open = (u: User | 'new') => {
    setError(null)
    setEditing(u)
    setForm(u === 'new' ? { username: '', full_name: '', email: '', department: '', role: 'viewer', password: '', is_active: true }
      : { username: u.username, full_name: u.full_name, email: u.email, department: u.department, role: u.role, password: '', is_active: u.is_active })
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      if (editing === 'new') await api.post('/api/users', form)
      else if (editing) {
        const { username: _u, password, ...rest } = form
        void _u
        await api.put(`/api/users/${editing.id}`, password ? { ...rest, password } : rest)
      }
      setEditing(null)
      users.reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })

  return (
    <div>
      <PageHeader title="사용자 관리" subtitle="사용자 등록, 역할 지정, 계정 활성화 상태를 관리합니다." actions={<button className="btn-primary" onClick={() => open('new')}><Plus className="h-4 w-4" />사용자 등록</button>} />
      <Card bodyClass="p-0">
        {users.loading ? <Spinner /> : users.error ? <div className="p-4"><ErrorBox message={users.error} /></div> : (
          <div className="overflow-x-auto"><table className="table-base">
            <thead><tr><th>아이디</th><th>이름</th><th>부서</th><th>역할</th><th>상태</th><th>최근 로그인</th><th></th></tr></thead>
            <tbody>{users.data?.map((u) => (
              <tr key={u.id}>
                <td className="font-mono text-xs">{u.username}</td><td>{u.full_name}</td><td className="text-xs">{u.department}</td>
                <td><Badge tone="blue">{u.role_label}</Badge></td>
                <td>{u.is_active ? <Badge tone="green">활성</Badge> : <Badge tone="red">비활성</Badge>}</td>
                <td className="text-xs">{fmtDate(u.last_login_at, true)}</td>
                <td><button className="btn-ghost px-2 py-1 text-xs" onClick={() => open(u)}>수정</button></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
      <Card title="역할별 기본 권한" className="mt-4">
        <div className="overflow-x-auto text-xs"><table className="table-base">
          <thead><tr><th>역할</th><th>열람</th><th>다운로드</th><th>등록·수정</th><th>삭제</th><th>검토·승인</th><th>제한 도면</th><th>사용자 관리</th></tr></thead>
          <tbody>{[['최고 관리자', 1, 1, 1, 1, 1, 1, 1], ['연구소 관리자', 1, 1, 1, 1, 1, 1, 0], ['설계 담당자', 1, 1, 1, 0, 0, 1, 0], ['생산 담당자', 1, 1, 0, 0, 0, 0, 0], ['일반 열람자', 1, 0, 0, 0, 0, 0, 0]].map(([r, ...p]) => (
            <tr key={r as string}><td className="font-medium">{r}</td>{p.map((x, i) => <td key={i}>{x ? '●' : '–'}</td>)}</tr>
          ))}</tbody>
        </table></div>
        <p className="mt-2 text-xs text-slate-500">권한은 백엔드 API에서도 동일하게 검증합니다. 사용자별 세부 권한 설정은 Phase 3에서 제공됩니다.</p>
      </Card>
      {editing && (
        <Modal title={editing === 'new' ? '사용자 등록' : `사용자 수정: ${editing.username}`} onClose={() => setEditing(null)}
          footer={<><button className="btn-secondary" onClick={() => setEditing(null)}>취소</button><button className="btn-primary" form="user-form">저장</button></>}>
          <form id="user-form" onSubmit={submit} className="grid grid-cols-2 gap-3">
            {error && <div className="col-span-2"><ErrorBox message={error} /></div>}
            <Field label="아이디 *"><input className="input" value={form.username} onChange={set('username')} disabled={editing !== 'new'} required /></Field>
            <Field label="이름 *"><input className="input" value={form.full_name} onChange={set('full_name')} required /></Field>
            <Field label="이메일"><input className="input" type="email" value={form.email} onChange={set('email')} /></Field>
            <Field label="부서"><input className="input" value={form.department} onChange={set('department')} /></Field>
            <Field label="역할">
              <select className="input" value={form.role} onChange={set('role')} disabled={editing !== 'new' && editing.id === me?.id}>
                {roles.data?.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </Field>
            <Field label={editing === 'new' ? '비밀번호 * (8자 이상)' : '새 비밀번호 (변경 시)'}><input className="input" type="password" value={form.password} onChange={set('password')} required={editing === 'new'} minLength={8} /></Field>
            {editing !== 'new' && editing.id !== me?.id && (
              <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />계정 활성화</label>
            )}
          </form>
        </Modal>
      )}
    </div>
  )
}
