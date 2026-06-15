# Deploying Eagle Studio to a single EC2 instance

This is a deployment plan for running the **entire backend** (Express API +
LiveKit SFU + Egress + Redis) on one EC2 instance with Docker Compose — i.e. the
same stack you run locally, with two production swaps:

1. **MinIO → real AWS S3** for recording storage.
2. **Caddy reverse proxy in front** to give you HTTPS/WSS (browsers require a
   secure context for `getUserMedia` and secure WebSockets).

The frontend is built separately and points at this instance.

> Why one EC2 box and not ECS/Fargate: Egress needs a privileged container
> (`SYS_ADMIN`, 1 GB shm) and LiveKit needs host networking + a public UDP port —
> neither works on Fargate. A single EC2 host runs your existing
> [docker-compose.yml](../server/docker-compose.yml) essentially unchanged.

---

## Target architecture

```
                    Route53
        api.example.com  ─┐
        livekit.example.com ─┐
                            │  (A records → Elastic IP)
                  ┌─────────▼──────────────────────────┐
                  │  EC2 (Ubuntu 22.04 + Docker)        │
                  │  ┌───────────────────────────────┐ │
   Browser ──443──┼─►│ Caddy  (auto-TLS)             │ │
   (wss/https)    │  │   /api      → api:8787        │ │
                  │  │   livekit.* → livekit:7880    │ │
                  │  ├───────────────────────────────┤ │
                  │  │ api      (Express, :8787)     │ │
                  │  │ livekit  (SFU, 7880/7881/7882)│ │
                  │  │ egress   (privileged)         │ │
                  │  │ redis                         │ │
                  │  └───────────────────────────────┘ │
   Browser ─UDP 7882─► (media, direct to Elastic IP)   │
                  └──────────────┬─────────────────────┘
                                 │ IAM instance role
                                 ▼
                         S3 bucket (recordings)
```

- **Signaling** (WebSocket) and **REST** go through Caddy on 443 (TLS).
- **Media** (WebRTC) is direct UDP to the Elastic IP on 7882, with TCP 7881 as a
  fallback for networks that block UDP. This traffic does **not** pass through Caddy.

---

## Prerequisites

- [ ] An AWS account.
- [ ] A **domain name** you control, managed in Route53 (or any DNS provider).
- [ ] The repo pushed to a Git remote the instance can clone.
- [ ] Locally: AWS CLI configured (optional, for scripting).

---

## Sizing & cost

Egress runs headless Chrome + ffmpeg per recording and is the CPU hog; the
in-app mux ([mux.ts](../server/src/services/mux.ts)) re-encodes too.

| Use | Instance | vCPU / RAM | Notes |
|-----|----------|------------|-------|
| Dev / demo | `t3.large` | 2 / 8 GB | OK for 1–2 participants, light recording |
| Real recordings | `c6i.xlarge` | 4 / 8 GB | Recommended starting point |
| Heavier | `c6i.2xlarge` | 8 / 16 GB | Multiple concurrent recordings |

Plus: one **Elastic IP** (free while attached), an **EBS volume** (30 GB gp3 is
plenty — recordings live in S3, not on disk), and **S3 storage/requests**.

---

## Step-by-step plan

### Phase 1 — S3 bucket + IAM

1. [ ] Create an S3 bucket, e.g. `eagle-meet-recordings`, in your region
   (e.g. `us-east-1`). Keep it **private**.
