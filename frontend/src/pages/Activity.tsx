import { useState } from 'react'
import { Badge, Card, Empty, ErrorBox, PageHeader, Pagination, Spinner } from '../components/ui'
import { api, qs } from '../lib/api'
import { ACTION_LABELS, fmtDate } from '../lib/format'
import type { Activity } from '../lib/types'
import { useAsync } from '../lib/useAsync'

export default function ActivityPage() {
  const [action, setAction] = useState('')
  const [page, setPage] = useState(1)
  const { data, error, loading } = useAsync(() => api.get<{ total: number; actions: string[]; items: Activity[] }>(`/api/activity${qs({ action, page, size: 50 })}`), [action, page])
  return (
    <div>
      <PageHeader title="활동 기록" subtitle="로그인, 도면 열람·다운로드·수정·삭제, 검토·승인 기록을 확인합니다." />
      <Card bodyClass="p-0">
        <div className="border-b border-slate-200 p-3 dark:border-navy-700">
          <select className="input w-auto" value={action} onChange={(e) => { setPage(1); setAction(e.target.value) }} aria-label="활동 유형">
            <option value="">전체 활동</option>
            {data?.actions.map((a) => <option key={a} value={a}>{ACTION_LABELS[a] ?? a}</option>)}
          </select>
        </div>
        {loading && !data ? <Spinner /> : error ? <div className="p-4"><ErrorBox message={error} /></div> : !data?.items.length ? <Empty /> : (
          <>
            <div className="overflow-x-auto"><table className="table-base">
              <thead><tr><th>일시</th><th>사용자</th><th>활동</th><th>내용</th><th>IP</th></tr></thead>
              <tbody>{data.items.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap text-xs">{fmtDate(a.created_at, true)}</td><td className="text-xs">{a.user}</td>
                  <td><Badge tone={a.action.includes('delete') || a.action === 'login_failed' ? 'red' : a.action.includes('download') ? 'purple' : 'blue'}>{ACTION_LABELS[a.action] ?? a.action}</Badge></td>
                  <td className="text-xs">{a.summary}</td><td className="text-xs text-slate-400">{a.ip_address || '-'}</td>
                </tr>
              ))}</tbody>
            </table></div>
            <Pagination page={page} size={50} total={data.total} onChange={setPage} />
          </>
        )}
      </Card>
    </div>
  )
}
