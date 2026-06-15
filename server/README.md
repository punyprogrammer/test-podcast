# Eagle Meet — Server (Phases 1–2)

Express API for tokens + meeting registry + server-side recording, plus local
LiveKit/Egress/MinIO infra. See [../docs/RECORDING_ARCHITECTURE.md](../docs/RECORDING_ARCHITECTURE.md).

## Run

```bash
cd server
cp .env.example .env          # dev defaults already match docker-compose
docker compose up -d          # LiveKit (:7880) + Redis + Egress + MinIO (:9100/:9101)
npm install
npm run dev                   # API on :8787
```

Then start the frontend from `client/`: `cd client && npm run dev` (Vite on :5173) — or
just `./dev.sh` from the repo root to launch everything at once. The `createbucket` one-shot creates the
`eagle-meet-recordings` bucket automatically; the MinIO console is at http://localhost:9101
(minioadmin / minioadmin).

## Endpoints

| Method | Path | Body → Response |
|--------|------|-----------------|
| GET  | `/health` | `{ ok }` |
| POST | `/api/meetings` | `{ hostName }` → `{ code, url, roomName, hostToken }` |
| GET  | `/api/meetings/:code` | → `{ exists, roomName }` |
| POST | `/api/token` | `{ roomName, identity, name }` → `{ token, url }` |
| POST | `/api/recordings/start` | `{ roomName }` → `{ sessionId }` |
| POST | `/api/recordings/stop` | `{ sessionId }` → `{ ok }` |
| GET  | `/api/recordings/:code` | → `{ sessions: [{ sessionId, status, startedAt, files: [{ identity, url }] }] }` |
| POST | `/webhook/livekit` | LiveKit egress/track lifecycle events (raw, signed) |

## Recording pipeline (req 6)

`Start` → one room **audio-only** egress (server-mixed `mix.ogg`) + one **video-only**
track-composite egress per participant camera → S3 `raw/<room>/<session>/`. A participant
who turns their camera on mid-recording is picked up via the `track_published` webhook.
`Stop` stops every egress; as each `egress_ended` arrives the mux worker (`services/mux.ts`,
bundled `ffmpeg-static`) places each participant video on the shared mix timeline
(black-padded front/tail so every clip is the same length) and attaches the mixed audio
→ S3 `<meeting_id>/<session>/<identity>.mp4`. The Recordings panel lists finals via
presigned GET URLs.

## Notes

- `livekit.yaml`, `egress.yaml`, and `server/.env` share the dev key pair `devkey:secret`.
- Webhooks reach the host API via `host.docker.internal:8787` (configured in `livekit.yaml`).
- MinIO is on host **9100/9101** (9000/9001 were occupied on this host); egress still uses
  the internal `minio:9000`. Only `S3_ENDPOINT` changed.
- Stores are in-memory (dev only) → DB in Phase 3.
- Verified end to end against MinIO: raw upload → ffmpeg mux → final upload → presigned
  download yields an MP4 with both video and audio streams. Live Egress capture needs real
  browser participants publishing tracks.
