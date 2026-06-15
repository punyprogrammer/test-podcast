import { Router } from 'express'
import { startRecording, stopRecording, listRecordings } from '../services/recording'

const router = Router()

// POST /api/recordings/start  { roomName } -> { sessionId }
router.post('/start', async (req, res) => {
  const roomName = String(req.body?.roomName ?? '').trim()
  if (!roomName) {
    res.status(400).json({ error: 'roomName is required' })
    return
  }
  try {
    const sessionId = await startRecording(roomName)
    res.json({ sessionId })
  } catch (err) {
    console.error('[eagle-meet] start recording failed:', err)
    res.status(500).json({ error: 'failed to start recording' })
  }
})

// POST /api/recordings/stop  { sessionId } -> { ok }
router.post('/stop', async (req, res) => {
  const sessionId = String(req.body?.sessionId ?? '').trim()
  if (!sessionId) {
    res.status(400).json({ error: 'sessionId is required' })
    return
  }
  try {
    await stopRecording(sessionId)
    res.json({ ok: true })
  } catch (err) {
    console.error('[eagle-meet] stop recording failed:', err)
    res.status(500).json({ error: 'failed to stop recording' })
  }
})

// GET /api/recordings/:code -> { sessions: [{ sessionId, status, startedAt, files: [{ identity, url }] }] }
router.get('/:code', async (req, res) => {
  try {
    const sessions = await listRecordings(req.params.code)
    res.json({ sessions })
  } catch (err) {
    console.error('[eagle-meet] list recordings failed:', err)
    res.status(500).json({ error: 'failed to list recordings' })
  }
})

export default router
