import { useEffect, useRef } from 'react'
import { Mic, MicOff } from 'lucide-react'
import { Participant, Track } from 'livekit-client'
import { cn } from '@/lib/utils'

const AVATAR_COLORS = [
  'bg-[#cc0000]',
  'bg-indigo-600',
  'bg-emerald-600',
  'bg-amber-600',
  'bg-sky-600',
]

export function VideoTile({
  participant,
  isLocal,
}: {
  participant: Participant
  isLocal: boolean
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const audioRef = useRef<HTMLAudioElement>(null)

  const name = participant.name || participant.identity
  const cameraOn = participant.isCameraEnabled
  const micOn = participant.isMicrophoneEnabled

  const cameraPub = participant.getTrackPublication(Track.Source.Camera)
  const micPub = participant.getTrackPublication(Track.Source.Microphone)
  const cameraTrack = cameraPub?.track
  const micTrack = micPub?.track

  // Attach the camera video track to the <video> element.
  useEffect(() => {
    const el = videoRef.current
    if (!el || !cameraTrack) return
    cameraTrack.attach(el)
    return () => {
      cameraTrack.detach(el)
    }
  }, [cameraTrack])

  // Play remote audio. Never attach the local mic (would echo).
  useEffect(() => {
    const el = audioRef.current
    if (isLocal || !el || !micTrack) return
    micTrack.attach(el)
    return () => {
      micTrack.detach(el)
    }
  }, [micTrack, isLocal])

  const initial = name.trim()[0]?.toUpperCase() ?? '?'
  const color = AVATAR_COLORS[name.length % AVATAR_COLORS.length]

  return (
    <div
      className={cn(
        'group relative aspect-video overflow-hidden rounded-xl border bg-gray-900 shadow-sm',
        participant.isSpeaking
          ? 'border-[#cc0000] ring-2 ring-[#cc0000]/50'
          : 'border-gray-800',
      )}
    >
      {/* Video element is always mounted so attach has a target; hidden when off. */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={cn(
          'h-full w-full object-cover',
          isLocal && '-scale-x-100', // mirror own camera
          !cameraOn && 'hidden',
        )}
      />
      {!isLocal && <audio ref={audioRef} autoPlay />}

      {!cameraOn && (
        <div className="flex h-full items-center justify-center">
          <span
            className={cn(
              'flex size-16 items-center justify-center rounded-full text-2xl font-semibold text-white',
              color,
            )}
          >
            {initial}
          </span>
        </div>
      )}

      {/* Name + status */}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/70 to-transparent px-3 py-2">
        <span className="truncate text-sm font-medium text-white">
          {name}
          {isLocal && ' (You)'}
        </span>
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-black/40 text-white">
          {micOn ? (
            <Mic className="size-3.5" />
          ) : (
            <MicOff className="size-3.5 text-[#cc0000]" />
          )}
        </span>
      </div>
    </div>
  )
}
