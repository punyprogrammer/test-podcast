import {
  EgressClient,
  EncodedFileOutput,
  EncodedFileType,
  S3Upload,
} from 'livekit-server-sdk'
import { config } from '../config'

const { httpUrl, apiKey, apiSecret } = config.livekit
const { bucket, region, egressEndpoint, accessKey, secretKey } = config.s3

export const egressClient = new EgressClient(httpUrl, apiKey, apiSecret)

/**
 * S3 upload target for Egress. Uses the *egress* endpoint (container-network
 * address for MinIO), NOT the host endpoint the app uses for presign/mux.
 */
function s3Upload(): { case: 's3'; value: S3Upload } {
  return {
    case: 's3',
    value: new S3Upload({
      accessKey,
      secret: secretKey,
      region,
      bucket,
      endpoint: egressEndpoint, // set for MinIO; harmless empty for AWS
      forcePathStyle: Boolean(egressEndpoint),
    }),
  }
}

export function rawPrefix(roomName: string, sessionId: string): string {
  return `raw/${roomName}/${sessionId}`
}

export function audioKey(roomName: string, sessionId: string): string {
  return `${rawPrefix(roomName, sessionId)}/mix.ogg`
}

/**
 * One video-only MP4 per participant camera track. The file is named by the
 * publisher's identity via the {publisher_identity} template.
 */
export function recordParticipantVideo(
  roomName: string,
  sessionId: string,
  videoTrackId: string,
) {
  const output = new EncodedFileOutput({
    fileType: EncodedFileType.MP4,
    filepath: `${rawPrefix(roomName, sessionId)}/{publisher_identity}.mp4`,
    output: s3Upload(),
  })
  return egressClient.startTrackCompositeEgress(roomName, output, { videoTrackId })
}

/** One server-mixed, audio-only OGG for the whole room (identical for everyone). */
export function recordRoomAudio(roomName: string, sessionId: string) {
  const output = new EncodedFileOutput({
    fileType: EncodedFileType.OGG,
    filepath: audioKey(roomName, sessionId),
    output: s3Upload(),
  })
  return egressClient.startRoomCompositeEgress(roomName, output, { audioOnly: true })
}

export async function stopEgress(egressId: string): Promise<void> {
  try {
    await egressClient.stopEgress(egressId)
  } catch (err) {
    // Already stopped/ended is fine — log and continue stopping the rest.
    console.warn(
      `[eagle-meet] stopEgress(${egressId}) failed:`,
      err instanceof Error ? err.message : err,
    )
  }
}
