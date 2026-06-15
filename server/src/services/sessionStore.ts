/**
 * In-memory recording-session registry. One session = one Record→Stop cycle,
 * holding the audio egress + N per-participant video egresses and, once muxed,
 * the final S3 keys. Swap for a DB later (Phase 3) behind this interface.
 */
export type SessionStatus = 'recording' | 'processing' | 'done'

export interface RecordingSession {
  sessionId: string
  /** Meeting code == LiveKit room name. */
  code: string
  startedAt: number
  status: SessionStatus
  /** The room audio-only egress id. */
  audioEgressId: string | null
  /** Every egress id belonging to this session (audio + per-participant video). */
  egressIds: Set<string>
  /** Egress ids not yet ended. Finalize when this is empty *and* stop was requested. */
  pending: Set<string>
  /** Resolved S3 key of the mixed audio (from the egress result). */
  audioKey: string | null
  /** When the audio (mix) egress started recording — ns epoch, for A/V alignment. */
  audioStartedAt: bigint | null
  /**
   * Each participant's raw video, with the ns-epoch start time of its egress.
   * The start delta vs the audio egress is the amount the video is black-padded
   * at the front, so every clip sits on the same (full mix) timeline and comes
   * out the same length (videos start later, esp. join-mid-recording).
   */
  videoFiles: { key: string; startedAt: bigint }[]
  /** Final muxed S3 keys (video + shared audio). */
  finalKeys: string[]
  /** Set once the user hits Stop, so early-ending video egresses don't finalize. */
  stopRequested: boolean
}

const byId = new Map<string, RecordingSession>()

export const sessionStore = {
  create(sessionId: string, code: string): RecordingSession {
    const session: RecordingSession = {
      sessionId,
      code,
      startedAt: Date.now(),
      status: 'recording',
      audioEgressId: null,
      egressIds: new Set(),
      pending: new Set(),
      audioKey: null,
      audioStartedAt: null,
      videoFiles: [],
      finalKeys: [],
      stopRequested: false,
    }
    byId.set(sessionId, session)
    return session
  },

  get(sessionId: string): RecordingSession | undefined {
    return byId.get(sessionId)
  },

  /** Register a new egress on a session (start time, or join mid-recording). */
  addEgress(sessionId: string, egressId: string, kind: 'audio' | 'video'): void {
    const s = byId.get(sessionId)
    if (!s) return
    s.egressIds.add(egressId)
    s.pending.add(egressId)
    if (kind === 'audio') s.audioEgressId = egressId
  },

  findByEgressId(egressId: string): RecordingSession | undefined {
    for (const s of byId.values()) if (s.egressIds.has(egressId)) return s
    return undefined
  },

  /** All sessions for a meeting code, newest first. */
  listByCode(code: string): RecordingSession[] {
    return [...byId.values()]
      .filter((s) => s.code === code)
      .sort((a, b) => b.startedAt - a.startedAt)
  },
}
