import type { Server as HttpServer } from 'node:http'
import { Server as SocketServer } from 'socket.io'
import { isAllowedOrigin } from '../config'

/**
 * Socket.IO stub. Recording sync rides the LiveKit data channel (see the
 * architecture doc), so sockets aren't needed yet — this is reserved for
 * future non-media events (lobby presence, knock-to-enter).
 */
export function initSockets(server: HttpServer): SocketServer {
  const io = new SocketServer(server, {
    cors: {
      origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
    },
  })

  io.on('connection', (socket) => {
    socket.on('disconnect', () => {
      /* no-op for now */
    })
  })

  return io
}
