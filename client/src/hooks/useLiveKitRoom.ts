import { useEffect, useReducer, useRef, useState } from 'react'
import {
  ConnectionState,
  LocalParticipant,
  Participant,
  RemoteParticipant,
  Room,
  RoomEvent,
} from 'livekit-client'
import { api } from '@/lib/api'

const LIVEKIT_URL = import.meta.env.VITE_LIVEKIT_URL ?? 'ws://localhost:7880'

export interface UseLiveKitRoomOptions {
  roomName: string
  identity: string
  name: string
  /** Initial device intent from the lobby. */
  micOn: boolean
  cameraOn: boolean
  videoDeviceId: string | null
  audioDeviceId: string | null
}

interface RecordingState {
  active: boolean
  sessionId: string | null
  /** ms epoch when recording started, shared across clients for an aligned timer. */
  startedAt: number | null
}

export interface LiveKitRoom {
  connectionState: ConnectionState
  error: string | null
  /** Local participant first, then remotes (in join order). */
  participants: Participant[]
  localParticipant: LocalParticipant | null
  micOn: boolean
  cameraOn: boolean
  screenSharing: boolean
  toggleMic: () => Promise<void>
  toggleCamera: () => Promise<void>
  toggleScreenShare: () => Promise<void>
  leave: () => void
  /** Recording indicator state, synced over the LiveKit data channel. */
  recording: RecordingState
  /** Broadcast a recording state change to every participant (incl. self). */
  broadcastRecording: (active: boolean, sessionId: string | null) => void
}

/**
 * Owns a LiveKit Room for the lifetime of the component. Connects once on
 * mount, publishes the lobby-selected devices, and re-renders the consumer on
 * every relevant room event so derived tiles stay live.
 */
export function useLiveKitRoom(opts: UseLiveKitRoomOptions): LiveKitRoom {
  // Connection inputs are captured once; changing devices mid-call goes through
  // the toggle handlers, not by reconnecting.
  const optsRef = useRef(opts)
  const roomRef = useRef<Room | null>(null)
  const [, rerender] = useReducer((n: number) => n + 1, 0)
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    ConnectionState.Connecting,
  )
  const [error, setError] = useState<string | null>(null)
  const [recording, setRecording] = useState<RecordingState>({
    active: false,
    sessionId: null,
    startedAt: null,
  })

  useEffect(() => {
    let cancelled = false
    const room = new Room({ adaptiveStream: true, dynacast: true })
    const update = () => rerender()

    const onData = (payload: Uint8Array) => {
      try {
        const msg = JSON.parse(new TextDecoder().decode(payload))
        if (msg?.type === 'REC_STATE') {
          setRecording({
            active: Boolean(msg.active),
            sessionId: msg.sessionId ?? null,
            startedAt: msg.active ? (msg.startedAt ?? Date.now()) : null,
          })
        }
      } catch {
        /* ignore malformed data messages */
      }
    }

    room
      .on(RoomEvent.ParticipantConnected, update)
      .on(RoomEvent.ParticipantDisconnected, update)
      .on(RoomEvent.TrackSubscribed, update)
      .on(RoomEvent.TrackUnsubscribed, update)
      .on(RoomEvent.TrackMuted, update)
      .on(RoomEvent.TrackUnmuted, update)
      .on(RoomEvent.LocalTrackPublished, update)
      .on(RoomEvent.LocalTrackUnpublished, update)
      .on(RoomEvent.ActiveSpeakersChanged, update)
      .on(RoomEvent.DataReceived, onData)
      .on(RoomEvent.ConnectionStateChanged, (state) => setConnectionState(state))

    ;(async () => {
      try {
        const o = optsRef.current
        const { token } = await api.getToken(o.roomName, o.identity, o.name)
        await room.connect(LIVEKIT_URL, token)
        if (cancelled) {
          await room.disconnect()
          return
        }

        await room.localParticipant.setCameraEnabled(
          o.cameraOn,
          o.videoDeviceId ? { deviceId: o.videoDeviceId } : undefined,
        )
        await room.localParticipant.setMicrophoneEnabled(
          o.micOn,
          o.audioDeviceId ? { deviceId: o.audioDeviceId } : undefined,
        )

        roomRef.current = room
        rerender()
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to join the meeting')
        }
      }
    })()

    return () => {
      cancelled = true
      room.removeAllListeners()
      void room.disconnect()
      roomRef.current = null
    }
    // Connect exactly once for this room instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const room = roomRef.current
  const local = room?.localParticipant ?? null
  const remotes: RemoteParticipant[] = room
    ? Array.from(room.remoteParticipants.values())
    : []
  const participants: Participant[] = local ? [local, ...remotes] : remotes

  const toggleMic = async () => {
    if (!local) return
    await local.setMicrophoneEnabled(!local.isMicrophoneEnabled)
    rerender()
  }
  const toggleCamera = async () => {
    if (!local) return
    await local.setCameraEnabled(!local.isCameraEnabled)
    rerender()
  }
  const toggleScreenShare = async () => {
    if (!local) return
    await local.setScreenShareEnabled(!local.isScreenShareEnabled)
    rerender()
  }
  const leave = () => {
    void roomRef.current?.disconnect()
  }

  const broadcastRecording = (active: boolean, sessionId: string | null) => {
    const startedAt = active ? Date.now() : null
    // DataReceived doesn't fire for our own publishes, so update local state too.
    setRecording({ active, sessionId, startedAt })
    const lp = roomRef.current?.localParticipant
    if (!lp) return
    const payload = new TextEncoder().encode(
      JSON.stringify({ type: 'REC_STATE', active, sessionId, startedAt }),
    )
    void lp.publishData(payload, { reliable: true })
  }

  return {
    connectionState,
    error,
    participants,
    localParticipant: local,
    micOn: local?.isMicrophoneEnabled ?? false,
    cameraOn: local?.isCameraEnabled ?? false,
    screenSharing: local?.isScreenShareEnabled ?? false,
    toggleMic,
    toggleCamera,
    toggleScreenShare,
    leave,
    recording,
    broadcastRecording,
  }
}
