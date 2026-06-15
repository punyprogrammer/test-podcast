import { Router } from 'express'
import { config } from '../config'
import { createToken } from '../services/livekit'

const router = Router()

// POST /api/token  { roomName, identity, name } -> { token, url }
//
// Intentionally does not require the meeting to exist in the registry: LiveKit
// creates the room on first join, so shared links keep working across server
// restarts (the in-memory registry is dev-only).
router.post('/', async (req, res) => {
  const roomName = String(req.body?.roomName ?? '').trim()
  const identity = String(req.body?.identity ?? '').trim()
  const name = String(req.body?.name ?? '').trim() || identity

  if (!roomName || !identity) {
    res.status(400).json({ error: 'roomName and identity are required' })
    return
  }

  const token = await createToken(roomName, identity, name)
  res.json({ token, url: config.livekit.url })
})

export default router
