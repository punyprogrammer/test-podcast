import { Router, raw } from 'express'
import { WebhookReceiver } from 'livekit-server-sdk'
import { config } from '../config'
import { onEgressEnded, onTrackPublished } from '../services/recording'

const receiver = new WebhookReceiver(config.livekit.apiKey, config.livekit.apiSecret)

const router = Router()

// POST /webhook/livekit — LiveKit posts room/egress lifecycle events here.
// Body must be the raw payload so the signature can be verified.
router.post('/', raw({ type: '*/*' }), async (req, res) => {
  try {
    const event = await receiver.receive(req.body.toString(), req.get('Authorization'))

    switch (event.event) {
      case 'track_published':
        await onTrackPublished(event.room?.name ?? '', event.track)
        break
      case 'egress_ended':
        await onEgressEnded(event.egressInfo)
        break
      default:
        break
    }

    res.status(200).send('ok')
  } catch (err) {
    console.error('[eagle-meet] webhook error:', err)
    res.status(200).send('ok') // ack anyway so LiveKit doesn't retry-storm
  }
})

export default router
