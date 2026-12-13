import { Moon, Sun } from 'lucide-react'
import { Badge, Card, ErrorBox, PageHeader, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useTheme } from '../lib/theme'
import { useAsync } from '../lib/useAsync'

interface Info {
  app_name: string; tenant: { company_name: string; industry: string; note: string; id: string }; ai_connected: boolean
  openai_key_configured: boolean; external_ai_enabled: boolean; max_upload_mb: number; database: string
  features: { key: string; phase: number; status: string }[]
}

const FEATURE_LABEL: Record<string, string> = {
  dashboard: '대시보드', drawings: '설계도면 관리', drawing_search: 'AI 도면 검색 (메타데이터)', drawing_compare: '도면 비교', users: '사용자 관리',
  activity: '활동 기록', projects: '설계 프로젝트', parts: '부품 데이터베이스', documents: '기술문서 관리', ai_assistant: 'AI 설계 어시스턴트',
  order_analysis: '고객 주문서 분석', bom: 'BOM 관리', cad_auto_design: 'CAD 자동설계',
}
const STATUS: Record<string, [string, string]> = { available: ['사용 가능', 'green'], read_only: ['조회 전용', 'amber'], planned: ['개발 예정', 'gray'] }

export default function SettingsPage() {
  const { user } = useAuth()
  const { dark, setDark } = useTheme()
  const { data, error, loading } = useAsync(() => api.get<Info>('/api/system/info'), [])
  return (
    <div className="space-y-4">
      <PageHeader title="환경 설정" subtitle="화면 설정과 시스템 상태를 확인합니다." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="화면">
          <div className="flex gap-2">
            <button className={dark ? 'btn-secondary' : 'btn-primary'} onClick={() => setDark(false)}><Sun className="h-4 w-4" />라이트 모드</button>
            <button className={dark ? 'btn-primary' : 'btn-secondary'} onClick={() => setDark(true)}><Moon className="h-4 w-4" />다크 모드</button>
          </div>
          <div className="mt-4 text-sm text-slate-500">로그인 사용자: {user?.full_name} ({user?.role_label})</div>
        </Card>
        {loading ? <Spinner /> : error ? <ErrorBox message={error} /> : data && (
          <Card title="시스템 정보">
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">적용 기업 (테넌트)</dt><dd>{data.tenant.company_name}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">데이터베이스</dt><dd className="uppercase">{data.database}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">최대 업로드 크기</dt><dd>{data.max_upload_mb} MB</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">AI 연결 상태</dt><dd>{data.ai_connected ? <Badge tone="green">연결됨</Badge> : <Badge tone="gray">미연결</Badge>}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">외부 AI 전송</dt><dd>{data.external_ai_enabled ? <Badge tone="amber">허용 문서만 활성</Badge> : <Badge tone="green">비활성 (기본값)</Badge>}</dd></div>
            </dl>
            <p className="mt-3 text-xs text-slate-500">{data.tenant.note} AI 키와 외부 전송 설정은 서버 환경변수(.env)에서만 변경할 수 있습니다.</p>
          </Card>
        )}
      </div>
      {data && (
        <Card title="기능 상태">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.features.map((f) => (
              <div key={f.key} className="flex items-center justify-between rounded border border-slate-200 px-3 py-2 text-sm dark:border-navy-700">
                <span>{FEATURE_LABEL[f.key] ?? f.key} <span className="text-xs text-slate-400">Phase {f.phase}</span></span>
                <Badge tone={STATUS[f.status][1]}>{STATUS[f.status][0]}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
