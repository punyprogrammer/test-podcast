import { useEffect, useState } from 'react'

/** Red dot + elapsed timer, shown to every participant while recording. */
export function RecordingIndicator({ startedAt }: { startedAt: number | null }) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const elapsed = startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0')
  const ss = String(elapsed % 60).padStart(2, '0')

  return (
    <span className="flex items-center gap-2 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white shadow-sm backdrop-blur-sm">
      <span className="size-2 animate-pulse rounded-full bg-[#ff3b30]" />
      REC <span className="font-mono tabular-nums">{mm}:{ss}</span>
    </span>
  )
}
