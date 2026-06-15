import { Readable } from 'node:stream'
import {
  S3Client,
  CreateBucketCommand,
  HeadBucketCommand,
  GetObjectCommand,
  PutObjectCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { config } from '../config'

const { bucket, region, endpoint, accessKey, secretKey } = config.s3

export const s3 = new S3Client({
  region,
  endpoint,
  // MinIO needs path-style addressing; harmless to set when an endpoint is given.
  forcePathStyle: Boolean(endpoint),
  credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
})

export const S3_BUCKET = bucket

/** Create the recordings bucket if it doesn't exist (idempotent). */
export async function ensureBucket(): Promise<void> {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }))
  } catch {
    try {
      await s3.send(new CreateBucketCommand({ Bucket: bucket }))
      console.log(`[eagle-meet] created S3 bucket "${bucket}"`)
    } catch (err) {
      console.warn(
        `[eagle-meet] could not ensure bucket "${bucket}":`,
        err instanceof Error ? err.message : err,
      )
    }
  }
}

/** Presigned GET URL the browser can use to download a final file. */
export function presignGet(key: string, expiresIn = 3600): Promise<string> {
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn })
}

/** Download an object to a Buffer (used by the mux worker). */
export async function getObjectBuffer(key: string): Promise<Buffer> {
  const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }))
  const body = res.Body as Readable
  const chunks: Buffer[] = []
  for await (const chunk of body) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks)
}

/** Upload a Buffer to a key. */
export async function putObject(key: string, body: Buffer, contentType: string): Promise<void> {
  await s3.send(
    new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }),
  )
}

/** List object keys under a prefix. */
export async function listKeys(prefix: string): Promise<string[]> {
  const keys: string[] = []
  let token: string | undefined
  do {
    const res = await s3.send(
      new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }),
    )
    for (const obj of res.Contents ?? []) if (obj.Key) keys.push(obj.Key)
    token = res.IsTruncated ? res.NextContinuationToken : undefined
  } while (token)
  return keys
}
