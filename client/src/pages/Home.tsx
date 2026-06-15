import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Video, ArrowRight, Calendar, Link2 } from 'lucide-react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function Home() {
  const navigate = useNavigate()
  const [joinCode, setJoinCode] = useState('')

  const handleJoin = () => {
    if (!joinCode.trim()) return
    navigate(`/meeting/${joinCode.trim()}`)
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center gap-12 px-6 py-16 lg:flex-row lg:gap-20">
        {/* Hero copy */}
        <div className="max-w-xl text-center lg:text-left">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#cc0000]/10 px-3 py-1 text-xs font-medium text-[#cc0000]">
            <Video className="size-3.5" />
            Video meetings, simplified
          </span>
          <h1 className="mt-5 font-heading text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
            Meetings that start <span className="text-[#cc0000]">in one click</span>
          </h1>
          <p className="mt-4 text-base text-gray-600 dark:text-gray-300">
            Create a meeting, share the link, and you're live. No downloads, no accounts —
            just enter your name and go.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center lg:justify-start">
            <Button size="lg" onClick={() => navigate('/new')}>
              <Video />
              New meeting
            </Button>

            <div className="flex w-full max-w-sm items-center gap-2">
              <div className="relative flex-1">
                <Link2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" />
                <Input
                  className="pl-9"
                  placeholder="Enter a code or link"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
                />
              </div>
              <Button variant="outline" onClick={handleJoin} disabled={!joinCode.trim()}>
                Join
                <ArrowRight />
              </Button>
            </div>
          </div>

          <p className="mt-6 flex items-center justify-center gap-2 text-xs text-gray-500 dark:text-gray-400 lg:justify-start">
            <Calendar className="size-3.5" />
            Scheduling and calendar sync coming soon.
          </p>
        </div>

        {/* Decorative preview tile */}
        <div className="w-full max-w-md">
          <div className="aspect-video overflow-hidden rounded-2xl border border-gray-200 bg-gradient-to-br from-gray-900 to-gray-700 shadow-xl dark:border-gray-700">
            <div className="grid h-full grid-cols-2 gap-2 p-2">
              {['M', 'D', 'P', 'A'].map((initial, i) => (
                <div
                  key={i}
                  className="flex items-center justify-center rounded-lg bg-black/30 backdrop-blur"
                >
                  <span className="flex size-12 items-center justify-center rounded-full bg-[#cc0000] text-lg font-semibold text-white">
                    {initial}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