2. [ ] Create an **IAM policy** scoped to that bucket:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [{
       "Effect": "Allow",
       "Action": ["s3:PutObject", "s3:GetObject", "s3:ListBucket"],
       "Resource": [
         "arn:aws:s3:::eagle-meet-recordings",
         "arn:aws:s3:::eagle-meet-recordings/*"
       ]
     }]
   }
   ```
3. [ ] Create an **IAM user** with programmatic access and attach the policy.
   Save its access key / secret — Egress needs explicit keys (it doesn't read the
   instance role). The Express API can use either these or the instance role.

> Optional hardening: also attach the policy to the EC2 **instance role** so the
> API ([s3.ts](../server/src/services/s3.ts), via the AWS SDK default chain) needs
> no keys at all. Egress still needs the explicit user keys.

### Phase 2 — Launch the EC2 instance

4. [ ] Launch **Ubuntu 22.04 LTS**, instance type per the sizing table, 30 GB gp3.
5. [ ] Allocate an **Elastic IP** and associate it with the instance.
6. [ ] Attach the IAM role (if using the optional hardening above).
7. [ ] **Security group** — inbound:

   | Port | Proto | Source | Purpose |
   |------|-------|--------|---------|
   | 22   | TCP   | your IP/32 | SSH |
   | 80   | TCP   | 0.0.0.0/0  | Caddy ACME (Let's Encrypt) |
   | 443  | TCP   | 0.0.0.0/0  | HTTPS/WSS (API + LiveKit signaling) |
   | 7881 | TCP   | 0.0.0.0/0  | LiveKit RTC/TCP fallback |
   | 7882 | UDP   | 0.0.0.0/0  | LiveKit RTC/UDP (media) — **critical** |

### Phase 3 — DNS

8. [ ] Add two A records → the Elastic IP:
   - `api.example.com`
   - `livekit.example.com`

### Phase 4 — Install Docker on the instance

9. [ ] SSH in and install Docker + Compose plugin:
   ```bash
   sudo apt-get update
   sudo apt-get install -y docker.io docker-compose-plugin git
   sudo usermod -aG docker ubuntu      # re-login to take effect
   ```
10. [ ] Clone the repo:
    ```bash
    git clone <your-repo-url> eagle-studio && cd eagle-studio/server
    ```

### Phase 5 — Production config

These are the only edits vs. local. Keep the local files; add prod variants.

11. [ ] **Generate real LiveKit keys** (don't ship `devkey:secret`):
    ```bash
    # any long random strings; key & secret are a pair
    openssl rand -hex 16   # → API key
    openssl rand -hex 32   # → API secret
    ```

12. [ ] **`server/.env`** (production values):
    ```bash
    PORT=8787
    WEB_ORIGIN=https://app.example.com         # your deployed frontend; CORS allowlist
    LIVEKIT_URL=wss://livekit.example.com        # browser-facing (Caddy TLS)
    LIVEKIT_HTTP_URL=http://livekit:7880          # server→SFU over the compose network
    LIVEKIT_API_KEY=<generated key>
    LIVEKIT_API_SECRET=<generated secret>

    # Real AWS S3 — leave endpoint vars UNSET so the SDK talks to AWS directly.
    S3_BUCKET=eagle-meet-recordings
    S3_REGION=us-east-1
    S3_ACCESS_KEY=<iam user key>                 # or omit if using instance role
    S3_SECRET_KEY=<iam user secret>
    # S3_ENDPOINT / S3_EGRESS_ENDPOINT: leave UNSET for AWS S3
    ```
    > Recall the CORS guard in [config.ts](../server/src/config.ts) only allows
    > `WEB_ORIGIN` + localhost — set it to your real frontend URL or browser calls
    > are blocked.

13. [ ] **`server/livekit.prod.yaml`** — advertise the public IP and point the
    webhook at the API container (not `host.docker.internal`):
    ```yaml
    port: 7880
    bind_addresses:
      - ""
    rtc:
      tcp_port: 7881
      udp_port: 7882
      use_external_ip: true          # advertise the public/Elastic IP for media
    redis:
      address: redis:6379
    keys:
      <generated key>: <generated secret>
    webhook:
      api_key: <generated key>
      urls:
        - http://api:8787/webhook/livekit    # internal compose DNS
    ```

14. [ ] **`server/egress.prod.yaml`** — real S3, no MinIO endpoint:
    ```yaml
    redis:
      address: redis:6379
    api_key: <generated key>
    api_secret: <generated secret>
    ws_url: ws://livekit:7880
    s3:
      access_key: <iam user key>
      secret: <iam user secret>
      region: us-east-1
      bucket: eagle-meet-recordings
      # no endpoint / force_path_style → defaults to real AWS S3
    ```

15. [ ] **`server/Dockerfile`** — containerize the API (locally you run it on the
    host; in prod it joins the compose network so the webhook can reach it):
    ```dockerfile
    FROM node:22-slim
    WORKDIR /app
    COPY package*.json ./
    RUN npm install
    COPY . .
    EXPOSE 8787
    CMD ["npm", "start"]
    ```

16. [ ] **`server/docker-compose.prod.yml`** — your compose minus MinIO/createbucket,
    plus the `api` and `caddy` services and the prod config files:
    ```yaml
    services:
      redis:
        image: redis:7-alpine
        restart: unless-stopped

      livekit:
        image: livekit/livekit-server:latest
        command: --config /etc/livekit.yaml
        network_mode: host          # needed for UDP media on the host's public IP
        volumes:
          - ./livekit.prod.yaml:/etc/livekit.yaml
        restart: unless-stopped
        depends_on: [redis]

      egress:
        image: livekit/egress:latest
        environment:
          EGRESS_CONFIG_FILE: /etc/egress.yaml
        volumes:
          - ./egress.prod.yaml:/etc/egress.yaml
        shm_size: "1gb"
        cap_add: [SYS_ADMIN]
        restart: unless-stopped
        depends_on: [livekit, redis]

      api:
        build: .
        env_file: .env
        expose: ["8787"]
        restart: unless-stopped
        depends_on: [livekit, redis]

      caddy:
        image: caddy:2
        ports: ["80:80", "443:443"]
        volumes:
          - ./Caddyfile:/etc/caddy/Caddyfile
          - caddy-data:/data
        restart: unless-stopped
        depends_on: [api, livekit]

    volumes:
      caddy-data: {}
    ```
    > Note: `livekit` uses `network_mode: host`, so `redis:6379` in its config
    > resolves via the host — keep Redis reachable on the host network, or point
    > LiveKit's redis address at `127.0.0.1:6379` and publish Redis's port. The
    > simplest working setup is to also run `redis` with `network_mode: host`.

17. [ ] **`server/Caddyfile`** — TLS termination + reverse proxy:
    ```
    api.example.com {
        reverse_proxy api:8787
    }

    livekit.example.com {
        reverse_proxy livekit:7880
    }
    ```
    Caddy fetches Let's Encrypt certs automatically (that's why port 80 is open).

### Phase 6 — Deploy

18. [ ] Bring up the stack:
    ```bash
    cd ~/eagle-studio/server
    docker compose -f docker-compose.prod.yml up -d --build
    docker compose -f docker-compose.prod.yml ps
    ```
19. [ ] Tail logs to confirm a clean start:
    ```bash
    docker compose -f docker-compose.prod.yml logs -f api livekit egress
    ```

### Phase 7 — Frontend

20. [ ] Build the client against production endpoints and host it (S3+CloudFront,
    Vercel, Netlify, or even Caddy on this box). Set:
    ```bash
    # client/.env.production
    VITE_API_URL=https://api.example.com
    VITE_LIVEKIT_URL=wss://livekit.example.com
    ```
    ```bash
    cd client && npm run build      # → client/dist
    ```
    Whatever host you choose, its URL must match `WEB_ORIGIN` from Phase 5.

### Phase 8 — Verify end to end

21. [ ] `curl https://api.example.com/health` → `{ "ok": true }`.
22. [ ] Open the frontend in **two** browsers, join the same room — both see/hear
    each other (confirms signaling + UDP media).
