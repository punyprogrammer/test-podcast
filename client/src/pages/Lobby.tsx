import { useEffect, useRef, useState } from 'react'
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  ArrowRight,
  User,
  ShieldAlert,
  RotateCcw,
} from 'lucide-react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useMeetingStore } from '@/store/useMeetingStore'

type Permission = 'pending' | 'granted' | 'denied'

export function Lobby({ code, onJoin }: { code: string; onJoin: () => void }) {
  const displayName = useMeetingStore((s) => s.displayName)
  const setDisplayName = useMeetingStore((s) => s.setDisplayName)
  const micOn = useMeetingStore((s) => s.micOn)
  const cameraOn = useMeetingStore((s) => s.cameraOn)
  const toggleMic = useMeetingStore((s) => s.toggleMic)
  const toggleCamera = useMeetingStore((s) => s.toggleCamera)
  const videoDeviceId = useMeetingStore((s) => s.videoDeviceId)
  const audioDeviceId = useMeetingStore((s) => s.audioDeviceId)
  const setVideoDeviceId = useMeetingStore((s) => s.setVideoDeviceId)
  const setAudioDeviceId = useMeetingStore((s) => s.setAudioDeviceId)

  const [permission, setPermission] = useState<Permission>('pending')
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([])
  const [mics, setMics] = useState<MediaDeviceInfo[]>([])
  // Bump to force the acquire effect to re-run (e.g. after a denied "Try again").
  const [retryNonce, setRetryNonce] = useState(0)

  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  // (Re)acquire the preview stream whenever the chosen camera / toggle changes.
  // Audio is captured too so the room inherits the granted mic permission, but
  // it is never played back here (no echo).
  useEffect(() => {
    let cancelled = false

    async function acquire() {
      streamRef.current?.getTracks().forEach((t) => t.stop())
      streamRef.current = null

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: cameraOn
            ? videoDeviceId
              ? { deviceId: { exact: videoDeviceId } }
              : true
            : false,
          audio: audioDeviceId ? { deviceId: { exact: audioDeviceId } } : true,
        })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        setPermission('granted')
        if (videoRef.current) videoRef.current.srcObject = stream

        // Device labels are only populated after permission is granted.
        const devices = await navigator.mediaDevices.enumerateDevices()
        if (cancelled) return
        setCameras(devices.filter((d) => d.kind === 'videoinput'))
        setMics(devices.filter((d) => d.kind === 'audioinput'))
      } catch {
        if (!cancelled) setPermission('denied')
      }
    }

    acquire()
    return () => {
      cancelled = true
    }
  }, [cameraOn, videoDeviceId, audioDeviceId, retryNonce])

  // Stop preview tracks on unmount so the room can re-acquire the devices.
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const handleRetry = () => {
    setPermission('pending')
    setRetryNonce((n) => n + 1)
  }

  const handleJoin = () => {
    if (!displayName.trim()) return
    streamRef.current?.getTracks().forEach((t) => t.stop())
    onJoin()
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />

      <main className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-10 px-6 py-12 lg:grid-cols-2">
        {/* Preview */}
        <div>
          <div className="relative aspect-video overflow-hidden rounded-2xl border border-gray-200 bg-gray-900 shadow-lg dark:border-gray-700">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={cameraOn && permission === 'granted' ? 'h-full w-full object-cover -scale-x-100' : 'hidden'}
            />

            {permission === 'denied' ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-gray-300">
                <ShieldAlert className="size-8 text-[#cc0000]" />
                <p className="text-sm font-medium">Camera & microphone are blocked</p>
                <p className="text-xs text-gray-400">
                  Allow access in your browser's site settings (camera icon in the address bar),
                  then try again.
                </p>
                <Button size="sm" variant="secondary" onClick={handleRetry}>
                  <RotateCcw />
                  Try again
                </Button>
              </div>
            ) : !cameraOn ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-gray-400">
                <VideoOff className="size-8" />
                <span className="text-sm">Camera is off</span>
              </div>
            ) : permission === 'pending' ? (
              <div className="flex h-full items-center justify-center text-sm text-gray-400">
                Requesting camera & mic…
              </div>
            ) : null}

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

        {/* Join form */}
        <div className="space-y-5">
          <div>
            <h1 className="font-heading text-2xl font-semibold tracking-tight">Ready to join?</h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Meeting <span className="font-mono text-foreground">{code}</span>
            </p>
          </div>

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
                onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="camera" className="text-sm font-medium">
              Camera
            </label>
            <select
              id="camera"
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm disabled:opacity-50"
              value={videoDeviceId ?? ''}
              disabled={permission !== 'granted' || cameras.length === 0}
              onChange={(e) => setVideoDeviceId(e.target.value || null)}
            >
              {cameras.length === 0 && <option value="">Default camera</option>}
              {cameras.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || 'Camera'}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="mic" className="text-sm font-medium">
              Microphone
            </label>
            <select
              id="mic"
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm disabled:opacity-50"
              value={audioDeviceId ?? ''}
              disabled={permission !== 'granted' || mics.length === 0}
              onChange={(e) => setAudioDeviceId(e.target.value || null)}
            >
              {mics.length === 0 && <option value="">Default microphone</option>}
              {mics.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || 'Microphone'}
                </option>
              ))}
            </select>
          </div>

          <Button className="w-full" onClick={handleJoin} disabled={!displayName.trim()}>
            Join now
            <ArrowRight />
          </Button>
        </div>
      </main>
    </div>
  )
}
