export const fmtDate = (iso?: string | null, withTime = false) => {
  if (!iso) return '-'
  const d = new Date(iso)
  const date = d.toLocaleDateString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit' })
  return withTime ? `${date} ${d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}` : date
}

export const fmtSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export const fmtNum = (n: number | null | undefined, unit = '') => (n === null || n === undefined ? '-' : `${n.toLocaleString('ko-KR')}${unit}`)

export const ACTION_LABELS: Record<string, string> = {
  login: '로그인', logout: '로그아웃', login_failed: '로그인 실패', drawing_create: '도면 등록', drawing_update: '도면 수정',
  drawing_version: '새 버전', drawing_delete: '도면 삭제', drawing_view: '도면 열람', drawing_download: '다운로드',
  drawing_review: '검토 상태', drawing_approve: '승인', drawing_search: '도면 검색', drawing_compare: '도면 비교',
  user_create: '사용자 등록', user_update: '사용자 수정', seed: '샘플 데이터',
}
