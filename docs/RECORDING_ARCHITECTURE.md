# Eagle Meet — Architecture & Implementation Plan

LiveKit video conferencing with **server-side recording via LiveKit Egress**, producing **per-user video + combined audio**, uploaded to **S3**.

**Final, committed approach** (supersedes earlier drafts):
- **Streaming:** LiveKit SFU.
- **Recording:** LiveKit **Egress** (server-side) — *not* browser `MediaRecorder`.
- **Storage:** **S3** (Egress writes raw files directly to S3; a backend mux step writes the finals back to S3). Local dev uses **MinIO** (S3-compatible) so everything runs offline.
- **Download:** via **presigned S3 GET** URLs from the backend.

Code samples show the shape of each piece, not the final implementation. SDK calls target **`livekit-server-sdk` v2**.

---

## 1. Goals

| # | Requirement | How it's solved |
|---|-------------|-----------------|
| 1 | Create a meeting → unique URL | Backend `POST /api/meetings` + `/meeting/:code` route |
| 2 | Pre-join: pick mic/camera, grant permissions | Lobby using `getUserMedia` + `enumerateDevices` |
| 3 | Open shared link → join `/meeting/:code` with A/V perms + mic select | Room route + LiveKit `Room.connect` |
| 4 | Streaming via LiveKit; record; upload to S3 | LiveKit SFU + **Egress → S3** |
| 5 | A **Record** button; recording ends up downloadable | Host triggers Egress; finals in S3; **presigned GET** to download |
| 6 | **N users → N videos.** Each video = that user's webcam, audio = mix of *all* users | Per-participant **video Egress** + one **room audio-only Egress** + **ffmpeg mux** → S3 |
| 7 | Backend / sockets? | **Yes** (tokens + Egress control + S3). Record-sync over LiveKit data channel; Socket.IO optional |

> Note on req 5: the original "record then download to disk" is now "record → S3 → download via presigned link." Same user outcome (a file they can save), but recording is server-side and durable.

---

## 2. The core requirement (#6) — per-user video, combined audio

> 3 users (U1, U2, U3) → on **Record**, 3 video files are produced.
> Each file shows **only that user's camera**; the **audio is identical in all three** — the server-mixed audio of U1 + U2 + U3.

No single Egress type emits "one participant's video + everyone's mixed audio," so we compose two Egress jobs and mux:

```
 Per participant camera  ──►  Track-composite Egress (video-only)  ──►  S3: raw/<code>/<session>/U1.mp4, U2.mp4, U3.mp4
 Whole-room audio        ──►  Room-composite Egress (audio-only)   ──►  S3: raw/<code>/<session>/mix.ogg
                                                  │
        backend mux worker (ffmpeg), on egress_ended webhook:
        for each Ux.mp4:  ffmpeg -i Ux.mp4 -i mix.ogg -map 0:v -map 1:a -c:v copy -shortest  final/Ux.mp4
                                                  │
                                                  ▼
                              S3: <meeting_id>/<session>/U1.mp4, U2.mp4, U3.mp4   (identical combined audio)
```

- **Per-participant video** = `startTrackCompositeEgress` with only a `videoTrackId` (no audio) → a clean video-only container per camera.
- **Combined audio** = `startRoomCompositeEgress` with `audioOnly: true` → one true **server-mixed** audio file, identical for everyone (this is what makes the audio sample-identical across all videos — the win over client-side mixing).
- **Mux** = ffmpeg copies each video stream and attaches the shared mixed audio. `-c:v copy` means no re-encode (fast); `-shortest` aligns lengths.
- **Direct-to-S3:** Egress uploads raw files straight to S3; the mux worker reads raw via presigned URLs and writes finals back to S3 — raw media never sits on the app server.

