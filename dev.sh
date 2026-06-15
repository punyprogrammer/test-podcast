#!/usr/bin/env bash
#
# Run every Eagle Meet service with one command:
#   - LiveKit SFU + Redis  (docker compose, in the background)
#   - Backend API          (server/, :8787)
#   - Frontend             (Vite, :5173)
#
# Ctrl+C stops the API + frontend and the docker containers (containers are
# preserved for a fast restart; use `docker compose -f server/docker-compose.yml
# down` to remove them).
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVER_DIR="$SCRIPT_DIR/server"
CLIENT_DIR="$SCRIPT_DIR/client"
COMPOSE=(docker compose -f "$SERVER_DIR/docker-compose.yml")

# --- pretty prefixed logging -------------------------------------------------
c_reset=$'\033[0m'; c_api=$'\033[36m'; c_web=$'\033[35m'; c_dev=$'\033[32m'; c_err=$'\033[31m'
log()  { printf '%s[dev]%s %s\n' "$c_dev" "$c_reset" "$*"; }
err()  { printf '%s[dev]%s %s\n' "$c_err" "$c_reset" "$*" >&2; }

# Pipe a command's output through a colored, line-buffered prefix. Wrapped in a
# subshell so the whole tree can be killed on shutdown.
run_prefixed() { # <prefix> <color> <dir> <cmd...>
  local prefix="$1" color="$2" dir="$3"; shift 3
  (
    cd "$dir"
    "$@" 2>&1 | while IFS= read -r line; do
      printf '%s[%s]%s %s\n' "$color" "$prefix" "$c_reset" "$line"
    done
  ) &
}

# --- shutdown ----------------------------------------------------------------
PIDS=()
kill_tree() { # recursively kill a pid and its descendants
  local pid="$1" child
  for child in $(pgrep -P "$pid" 2>/dev/null || true); do kill_tree "$child"; done
  kill "$pid" 2>/dev/null || true
}
cleanup() {
  trap - INT TERM EXIT
  echo
  log "shutting down…"
  for pid in "${PIDS[@]:-}"; do [[ -n "$pid" ]] && kill_tree "$pid"; done
  "${COMPOSE[@]}" stop >/dev/null 2>&1 || true
  log "stopped. (containers kept — '${COMPOSE[*]} down' to remove)"
}
trap cleanup INT TERM EXIT

# --- preflight ---------------------------------------------------------------
command -v docker >/dev/null 2>&1 || { err "docker not found — install Docker Desktop."; exit 1; }
docker info >/dev/null 2>&1        || { err "Docker isn't running — start Docker Desktop and retry."; exit 1; }

[[ -f "$SERVER_DIR/.env" ]] || { log "creating server/.env from .env.example"; cp "$SERVER_DIR/.env.example" "$SERVER_DIR/.env"; }
[[ -f "$CLIENT_DIR/.env" ]] || { log "creating client/.env from .env.example"; cp "$CLIENT_DIR/.env.example" "$CLIENT_DIR/.env"; }
[[ -d "$CLIENT_DIR/node_modules" ]] || { log "installing frontend deps…"; (cd "$CLIENT_DIR" && npm install); }
[[ -d "$SERVER_DIR/node_modules" ]] || { log "installing backend deps…";  (cd "$SERVER_DIR" && npm install); }

# --- infra -------------------------------------------------------------------
log "starting LiveKit + Redis…"
"${COMPOSE[@]}" up -d

printf '%s[dev]%s waiting for LiveKit' "$c_dev" "$c_reset"
for _ in $(seq 1 30); do
  if curl -fsS -o /dev/null http://localhost:7880/ 2>/dev/null; then printf ' — ready\n'; break; fi
  printf '.'; sleep 1
done

# --- services ----------------------------------------------------------------
run_prefixed api "$c_api" "$SERVER_DIR"  npm run dev
PIDS+=($!)
run_prefixed web "$c_web" "$CLIENT_DIR"  npm run dev
PIDS+=($!)

log "all services up:"
log "  • frontend  http://localhost:5173"
log "  • api       http://localhost:8787"
log "  • livekit   ws://localhost:7880"
log "press Ctrl+C to stop everything."

wait
