import { basename } from 'node:path'
import { customAlphabet } from 'nanoid'
import { EgressStatus, TrackSource, TrackType } from 'livekit-server-sdk'
import type { EgressInfo, TrackInfo } from 'livekit-server-sdk'
import { roomService } from './livekit'
import { recordParticipantVideo, recordRoomAudio, stopEgress } from './egress'
import { sessionStore, type RecordingSession } from './sessionStore'
import { finalize } from './mux'
import { presignGet } from './s3'

const newSessionId = customAlphabet('0123456789abcdefghijklmnopqrstuvwxyz', 12)

// Guards against concurrent finalize runs when several egress_ended webhooks
// land at once after Stop.
const finalizing = new Set<string>()

/** Start a recording session: one mixed-audio egress + one video egress per camera. */
export async function startRecording(code: string): Promise<string> {
  const sessionId = newSessionId()
  sessionStore.create(sessionId, code)

  // 1) mixed audio for the whole room
  const audio = await recordRoomAudio(code, sessionId)
  sessionStore.addEgress(sessionId, audio.egressId, 'audio')

  // 2) one video egress per participant camera
  const participants = await roomService.listParticipants(code)
  for (const p of participants) {
    const cam = p.tracks.find(
      (t) => t.source === TrackSource.CAMERA && t.type === TrackType.VIDEO,
    )
    if (cam) {
      const v = await recordParticipantVideo(code, sessionId, cam.sid)
      sessionStore.addEgress(sessionId, v.egressId, 'video')
    }
  }

  return sessionId
}

/** Stop every egress for the session; muxing runs as egress_ended webhooks arrive. */
export async function stopRecording(sessionId: string): Promise<void> {
  const session = sessionStore.get(sessionId)
  if (!session) throw new Error('unknown recording session')
  session.stopRequested = true
  session.status = 'processing'

  for (const egressId of session.egressIds) await stopEgress(egressId)
  // If every egress already ended (e.g. all left), finalize right away.
  await maybeFinalize(session)
}

/** Webhook: a participant published a camera mid-recording → record them too. */
export async function onTrackPublished(
  roomName: string,
  track: TrackInfo | undefined,
): Promise<void> {
  if (!track || track.source !== TrackSource.CAMERA || track.type !== TrackType.VIDEO) return
  const active = sessionStore.listByCode(roomName).filter((s) => s.status === 'recording')
  for (const session of active) {
    const v = await recordParticipantVideo(roomName, session.sessionId, track.sid)
    sessionStore.addEgress(session.sessionId, v.egressId, 'video')
  }
}

/** Webhook: an egress finished → capture its output key, then maybe finalize. */
export async function onEgressEnded(egress: EgressInfo | undefined): Promise<void> {
  if (!egress) return
  const session = sessionStore.findByEgressId(egress.egressId)
  if (!session) return

  // Only trust output keys from egresses that actually completed the upload.
  // Failed/aborted ones (e.g. a participant who left before any frame) are
  // dropped so they don't break the mux step.
  if (egress.status === EgressStatus.EGRESS_COMPLETE) {
    for (const file of egress.fileResults ?? []) {
      const key = file.filename
      if (!key) continue
      if (egress.egressId === session.audioEgressId) {
        session.audioKey = key
        session.audioStartedAt = egress.startedAt
      } else {
        session.videoFiles.push({ key, startedAt: egress.startedAt })
      }
    }
  } else {
    console.warn(
      `[eagle-meet] egress ${egress.egressId} ended with status ${egress.status} (no file)`,
    )
  }
  session.pending.delete(egress.egressId)

  await maybeFinalize(session)
}

async function maybeFinalize(session: RecordingSession): Promise<void> {
  if (!session.stopRequested || session.pending.size > 0) return
  if (session.status === 'done' || finalizing.has(session.sessionId)) return

  finalizing.add(session.sessionId)
  try {
    if (session.audioKey && session.audioStartedAt !== null) {
      const audioKey = session.audioKey
      const audioStart = session.audioStartedAt
      const durations: { key: string; dur: number }[] = []
      for (const video of session.videoFiles) {
        // Final recordings live at <meeting_id>/<session>/<identity>.mp4 — drop
        // the `raw/` prefix so each meeting gets a top-level folder in the bucket.
        // (raw = `raw/<meeting_id>/<session>/...`, the mux input, kept separate.)
        const outKey = video.key.replace(/^raw\//, '')
        // Seconds the video egress started after the audio (mix) egress. The
        // mux black-pads the video front by this much so every participant's
        // clip sits on the same (full mix) timeline and comes out the same length.
        const videoDelaySec = Math.max(0, Number(video.startedAt - audioStart) / 1e9)
        try {
          const dur = await finalize({ videoKey: video.key, audioKey, outKey, videoDelaySec })
          session.finalKeys.push(outKey)
          durations.push({ key: outKey, dur })
        } catch (err) {
          // One bad file shouldn't sink the rest of the session.
          console.error(`[eagle-meet] mux failed for ${video.key}:`, err)
        }
      }
      assertEqualDurations(session.sessionId, durations)
    } else {
      console.warn(`[eagle-meet] session ${session.sessionId} has no mixed audio; skipping mux`)
    }
    session.status = 'done'
  } finally {
    finalizing.delete(session.sessionId)
  }
}

/**
 * Post-mux sanity check: every participant's final clip should be the same
 * length (the mix length). Logs the per-file durations and warns if any drift
 * past ~0.5s, which would mean the timeline padding didn't line up.
 */
function assertEqualDurations(sessionId: string, files: { key: string; dur: number }[]): void {
  if (files.length === 0) return
  const list = files.map((f) => `${f.key}=${f.dur.toFixed(2)}s`).join(', ')
  const min = Math.min(...files.map((f) => f.dur))
  const max = Math.max(...files.map((f) => f.dur))
  const spread = max - min
  if (spread > 0.5) {
    console.warn(
      `[eagle-meet] session ${sessionId} final durations differ by ${spread.toFixed(2)}s — ${list}`,
    )
  } else {
    console.log(
      `[eagle-meet] session ${sessionId} final durations match (±${spread.toFixed(2)}s) — ${list}`,
    )
  }
}

export interface RecordingFile {
  identity: string
  url: string
}
export interface RecordingSessionView {
  sessionId: string
  status: RecordingSession['status']
  startedAt: number
  files: RecordingFile[]
}

/** Sessions for a meeting code with presigned GET URLs for the final files. */
export async function listRecordings(code: string): Promise<RecordingSessionView[]> {
  return Promise.all(
    sessionStore.listByCode(code).map(async (s) => ({
      sessionId: s.sessionId,
      status: s.status,
      startedAt: s.startedAt,
      files: await Promise.all(
        s.finalKeys.map(async (key) => ({
          identity: basename(key).replace(/\.mp4$/, ''),
          url: await presignGet(key),
        })),
      ),
    })),
  )
}