```ts
// services/egress.ts (sketch — livekit-server-sdk v2)
import {
  EgressClient, EncodedFileOutput, EncodedFileType, S3Upload,
} from 'livekit-server-sdk'

const egress = new EgressClient(LIVEKIT_HTTP_URL, API_KEY, API_SECRET)
const s3 = () => ({ case: 's3' as const, value: new S3Upload({
  accessKey: S3_KEY, secret: S3_SECRET, region: S3_REGION, bucket: S3_BUCKET,
  endpoint: S3_ENDPOINT, // set for MinIO; omit for real AWS
  forcePathStyle: true,  // MinIO
}) })

// one video-only file per participant camera track
async function recordParticipantVideo(roomName: string, sessionId: string, videoTrackId: string) {
  const out = new EncodedFileOutput({
    fileType: EncodedFileType.MP4,
    filepath: `raw/${roomName}/${sessionId}/{publisher_identity}.mp4`,
    output: s3(),
  })
  return egress.startTrackCompositeEgress(roomName, out, { videoTrackId })
}

// one mixed-audio file for the whole room
async function recordRoomAudio(roomName: string, sessionId: string) {
  const out = new EncodedFileOutput({
    fileType: EncodedFileType.OGG,
    filepath: `raw/${roomName}/${sessionId}/mix.ogg`,
    output: s3(),
  })
  return egress.startRoomCompositeEgress(roomName, out, { audioOnly: true })
}
```

**Lifecycle details to handle:**
- **Who's in the room:** on start, query participants/track IDs with `RoomServiceClient.listParticipants` to find each camera `videoTrackId`.
- **Join mid-recording:** when a new participant publishes a camera (LiveKit `track_published` webhook or app signal), start a video Egress for them too. Their file is shorter — `-shortest` (or pad) handles alignment in the mux.
- **Leave mid-recording:** that participant's video Egress ends on unpublish; their file still muxes against the full mix.
- **Stop:** stop every Egress ID tracked for the session; wait for all `egress_ended` webhooks before muxing.

---

## 3. Do we need a backend? — Yes

| Need | Why server-side | Component |
|------|-----------------|-----------|
| **LiveKit tokens** | JWTs signed with the API **secret** — can never ship to the browser | `POST /api/token` |
| **Egress control** | `EgressClient` uses the API secret; S3 creds live server-side | `POST /api/recordings/start\|stop` |
| **Mux + finalize** | ffmpeg job triggered by Egress webhooks | `POST /webhook/livekit` + worker |
| **Recordings list / download** | Presigned S3 GET URLs | `GET /api/recordings/:code` |
| **Meeting registry** | Map `nzu-ahof-ymb` → room, host, etc. | `POST/GET /api/meetings` |
| **Record-sync UI** *(optional infra)* | Tell every client "recording started" for the indicator | **LiveKit data channel** (preferred) or Socket.IO |

### Sockets vs LiveKit data channels
Recording itself is server-side now, so clients don't need sockets to *do* anything. To light up the **recording indicator** on every screen, the host broadcasts a tiny message — easiest over the **LiveKit data channel** (everyone's already in the room), no separate socket server. **Socket.IO stays stubbed** for future non-media events (lobby presence, knock-to-enter).

```ts
// recording indicator sync — no socket server required
room.localParticipant.publishData(
  new TextEncoder().encode(JSON.stringify({ type: 'REC_STATE', active: true, sessionId })),
  { reliable: true },
)
room.on(RoomEvent.DataReceived, (p) => {
  const m = JSON.parse(new TextDecoder().decode(p))
  if (m.type === 'REC_STATE') setRecording(m.active) // red dot + timer for all
})
```

---

## 4. System architecture

```
┌──────────────────────────────────────────────────────────────────────────┐
│                                Browser (React)                             │
│  Home → New meeting → Lobby (device select + permissions) → Room           │
│   • livekit-client: publish cam/mic, subscribe to peers                    │
│   • Record button → REST → backend starts Egress                           │
│   • data channel: REC_STATE (indicator only)                               │
└───────────┬──────────────────────────────┬────────────────────────────────┘
            │ REST (token, meetings, rec)   │ WebRTC media
            ▼                               ▼
┌────────────────────────┐      ┌────────────────────────┐
│  App backend (Node)    │      │   LiveKit server (SFU)  │
│  Express + livekit-sdk  │◄───►│   ws://localhost:7880   │
│  • /api/token          │ mint │   relays all tracks     │
│  • /api/meetings       │ token│            │            │
│  • /api/recordings/*   │──────┼──► EgressClient (start/stop)
│  • /webhook/livekit ◄──┼──────┼──── egress_ended        │
│  • ffmpeg mux worker   │      └─────────────┬───────────┘
│  • Socket.IO (stub)    │                    │ Egress service
└──────────┬─────────────┘                    │ (Chrome+ffmpeg)
           │ read raw (presigned) /            ▼  writes raw mp4/ogg
           │ write final, list, download   ┌──────────────┐
           └──────────────────────────────►│  S3 / MinIO  │
                                           │  raw/ final/ │
                                           └──────────────┘
```

### Technology stack

