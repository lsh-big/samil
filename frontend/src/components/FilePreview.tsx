import { ChevronLeft, ChevronRight, FileWarning, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { Version } from '../lib/types'
import { Spinner } from './ui'

interface PreviewInfo { previewable: boolean; page_count: number; message: string | null }

export function usePageImage(versionId: number | undefined, page: number, zoom: number) {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    setUrl(null)
    setError(null)
    if (!versionId) return
    let objectUrl: string | null = null
    let cancelled = false
    api.blob(`/api/drawings/versions/${versionId}/pages/${page}?zoom=${zoom}`)
      .then((b) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(b)
        setUrl(objectUrl)
      })
      .catch((e) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
      const stale = objectUrl
      if (stale) setTimeout(() => URL.revokeObjectURL(stale), 1000)
    }
  }, [versionId, page, zoom])
  return { url, error }
}

export default function FilePreview({ version, height = 'h-[70vh]', page: controlledPage, onPageChange, zoom: controlledZoom, onZoomChange }: {
  version: Version | null | undefined; height?: string
  page?: number; onPageChange?: (p: number) => void; zoom?: number; onZoomChange?: (z: number) => void
}) {
  const [info, setInfo] = useState<PreviewInfo | null>(null)
  const [localPage, setLocalPage] = useState(1)
  const [localZoom, setLocalZoom] = useState(1)
  const page = controlledPage ?? localPage
  const zoom = controlledZoom ?? localZoom
  const setPage = onPageChange ?? setLocalPage
  const setZoom = onZoomChange ?? setLocalZoom

  useEffect(() => {
    setInfo(null)
    setLocalPage(1)
    if (version) api.get<PreviewInfo>(`/api/drawings/versions/${version.id}/preview`).then(setInfo).catch(() => setInfo(null))
  }, [version])

  const canRender = !!info?.previewable && page <= (info?.page_count ?? 0)
  const { url, error } = usePageImage(canRender ? version?.id : undefined, page, 1.5)

  if (!version) return <div className={`flex items-center justify-center ${height} text-sm text-slate-400`}>선택된 파일이 없습니다.</div>
  if (!info) return <Spinner />
  if (!info.previewable)
    return (
      <div className={`flex flex-col items-center justify-center gap-2 ${height} rounded-md bg-slate-50 p-6 text-center text-sm text-slate-500 dark:bg-navy-800`}>
        <FileWarning className="h-8 w-8" />
        <div className="font-medium">.{version.file_ext.toUpperCase()} 파일</div>
        <div>{info.message}</div>
      </div>
    )

  const pages = info.page_count
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1">
          <button className="btn-secondary px-2 py-1" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="이전 페이지"><ChevronLeft className="h-3.5 w-3.5" /></button>
          <span className="px-1">{page} / {pages}</span>
          <button className="btn-secondary px-2 py-1" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="다음 페이지"><ChevronRight className="h-3.5 w-3.5" /></button>
        </div>
        <div className="flex items-center gap-1">
          <button className="btn-secondary px-2 py-1" disabled={zoom <= 0.5} onClick={() => setZoom(Math.max(0.5, +(zoom - 0.25).toFixed(2)))} aria-label="축소"><ZoomOut className="h-3.5 w-3.5" /></button>
          <span className="w-12 text-center">{Math.round(zoom * 100)}%</span>
          <button className="btn-secondary px-2 py-1" disabled={zoom >= 3} onClick={() => setZoom(Math.min(3, +(zoom + 0.25).toFixed(2)))} aria-label="확대"><ZoomIn className="h-3.5 w-3.5" /></button>
          <button className="btn-ghost px-2 py-1" onClick={() => setZoom(1)}>맞춤</button>
        </div>
      </div>
      <div className={`${height} overflow-auto rounded-md border border-slate-200 bg-slate-200/60 dark:border-navy-700 dark:bg-navy-950`}>
        {page > pages ? <div className="p-6 text-center text-sm text-slate-500">이 파일은 {pages}페이지까지 있습니다.</div>
          : error ? <div className="p-6 text-sm text-red-600">{error}</div>
          : url ? <img src={url} alt={`${version.original_filename} ${page}페이지`} style={{ width: `${zoom * 100}%`, maxWidth: 'none' }} className="mx-auto block bg-white" />
          : <Spinner label="페이지 렌더링 중..." />}
      </div>
    </div>
  )
}
