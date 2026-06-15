import { Router } from 'express'
import { customAlphabet } from 'nanoid'
import { config } from '../config'
import { meetingStore } from '../services/meetingStore'
import { createToken } from '../services/livekit'

const lower = customAlphabet('abcdefghijklmnopqrstuvwxyz', 1)
const gen = (n: number) => customAlphabet('abcdefghijklmnopqrstuvwxyz', n)()
/** "abc-defg-hij" style code. */
function generateCode(): string {
  return `${gen(3)}-${gen(4)}-${gen(3)}`
}

/** A LiveKit identity must be unique per room; derive a readable, unique one. */
function makeIdentity(name: string): string {
  const slug =
    name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 20) || 'user'
  const suffix = Array.from({ length: 6 }, () => lower()).join('')
  return `${slug}-${suffix}`
}

const router = Router()

// POST /api/meetings  { hostName } -> { code, url, roomName, hostToken }
router.post('/', async (req, res) => {
  const hostName = String(req.body?.hostName ?? '').trim() || 'Host'

  let code = generateCode()
  while (meetingStore.has(code)) code = generateCode()
  const roomName = code

  meetingStore.create({ code, roomName, hostName, createdAt: Date.now() })

  const hostToken = await createToken(roomName, makeIdentity(hostName), hostName)
  res.json({
    code,
    url: `${config.webOrigin}/meeting/${code}`,
    roomName,
    hostToken,
  })
})

// GET /api/meetings/:code -> { exists, roomName }
router.get('/:code', (req, res) => {
  const meeting = meetingStore.get(req.params.code)
  res.json({ exists: Boolean(meeting), roomName: meeting?.roomName ?? req.params.code })
})

export default router