**Frontend** (existing Vite + React 19 + TS + Zustand + Tailwind)
- `livekit-client` — join, publish/subscribe, data channel
- `@livekit/components-react` *(optional)* — `PreJoin`/device selectors; or keep Eagle-styled UI using its hooks
- Browser APIs: `getUserMedia`, `enumerateDevices`, `permissions`

**Backend** — `server/` (new)
- **Node + Express** — REST API + webhook
- **`livekit-server-sdk` v2** — `AccessToken`, `RoomServiceClient`, **`EgressClient`**
- **`@aws-sdk/client-s3`** + `s3-request-presigner` — list + presigned GET/PUT
- **ffmpeg** (`fluent-ffmpeg` or child process) — mux mixed audio into each video
- **Socket.IO** — optional, stubbed
- In-memory `Map` for meetings + recording sessions now → DB later

**Media + storage infra (local, via Docker Compose)**
- **LiveKit server** (`livekit/livekit-server`) — SFU on `:7880`
- **Redis** — required for Egress ↔ LiveKit coordination
- **LiveKit Egress** (`livekit/egress`) — runs headless Chrome + ffmpeg, writes to S3
- **MinIO** (`minio/minio`) — S3-compatible storage on `:9000` for fully-offline dev (swap endpoint/creds for real AWS S3 in prod)

---

## 5. Frontend flows

### 5.1 Create meeting (req 1)
`New meeting` → `POST /api/meetings { hostName }` → `{ code, url, roomName, hostToken }`. Show link + copy (UI exists) → **Join now** → `/meeting/:code`.

### 5.2 Lobby / pre-join (req 2 & 3)
1. **Request permission** — `getUserMedia({ video: true, audio: true })` triggers the prompt; track state via `navigator.permissions.query`.
2. **Enumerate** — `enumerateDevices()` (labels appear only *after* permission → request first).
3. **Pickers** — Camera + Microphone (optional Speaker via `setSinkId`); store `videoDeviceId`/`audioDeviceId` in `useMeetingStore`.
4. **Preview** — attach local track to a `<video>`; re-acquire on device change.
5. **Denied UX** — instructions to re-enable in site settings + "Try again".
6. **Join** — pass chosen `deviceId`s into LiveKit.

### 5.3 Room (req 3 & 4)
1. `POST /api/token { roomName, identity, name }` → token.
2. `room.connect(LIVEKIT_URL, token)`.
3. Publish camera + mic via `createLocalTracks({ audio: { deviceId }, video: { deviceId } })`.
4. Render remote tiles from `TrackSubscribed`/`ParticipantConnected` into the existing grid.
5. ControlBar toggles → `setMicrophoneEnabled` / `setCameraEnabled` / `setScreenShareEnabled`; **Leave** → `disconnect()`.

### 5.4 Recording (req 5 & 6) — server-side
- **Record** (host) → `POST /api/recordings/start { roomName }`. Backend starts per-participant video Egress + room audio-only Egress, returns `{ sessionId }`. Host broadcasts `REC_STATE active:true` over the data channel → red dot + timer for everyone.
- **Stop** → `POST /api/recordings/stop { sessionId }` → backend stops all Egress for the session; broadcasts `REC_STATE active:false`.
- **After processing** (egress_ended → mux → finals in S3), a **Recordings** panel lists files via `GET /api/recordings/:code` (presigned GET URLs) → user downloads (req 5).

---

## 6. Backend design (`server/`)

```
server/
  src/
    index.ts            # express + socket.io bootstrap
    config.ts           # LIVEKIT_*, S3_*, PORT, WEB_ORIGIN
    routes/
      meetings.ts       # POST /api/meetings, GET /api/meetings/:code
      token.ts          # POST /api/token
      recordings.ts     # start/stop egress, GET list (presigned)
    services/
      livekit.ts        # AccessToken, RoomServiceClient
      egress.ts         # EgressClient: per-track video + room audio
      mux.ts            # ffmpeg: mix.ogg → each video → final/ → S3
      s3.ts             # @aws-sdk/client-s3: list, presigned GET/PUT
      sessionStore.ts   # Map<sessionId, { egressIds, roomName, files }>
      meetingStore.ts   # Map<code, Meeting>
    webhooks/
      livekit.ts        # egress_ended → when all done, run mux.finalize()
    sockets/index.ts    # Socket.IO stub
  docker-compose.yml    # livekit + redis + egress + minio
  .env.example
```

### REST API

