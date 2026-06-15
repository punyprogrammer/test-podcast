import { useMemo, useState } from 'react'
import { ConnectionState } from 'livekit-client'
import { Loader2, WifiOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/api'
import { useMeetingStore } from '@/store/useMeetingStore'
import { useLiveKitRoom } from '@/hooks/useLiveKitRoom'
import { VideoTile } from '@/components/room/VideoTile'
import { ControlBar } from '@/components/room/ControlBar'
import { SidePanel, type Person } from '@/components/room/SidePanel'
import { RecordingIndicator } from '@/components/room/RecordingIndicator'
import { RecordingsPanel } from '@/components/room/RecordingsPanel'
import { Button } from '@/components/ui/button'

/** Readable, unique LiveKit identity for this join. */
function makeIdentity(name: string): string {
  const slug =
    name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 20) || 'user'
  return `${slug}-${Math.random().toString(36).slice(2, 8)}`
}

export function MeetingRoom({
  code,
  roomName,
  onLeave,
}: {
  code: string
  roomName: string
  onLeave: () => void
}) {
  const displayName = useMeetingStore((s) => s.displayName)
  const initialMicOn = useMeetingStore((s) => s.micOn)
  const initialCameraOn = useMeetingStore((s) => s.cameraOn)
  const videoDeviceId = useMeetingStore((s) => s.videoDeviceId)
  const audioDeviceId = useMeetingStore((s) => s.audioDeviceId)
  const panel = useMeetingStore((s) => s.panel)

  // Capture join inputs once so the hook connects a single time.
  const joinOpts = useMemo(
    () => ({
      roomName,
      identity: makeIdentity(displayName),
      name: displayName.trim() || 'Guest',
      micOn: initialMicOn,
      cameraOn: initialCameraOn,
      videoDeviceId,
      audioDeviceId,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const {
    connectionState,
    error,
    participants,
    localParticipant,
    micOn,
    cameraOn,
    screenSharing,
    toggleMic,
    toggleCamera,
    toggleScreenShare,
    leave,
    recording,
    broadcastRecording,
  } = useLiveKitRoom(joinOpts)

  const [recordingBusy, setRecordingBusy] = useState(false)
  const [showRecordings, setShowRecordings] = useState(false)

  const handleToggleRecording = async () => {
    if (recordingBusy) return
    setRecordingBusy(true)
    try {
      if (recording.active) {
        if (recording.sessionId) await api.stopRecording(recording.sessionId)
        broadcastRecording(false, null)
      } else {
        const { sessionId } = await api.startRecording(roomName)
        broadcastRecording(true, sessionId)
      }
    } catch (e) {
      console.error('recording toggle failed', e)
    } finally {
      setRecordingBusy(false)
    }
  }

  const handleLeave = () => {
    leave()
    onLeave()
  }

  const people: Person[] = participants.map((p) => ({
    id: p.identity || p.sid,
    name: p.name || p.identity,
    isSelf: p === localParticipant,
    micOn: p.isMicrophoneEnabled,
    cameraOn: p.isCameraEnabled,
  }))

  const tileCount = participants.length
  const gridCols =
    tileCount <= 1
      ? 'grid-cols-1'
      : tileCount <= 4
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'

  if (error) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-gray-950 px-6 text-center text-white">
        <WifiOff className="size-10 text-[#cc0000]" />
        <div>
          <p className="text-lg font-semibold">Couldn't join the meeting</p>
          <p className="mt-1 max-w-md text-sm text-gray-400">{error}</p>
        </div>
        <Button variant="secondary" onClick={onLeave}>
          Leave
        </Button>
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col bg-gray-950 text-white">
      <div className="flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-between px-5 py-3 text-sm text-gray-400">
            <span className="font-mono">{code}</span>
            <span>{tileCount} in call</span>
          </div>

          <div className="relative min-h-0 flex-1 overflow-y-auto px-4 pb-4">
            {/* Recording timer, pinned to the top-left of the video area. */}
            {recording.active && (
              <div className="pointer-events-none absolute left-4 top-2 z-10">
                <RecordingIndicator startedAt={recording.startedAt} />
              </div>
            )}
            {connectionState !== ConnectionState.Connected && tileCount === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-gray-400">
                <Loader2 className="size-7 animate-spin" />
                <span className="text-sm">Connecting…</span>
              </div>
            ) : (
              <div className={cn('grid h-full content-center gap-3', gridCols)}>
                {participants.map((p) => (
                  <VideoTile
                    key={p.identity || p.sid}
                    participant={p}
                    isLocal={p === localParticipant}
                  />
                ))}
              </div>
            )}
          </div>
        </main>

        {panel !== 'none' && (
          <div className="hidden text-gray-900 dark:text-gray-100 lg:flex">
            <SidePanel people={people} />
          </div>
        )}
      </div>

      <ControlBar
        micOn={micOn}
        cameraOn={cameraOn}
        screenSharing={screenSharing}
        participantCount={tileCount}
        recording={recording.active}
        recordingBusy={recordingBusy}
        onToggleMic={toggleMic}
        onToggleCamera={toggleCamera}
        onToggleScreenShare={toggleScreenShare}
        onToggleRecording={handleToggleRecording}
        onOpenRecordings={() => setShowRecordings(true)}
        onLeave={handleLeave}
      />

      {panel !== 'none' && (
        <div className="fixed inset-0 z-20 flex text-gray-900 dark:text-gray-100 lg:hidden">
          <SidePanel people={people} />
        </div>
      )}

      {showRecordings && (
        <RecordingsPanel code={code} onClose={() => setShowRecordings(false)} />
      )}
    </div>
  )
}
