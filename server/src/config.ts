import 'dotenv/config'

/**
 * Central runtime config, read from environment (server/.env).
 * S3 block is unused until Phase 2 (Egress → S3) but parsed here so the
 * shape is stable.
 */
export const config = {
  port: Number(process.env.PORT ?? 8787),
  webOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:5173',

  livekit: {
    /** ws URL handed to the browser client. */
    url: process.env.LIVEKIT_URL ?? 'ws://localhost:7880',
    /** http URL used by server-side SDK clients. */
    httpUrl: process.env.LIVEKIT_HTTP_URL ?? 'http://localhost:7880',
    apiKey: process.env.LIVEKIT_API_KEY ?? 'devkey',
    apiSecret: process.env.LIVEKIT_API_SECRET ?? 'secret',
  },

  s3: {
    bucket: process.env.S3_BUCKET ?? 'eagle-meet-recordings',
    region: process.env.S3_REGION ?? 'us-east-1',
    /** Host-facing endpoint: used by the app for presign + mux read/write. */
    endpoint: process.env.S3_ENDPOINT,
    /**
     * Endpoint Egress uploads to. Egress runs inside docker, so it must reach
     * MinIO at the container address (minio:9000), not the host port. Falls
     * back to the host endpoint for real AWS (where both are the same / empty).
     */
    egressEndpoint: process.env.S3_EGRESS_ENDPOINT ?? process.env.S3_ENDPOINT,
    accessKey: process.env.S3_ACCESS_KEY ?? 'minioadmin',
    secretKey: process.env.S3_SECRET_KEY ?? 'minioadmin',
  },
}

/**
 * CORS origin check. Allows the configured WEB_ORIGIN plus any localhost /
 * 127.0.0.1 port, since Vite hops to 5174+ when 5173 is taken during dev.
 */
export function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true // non-browser clients (curl, server-to-server)
  if (origin === config.webOrigin) return true
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
}