| Method | Path | Body → Response |
|--------|------|-----------------|
| `POST` | `/api/meetings` | `{ hostName }` → `{ code, url, roomName, hostToken }` |
| `GET` | `/api/meetings/:code` | → `{ exists, roomName }` |
| `POST` | `/api/token` | `{ roomName, identity, name }` → `{ token }` |
| `POST` | `/api/recordings/start` | `{ roomName }` → `{ sessionId }` |
| `POST` | `/api/recordings/stop` | `{ sessionId }` → `{ ok }` |
| `GET` | `/api/recordings/:code` | → `{ sessions: [{ sessionId, files: [{ identity, url }] }] }` (presigned GET) |
| `POST` | `/webhook/livekit` | LiveKit egress/room events |

### Token minting

```ts
// services/livekit.ts
import { AccessToken } from 'livekit-server-sdk'

export async function createToken(roomName: string, identity: string, name: string) {
  const at = new AccessToken(API_KEY, API_SECRET, { identity, name })
  at.addGrant({ roomJoin: true, room: roomName, canPublish: true, canSubscribe: true, canPublishData: true })
  return at.toJwt()
}
```

### Recording start (orchestration)

```ts
// routes/recordings.ts  (sketch)
router.post('/start', async (req, res) => {
  const { roomName } = req.body
  const sessionId = nanoid()

  // 1) mixed audio for the whole room
  const audioEgress = await recordRoomAudio(roomName, sessionId)

  // 2) one video egress per participant camera
  const parts = await roomService.listParticipants(roomName)
  const videoEgresses = []
  for (const p of parts) {
    const cam = p.tracks.find((t) => t.source === TrackSource.CAMERA && t.type === TrackType.VIDEO)
    if (cam) videoEgresses.push(await recordParticipantVideo(roomName, sessionId, cam.sid))
  }

  sessionStore.set(sessionId, {
    roomName,
    egressIds: [audioEgress.egressId, ...videoEgresses.map((e) => e.egressId)],
    audioKey: `raw/${roomName}/${sessionId}/mix.ogg`,
  })
  res.json({ sessionId })
})
```

### Webhook → mux → finalize

```ts
// webhooks/livekit.ts  (sketch)
// LiveKit sends egress_ended per egress. When every egress in the session is done,
// ffmpeg-mux the mixed audio into each video and upload finals to S3.
on('egress_ended', async (ev) => {
  const session = sessionStore.findByEgressId(ev.egressInfo.egressId)
  session.markDone(ev.egressInfo.egressId, ev.egressInfo.fileResults)
  if (session.allDone()) {
    for (const videoKey of session.videoKeys()) {
      await mux.finalize({ videoKey, audioKey: session.audioKey, outKey: videoKey.replace('raw/', 'final/') })
    }
  }
})
```

```ts
// services/mux.ts  — ffmpeg reads from S3 (presigned), writes final to S3
// ffmpeg -i <presigned video> -i <presigned audio> -map 0:v -map 1:a -c:v copy -shortest out.mp4
```

### S3 layout

```
s3://eagle-meet-recordings/
  raw/<roomName>/<sessionId>/   U1.mp4  U2.mp4  U3.mp4  mix.ogg   (Egress output, intermediate)
  <meeting_id>/<sessionId>/     U1.mp4  U2.mp4  U3.mp4            (muxed finals, identical audio/length)
```

---

## 7. Local infra & config

### `server/docker-compose.yml` (shape)
```yaml
services:
  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]

  livekit:
    image: livekit/livekit-server:latest
    command: --config /etc/livekit.yaml
    ports: ["7880:7880", "7881:7881", "7882:7882/udp"]
    volumes: ["./livekit.yaml:/etc/livekit.yaml"]
    depends_on: [redis]

  egress:
    image: livekit/egress:latest
    environment:
      EGRESS_CONFIG_FILE: /etc/egress.yaml
    volumes: ["./egress.yaml:/etc/egress.yaml"]
    depends_on: [livekit, redis]

  minio:                       # local S3
    image: minio/minio
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: minioadmin
      MINIO_ROOT_PASSWORD: minioadmin
    ports: ["9000:9000", "9001:9001"]
    volumes: ["minio-data:/data"]

volumes: { minio-data: {} }
```

