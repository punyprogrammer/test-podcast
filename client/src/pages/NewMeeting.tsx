import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Copy, Mic, MicOff, Video, VideoOff, ArrowRight, User } from 'lucide-react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { useMeetingStore } from '@/store/useMeetingStore'
import { api } from '@/lib/api'

export function NewMeeting() {
  const navigate = useNavigate()
  const displayName = useMeetingStore((s) => s.displayName)
  const setDisplayName = useMeetingStore((s) => s.setDisplayName)
  const meetingCode = useMeetingStore((s) => s.meetingCode)
  const setMeetingCode = useMeetingStore((s) => s.setMeetingCode)
  const micOn = useMeetingStore((s) => s.micOn)
  const cameraOn = useMeetingStore((s) => s.cameraOn)
  const toggleMic = useMeetingStore((s) => s.toggleMic)
  const toggleCamera = useMeetingStore((s) => s.toggleCamera)

  const [copied, setCopied] = useState(false)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const meetingLink = meetingCode ? `${window.location.origin}/meeting/${meetingCode}` : ''

  const handleCreate = async () => {
    if (!displayName.trim() || creating) return
    setCreating(true)
    setError(null)
    try {
      const { code } = await api.createMeeting(displayName.trim())
      setMeetingCode(code)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the meeting')
    } finally {
      setCreating(false)
    }
  }

  const handleCopy = async () => {
    if (!meetingLink) return
    await navigator.clipboard.writeText(meetingLink)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />

      <main className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-10 px-6 py-12 lg:grid-cols-2">
        {/* Camera preview */}
        <div>
          <div className="relative aspect-video overflow-hidden rounded-2xl border border-gray-200 bg-gray-900 shadow-lg dark:border-gray-700">
            {cameraOn ? (
              <div className="flex h-full items-center justify-center">
                <span className="flex size-24 items-center justify-center rounded-full bg-[#cc0000] text-3xl font-semibold text-white">
                  {(displayName.trim()[0] || 'Y').toUpperCase()}
                </span>
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-gray-400">
                <VideoOff className="size-8" />
                <span className="text-sm">Camera is off</span>
              </div>
            )}

            {/* Preview controls */}
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-3 bg-gradient-to-t from-black/60 to-transparent p-4">
              <Button
                size="icon"
                variant={micOn ? 'secondary' : 'destructive'}
                onClick={toggleMic}
                aria-label="Toggle microphone"
                className="rounded-full"
              >
                {micOn ? <Mic /> : <MicOff />}
              </Button>
              <Button
                size="icon"
                variant={cameraOn ? 'secondary' : 'destructive'}
                onClick={toggleCamera}
                aria-label="Toggle camera"
                className="rounded-full"
              >
                {cameraOn ? <Video /> : <VideoOff />}
              </Button>
            </div>
          </div>
          <p className="mt-3 text-center text-xs text-gray-500 dark:text-gray-400">
            Check your camera and mic before joining.
          </p>
        </div>

        {/* Setup card */}
        <Card>
          <CardHeader>
            <CardTitle>Start a new meeting</CardTitle>
            <CardDescription>Enter your name to generate a shareable link.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <label htmlFor="name" className="text-sm font-medium">
                Your name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" />
                <Input
                  id="name"
                  className="pl-9"
                  placeholder="e.g. Alex Morgan"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
                />
              </div>
            </div>

            {!meetingCode ? (
              <div className="space-y-2">
                <Button
                  className="w-full"
                  onClick={handleCreate}
                  disabled={!displayName.trim() || creating}
                >
                  <Video />
                  {creating ? 'Creating…' : 'Create meeting'}
                </Button>
                {error && <p className="text-xs text-[#cc0000]">{error}</p>}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Meeting link</label>
                  <div className="flex items-center gap-2">
                    <Input readOnly value={meetingLink} className="font-mono text-xs" />
                    <Button variant="outline" size="icon" onClick={handleCopy} aria-label="Copy link">
                      {copied ? <Check className="text-green-600" /> : <Copy />}
                    </Button>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Share this link with anyone you want to invite.
                  </p>
                </div>

                <Button
                  className="w-full"
                  onClick={() => navigate(`/meeting/${meetingCode}`)}
                >
                  Join now
                  <ArrowRight />
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
