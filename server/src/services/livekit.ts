import { AccessToken, RoomServiceClient } from 'livekit-server-sdk'
import { config } from '../config'

const { apiKey, apiSecret, httpUrl } = config.livekit

/** Server-side room admin (list participants/tracks, etc.). Used in Phase 2. */
export const roomService = new RoomServiceClient(httpUrl, apiKey, apiSecret)

/**
 * Mint a join token for a participant. Signed with the API secret, so this
 * must only ever happen server-side.
 */
export async function createToken(
  roomName: string,
  identity: string,
  name: string,
): Promise<string> {
  const at = new AccessToken(apiKey, apiSecret, { identity, name })
  at.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  })
  return at.toJwt()
}