`livekit.yaml` (server) and `egress.yaml` both point at `redis:6379`; `egress.yaml` carries the S3/MinIO block:
```yaml
# egress.yaml (excerpt)
api_key: devkey
api_secret: secret
ws_url: ws://livekit:7880
redis: { address: redis:6379 }
s3:
  access_key: minioadmin
  secret: minioadmin
  region: us-east-1
  bucket: eagle-meet-recordings
  endpoint: http://minio:9000
  force_path_style: true
```

### `server/.env`
```
PORT=8787
WEB_ORIGIN=http://localhost:5173
LIVEKIT_URL=ws://localhost:7880
LIVEKIT_HTTP_URL=http://localhost:7880
LIVEKIT_API_KEY=devkey
LIVEKIT_API_SECRET=secret
# S3 (MinIO locally; real AWS in prod — drop endpoint/forcePathStyle)
S3_BUCKET=eagle-meet-recordings
S3_REGION=us-east-1
S3_ENDPOINT=http://localhost:9000
S3_ACCESS_KEY=minioadmin
S3_SECRET_KEY=minioadmin
```

### Frontend `.env`
```
VITE_API_URL=http://localhost:8787
VITE_LIVEKIT_URL=ws://localhost:7880
```

### Run order
1. `cd server && docker compose up` → Redis + LiveKit + Egress + MinIO. Create the bucket once in the MinIO console (`:9001`).
2. `npm run dev` (server) → API on `:8787`. Expose `/webhook/livekit` to LiveKit (configure webhook URL in `livekit.yaml`).
3. `npm run dev` (frontend) → app on `:5173`.

> **Prod swap:** point `S3_ENDPOINT`/Egress `s3` at real AWS (drop `endpoint` + `force_path_style`), move LiveKit + Egress to LiveKit Cloud or a deployed cluster. No app code changes.

---

## 8. Phased rollout

### Phase 1 — Streaming (no recording yet) ✅
- [x] `server/`: Express, `/api/meetings`, `/api/token`, in-memory stores, Socket.IO stub.
- [x] `docker compose` up: LiveKit + Redis (Egress/MinIO can wait until Phase 2).
- [x] `New meeting` → `POST /api/meetings`; copy link (UI exists).
- [x] **Lobby:** permissions, device pickers, preview, denied-state UX.
- [x] **Room:** connect, publish selected devices, render remote tiles, map ControlBar.

### Phase 2 — Recording via Egress → S3 (the final approach) ✅
- [x] Add Egress + MinIO to compose; create bucket (auto via `createbucket` one-shot).
- [x] `services/egress.ts`: per-participant video Egress + room audio-only Egress → S3.
- [x] `/api/recordings/start|stop`; track egress IDs per session; handle join mid-recording (`track_published` webhook).
- [x] `/webhook/livekit` egress_ended → `services/mux.ts` ffmpeg mux → `final/` in S3.
- [x] `GET /api/recordings/:code` presigned GET; **Recordings** panel to download (req 5).
- [x] Recording indicator + timer synced via data channel.

> **Local note:** MinIO is published on host ports **9100** (S3) / **9101** (console) to
> avoid a conflict with another service on 9000/9001 on this machine. Inside the docker
> network egress still writes to `minio:9000`; only `S3_ENDPOINT` (host) changed. The mux
> worker uses bundled `ffmpeg-static`, so no system ffmpeg is required.

### Phase 3 — Productionize
- [ ] Real AWS S3; in-memory stores → Postgres/Redis; host/guest roles, waiting room.
- [ ] Auth, meeting expiry, reconnection, TURN; LiveKit + Egress on Cloud/cluster.

---

## 9. Key decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Recording | **LiveKit Egress (server-side)** | Reliable (no lost tabs), no client CPU, direct-to-S3, and gives the **identical** server-mixed audio req 6 needs. |
| #6 topology | **per-participant video Egress + room audio-only Egress + ffmpeg mux** | The only way to get "each user's video + everyone's *identical* mixed audio." |
| Storage | **S3** (MinIO locally) | Req 4; MinIO keeps dev fully offline; prod is an endpoint/cred swap. |
| Download | **presigned S3 GET** | Req 5 outcome (savable file) without exposing the bucket. |
| Record-sync | **LiveKit data channel** (Socket.IO stubbed) | Recording is server-side; clients only need the indicator. No socket server to run. |
| Tokens / Egress control | **`livekit-server-sdk` on Node backend** | API secret + S3 creds must stay server-side — backend mandatory. |
| Meeting/session store | **in-memory now → DB later** | Fast local testing; clean swap behind the store modules. |
```
