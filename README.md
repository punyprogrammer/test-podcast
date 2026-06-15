# Eagle Studio — Podcast Recorder

A LiveKit-based meeting + server-side recording app. The codebase is split into two
fully independent services:

```
.
├── client/      # React + Vite frontend (port 5173)
├── server/      # Express API + LiveKit/Egress/MinIO infra (port 8787)
├── docs/        # Shared architecture docs
└── dev.sh       # Runs everything (infra + API + frontend) with one command
```

- **`client/`** — the browser app (React 19, Vite, Tailwind, LiveKit client SDK).
  Talks to the API over HTTP and to the LiveKit SFU over WebSocket.
- **`server/`** — the backend (Express, Socket.IO, LiveKit server SDK) plus a
  `docker-compose.yml` for the local LiveKit SFU, Redis, Egress, and MinIO.

The two have separate `package.json` files, dependencies, and `.env` files — neither
imports from the other. They communicate only over the network.

## Prerequisites

- **Node.js** 20+ and **npm**
- **Docker Desktop** (running) — for the LiveKit SFU, Redis, Egress, and MinIO

## Quick start (both services at once)

From the repo root:

```bash
./dev.sh
```

This boots the LiveKit infra via Docker, installs deps if needed, creates each
service's `.env` from its `.env.example`, and starts the API and frontend with
prefixed, color-coded logs. `Ctrl+C` stops everything.

Once up:

- Frontend → http://localhost:5173
- API → http://localhost:8787
- LiveKit → ws://localhost:7880
- MinIO console → http://localhost:9101 (`minioadmin` / `minioadmin`)

## Running the services individually

Use this when you want to run each service in its own terminal.

### 1. Server (API + infra)

```bash
cd server
cp .env.example .env       # dev defaults already match docker-compose
docker compose up -d       # LiveKit (:7880) + Redis + Egress + MinIO (:9100/:9101)
npm install
npm run dev                # API on :8787
```

See [server/README.md](server/README.md) for endpoints and the recording pipeline.

### 2. Client (frontend)

In a second terminal:

```bash
cd client
cp .env.example .env       # points at the local API + LiveKit
npm install
npm run dev                # Vite on :5173
```

## Environment variables

| Service | File | Key vars |
|---------|------|----------|
| client  | `client/.env` | `VITE_API_URL`, `VITE_LIVEKIT_URL` |
| server  | `server/.env` | LiveKit keys, S3/MinIO config (see `server/.env.example`) |

Each service reads only its own `.env`. The examples ship with working local defaults.

## Building for production

```bash
# Frontend → static assets in client/dist
cd client && npm run build

# Backend → run with tsx
cd server && npm start
```

## Documentation

- [docs/RECORDING_ARCHITECTURE.md](docs/RECORDING_ARCHITECTURE.md) — recording pipeline design
- [server/README.md](server/README.md) — API endpoints + infra notes
- [client/DESIGN_SYSTEM.md](client/DESIGN_SYSTEM.md) — frontend design system
