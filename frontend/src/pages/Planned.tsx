import { Bot, ClipboardList, LibraryBig, type LucideIcon } from 'lucide-react'
import { Badge, Card, PageHeader } from '../components/ui'

const FEATURES: Record<string, { title: string; icon: LucideIcon; summary: string; items: string[] }> = {
  assistant: {
    title: 'AI 설계 어시스턴트', icon: Bot,
    summary: '등록된 도면·기술문서·부품 데이터를 근거로 답변하는 산업 설계 특화 대화형 어시스턴트입니다.',
    items: ['답변마다 근거 문서명, 도면 번호, 버전, 페이지 표시', '자료가 없으면 없다고 명확히 답변', 'OpenAI API 미연결 시 키워드 검색 결과 제공 및 미연결 상태 표시',
      '관리자가 허용한 문서만 외부 AI로 전송', 'RAG 기반 기술문서 검색 구조로 확장'],
  },
  orders: {
    title: '고객 주문서 분석', icon: ClipboardList,
    summary: 'PDF·Excel·TXT 주문서에서 주요 요구조건을 추출하고 담당자 확인 후 유사 도면 검색으로 연결합니다.',
    items: ['고객사, 국가, 층수, 정격하중, 속도, 전원 사양 등 추출', '문서에서 확인할 수 없는 항목은 미확인으로 표시', '담당자 수정·확인 후 AI 도면 검색으로 전달',
      '시연용 주문서 샘플 10건은 backend/storage/samples/orders 에 생성됨'],
  },
  bom: {
    title: 'BOM 관리', icon: LibraryBig,
    summary: '프로젝트·제품별 부품 목록을 부품 데이터베이스와 연동해 관리합니다.',
    items: ['Excel BOM 업로드 및 다운로드', '수량·단가 관리 및 총 부품 금액 계산', 'BOM 버전 비교 (추가·삭제 부품 표시)',
      '시연용 BOM Excel 10건은 backend/storage/samples/bom 에 생성됨'],
  },
}

export default function Planned({ feature }: { feature: keyof typeof FEATURES }) {
  const f = FEATURES[feature]
  return (
    <div>
      <PageHeader title={f.title} badge={<Badge tone="amber">개발 예정 · Phase 2</Badge>} />
      <Card>
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <div className="rounded-full bg-electric-500/10 p-4 text-electric-600"><f.icon className="h-8 w-8" /></div>
          <p className="max-w-xl text-sm text-slate-600 dark:text-slate-300">{f.summary}</p>
          <p className="text-xs font-medium text-amber-600">이 기능은 아직 구현되지 않았습니다. 아래는 예정된 기능 범위입니다.</p>
          <ul className="mt-2 max-w-xl space-y-1 text-left text-sm text-slate-600 dark:text-slate-300">
            {f.items.map((i) => <li key={i} className="flex gap-2"><span className="text-electric-500">•</span>{i}</li>)}
          </ul>
        </div>
      </Card>
    </div>
  )
}
