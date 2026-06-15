import { createServer } from 'node:http'
import express from 'express'
import cors from 'cors'
import { config, isAllowedOrigin } from './config'
import meetingsRouter from './routes/meetings'
import tokenRouter from './routes/token'
import recordingsRouter from './routes/recordings'
import livekitWebhook from './webhooks/livekit'
import { initSockets } from './sockets'
import { ensureBucket } from './services/s3'

const app = express()
app.use(
  cors({
    origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
  }),
)

// Webhook is mounted BEFORE express.json so it can read the raw, signed body.
app.use('/webhook/livekit', livekitWebhook)

app.use(express.json())

app.get('/health', (_req, res) => {
  res.json({ ok: true })
})

app.use('/api/meetings', meetingsRouter)
app.use('/api/token', tokenRouter)
app.use('/api/recordings', recordingsRouter)

const server = createServer(app)
initSockets(server)

void ensureBucket()

server.listen(config.port, () => {
  console.log(`[eagle-meet] API listening on http://localhost:${config.port}`)
  console.log(`[eagle-meet] LiveKit URL: ${config.livekit.url}`)
})
