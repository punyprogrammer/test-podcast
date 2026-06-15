import { Video } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#cc0000] text-white">
        <Video className="size-5" />
      </span>
      <span className="font-heading text-lg font-semibold tracking-tight">Eagle Meet</span>
    </div>
  )
}
