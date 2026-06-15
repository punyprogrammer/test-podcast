import { useCallback, useEffect, useState } from 'react'
import { X, Download, RefreshCw, Loader2, Film } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api, type RecordingSessionView } from '@/lib/api'

const STATUS_LABEL: Record<RecordingSessionView['status'], string> = {
  recording: 'Recording…',
  processing: 'Processing…',
  done: 'Ready',
}

export function RecordingsPanel({ code, onClose }: { code: string; onClose: () => void }) {
  const [sessions, setSessions] = useState<RecordingSessionView[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const { sessions } = await api.listRecordings(code)
      setSessions(sessions)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load recordings')
    } finally {
      setLoading(false)
    }
  }, [code])

  useEffect(() => {
    void load()
  }, [load])

  // Auto-refresh while anything is still processing.
  useEffect(() => {
    if (!sessions.some((s) => s.status !== 'done')) return
    const id = setInterval(() => void load(), 4000)
    return () => clearInterval(id)
  }, [sessions, load])

  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-black/40" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-md flex-col bg-white text-gray-900 shadow-xl dark:bg-gray-900 dark:text-gray-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-800">
          <h2 className="font-heading text-base font-semibold">Recordings</h2>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={load} aria-label="Refresh">
              <RefreshCw className={loading ? 'animate-spin' : ''} />
            </Button>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
              <X />
            </Button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {loading && sessions.length === 0 ? (
            <div className="flex h-40 items-center justify-center text-gray-400">
              <Loader2 className="size-6 animate-spin" />
            </div>
          ) : error ? (
            <p className="text-sm text-[#cc0000]">{error}</p>
          ) : sessions.length === 0 ? (
            <div className="flex h-40 flex-col items-center justify-center gap-2 text-center text-gray-400">
              <Film className="size-7" />
              <p className="text-sm">No recordings yet.</p>
              <p className="text-xs">Hit Record in the call to capture one.</p>
            </div>
          ) : (
            sessions.map((s) => (
              <div
                key={s.sessionId}
                className="rounded-lg border border-gray-200 p-3 dark:border-gray-800"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    {new Date(s.startedAt).toLocaleString()}
                  </span>
                  <span
                    className={
                      s.status === 'done'
                        ? 'text-xs font-medium text-emerald-600'
                        : 'flex items-center gap-1 text-xs font-medium text-amber-600'
                    }
                  >
                    {s.status !== 'done' && <Loader2 className="size-3 animate-spin" />}
                    {STATUS_LABEL[s.status]}
                  </span>
                </div>

                {s.files.length === 0 ? (
                  <p className="text-xs text-gray-400">
                    {s.status === 'done' ? 'No files.' : 'Files appear once processing finishes.'}
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {s.files.map((f) => (
                      <li key={f.identity} className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">{f.identity}</span>
                        <a
                          href={f.url}
                          download={`${f.identity}.mp4`}
                          className="inline-flex items-center gap-1 rounded-md bg-[#cc0000] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#aa0000]"
                        >
                          <Download className="size-3.5" />
                          Download
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  )
}