23. [ ] Start a recording, talk, stop. Watch the `api` logs for the finalize +
    duration-match line, then check the bucket has `<meeting_id>/<session>/*.mp4`
    (raw intermediates land under `raw/...`).
24. [ ] Open a final via the Recordings panel — plays with audio + video.

---

## Operations

- **Logs:** `docker compose -f docker-compose.prod.yml logs -f <service>`
- **Restart one service:** `docker compose -f docker-compose.prod.yml restart api`
- **Update after a git pull:**
  ```bash
  git pull
  docker compose -f docker-compose.prod.yml up -d --build
  ```
- **Recordings** live in S3 (durable); nothing important is on the instance disk.

---

## Known caveats (carry-overs from the current code)

- **In-memory state** — [sessionStore.ts](../server/src/services/sessionStore.ts)
  and the meeting store hold state in memory. Fine on this single box, but it means:
  (a) restarting the `api` container **drops active recording sessions**, and
  (b) you **cannot run more than one API instance** until this moves to Redis/Postgres.
- **Webhook is mandatory** — finalize/mux runs on the `egress_ended` webhook, so the
  LiveKit→API webhook URL (Phase 5, step 13) must be correct or recordings never finalize.
- **No UDP = no media** — if calls connect but show no video/audio, the 7882/UDP
  security-group rule or `use_external_ip` is wrong. TCP 7881 is only a fallback.

---

## Optional hardening / next steps

- **TURN/TLS** on LiveKit for users behind strict firewalls (needs its own port or
  cert handling alongside Caddy).
- **Persist state** in Redis/Postgres to survive restarts and allow >1 API instance.
- **Backups/lifecycle** rules on the S3 bucket.
- **Auto-restart on boot** is already handled by `restart: unless-stopped`.
- When you outgrow one box, split: API → ECS-on-EC2 / ASG, LiveKit + Egress → their
  own EC2 fleet, Redis → ElastiCache. (Still EC2 for LiveKit/Egress — never Fargate.)
