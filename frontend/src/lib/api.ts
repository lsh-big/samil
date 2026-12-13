const TOKEN_KEY = 'sdesign.token'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export const tokenStore = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (t: string) => sessionStorage.setItem(TOKEN_KEY, t),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
}

let onUnauthorized: () => void = () => {}
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn
}

function detailMessage(detail: unknown): string {
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail))
    return detail.map((d) => `${(d.loc ?? []).slice(-1)[0] ?? ''}: ${d.msg ?? JSON.stringify(d)}`).join(', ')
  return '요청을 처리하지 못했습니다.'
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  const token = tokenStore.get()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type'))
    headers.set('Content-Type', 'application/json')
  let res: Response
  try {
    res = await fetch(path, { ...init, headers })
  } catch {
    throw new ApiError(0, '서버에 연결할 수 없습니다. 백엔드 실행 상태를 확인하세요.')
  }
  if (!res.ok) {
    let message = `오류 (${res.status})`
    try {
      message = detailMessage((await res.json()).detail)
    } catch {
      /* non-JSON error */
    }
    if (res.status === 401 && token) onUnauthorized()
    throw new ApiError(res.status, message)
  }
  return res
}

export const api = {
  get: async <T>(path: string): Promise<T> => (await request(path)).json(),
  post: async <T>(path: string, body?: unknown): Promise<T> =>
    (await request(path, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body ?? {}) })).json(),
  put: async <T>(path: string, body: unknown): Promise<T> =>
    (await request(path, { method: 'PUT', body: JSON.stringify(body) })).json(),
  patch: async <T>(path: string, body: unknown): Promise<T> =>
    (await request(path, { method: 'PATCH', body: JSON.stringify(body) })).json(),
  del: async <T>(path: string): Promise<T> => (await request(path, { method: 'DELETE' })).json(),
  blob: async (path: string): Promise<Blob> => (await request(path)).blob(),
  download: async (path: string, fallbackName = 'download') => {
    const res = await request(path)
    const cd = res.headers.get('Content-Disposition') ?? ''
    const match = /filename\*=UTF-8''([^;]+)/.exec(cd)
    const name = match ? decodeURIComponent(match[1]) : fallbackName
    const url = URL.createObjectURL(await res.blob())
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  },
}

export function qs(params: Record<string, string | number | boolean | undefined | null>) {
  const s = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== false) s.set(k, String(v))
  })
  const str = s.toString()
  return str ? `?${str}` : ''
}
