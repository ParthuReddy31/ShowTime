#!/usr/bin/env bash
# Run ShowTime by hand, one step at a time, with plain `docker` commands
# (the same thing docker-compose.yml does, but every step is visible).
#
#   ./scripts/manual-run.sh up        run every step, pausing before each one
#   ./scripts/manual-run.sh up -y     run every step without pausing
#   ./scripts/manual-run.sh status    show the containers
#   ./scripts/manual-run.sh logs      follow the API logs
#   ./scripts/manual-run.sh down      stop and remove the containers (database is kept)
#   ./scripts/manual-run.sh wipe      same as down, and also delete the database volume
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
NETWORK="showtime-net"
PG_VOLUME="showtime-manual-pgdata"
PG="showtime-postgres"
REDIS="showtime-redis"
API="showtime-api"
WEB="showtime-web"
API_IMAGE="showtime-api:manual"
WEB_IMAGE="showtime-web:manual"
API_PORT="${API_PORT:-4000}"
WEB_PORT="${WEB_PORT:-8081}"
PAUSE=1

STEP=0
step() {
  STEP=$((STEP + 1))
  printf '\n\033[1;36m==> Step %d: %s\033[0m\n' "$STEP" "$1"
  if [[ $PAUSE == 1 ]]; then read -r -p "    Press Enter to run it (Ctrl+C to stop) " _; fi
}
# Print a command, then run it. Secrets are hidden in the printed copy.
run() {
  local shown="$*"
  for secret in "${TMDB_API_KEY:-}" "${JWT_SECRET:-}" "${POSTGRES_PASSWORD:-}"; do
    [[ -n $secret ]] && shown="${shown//"$secret"/****}"
  done
  printf '\033[0;33m$ %s\033[0m\n' "$shown" >&2
  "$@"
}
ok()  { printf '\033[1;32m    OK: %s\033[0m\n' "$*"; }
die() { printf '\033[1;31mError: %s\033[0m\n' "$*" >&2; exit 1; }

# Wait until a command succeeds (up to $2 seconds).
wait_for() {
  local what=$1 timeout=$2; shift 2
  printf '    waiting for %s' "$what"
  for ((i = 0; i < timeout; i++)); do
    if "$@" >/dev/null 2>&1; then printf '\n'; ok "$what is ready"; return 0; fi
    printf '.'; sleep 1
  done
  printf '\n'; die "$what was not ready after ${timeout}s. Check: docker logs <container>"
}

remove_container() {
  if docker container inspect "$1" >/dev/null 2>&1; then run docker rm -f "$1" >/dev/null; fi
}

up() {
  cd "$ROOT"

  step "Check that Docker is installed and running"
  command -v docker >/dev/null || die "Docker is not installed. Install Docker Desktop."
  run docker info --format 'Docker {{.ServerVersion}} is running' || die "Docker is not running. Start Docker Desktop and retry."

  step "Load settings from .env"
  [[ -f .env ]] || die "Missing .env. Run: cp .env.example .env, then fill in TMDB_API_KEY and JWT_SECRET"
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
  POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-showtime}"
  [[ -n "${TMDB_API_KEY:-}" && $TMDB_API_KEY != "your-tmdb-v3-api-key" ]] || die "Set TMDB_API_KEY in .env"
  [[ -n "${JWT_SECRET:-}" && $JWT_SECRET != change-me* ]] || die "Set JWT_SECRET in .env (openssl rand -hex 32)"
  ok "TMDB_API_KEY, JWT_SECRET and POSTGRES_PASSWORD are set"

  step "Check that ports $API_PORT and $WEB_PORT are free"
  for port in "$API_PORT" "$WEB_PORT"; do
    if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
      die "Port $port is in use. Stop what uses it (maybe 'make down' or './scripts/manual-run.sh down') or set API_PORT/WEB_PORT."
    fi
  done
  ok "ports are free"

  step "Create a Docker network so the containers can reach each other by name"
  docker network inspect "$NETWORK" >/dev/null 2>&1 || run docker network create "$NETWORK"
  ok "network $NETWORK"

  step "Create a volume to keep the database data"
  run docker volume create "$PG_VOLUME" >/dev/null
  ok "volume $PG_VOLUME"

  step "Start PostgreSQL 17 (the database)"
  remove_container "$PG"
  run docker run -d --name "$PG" --network "$NETWORK" \
    -e POSTGRES_DB=showtime -e POSTGRES_USER=showtime -e POSTGRES_PASSWORD="$POSTGRES_PASSWORD" \
    -v "$PG_VOLUME":/var/lib/postgresql/data \
    postgres:17-alpine
  wait_for "PostgreSQL" 60 docker exec "$PG" pg_isready -U showtime -d showtime

  step "Start Redis 7 (the cache)"
  remove_container "$REDIS"
  run docker run -d --name "$REDIS" --network "$NETWORK" \
    redis:7-alpine redis-server --maxmemory 128mb --maxmemory-policy allkeys-lru
  wait_for "Redis" 30 docker exec "$REDIS" redis-cli ping

  step "Build the backend (API) image from backend/Dockerfile"
  run docker build -t "$API_IMAGE" backend

  step "Start the backend on http://localhost:$API_PORT (it creates the database tables on first start)"
  remove_container "$API"
  run docker run -d --name "$API" --network "$NETWORK" -p "$API_PORT":4000 \
    -e NODE_ENV=production \
    -e DATABASE_URL="postgres://showtime:${POSTGRES_PASSWORD}@${PG}:5432/showtime" \
    -e REDIS_URL="redis://${REDIS}:6379" \
    -e TMDB_API_KEY="$TMDB_API_KEY" \
    -e JWT_SECRET="$JWT_SECRET" \
    -e CORS_ORIGINS="http://localhost:$WEB_PORT" \
    --read-only --security-opt no-new-privileges:true --cap-drop ALL \
    "$API_IMAGE"
  wait_for "the backend (/readyz: database + Redis)" 60 curl -fsS "http://localhost:$API_PORT/readyz"
  run curl -s "http://localhost:$API_PORT/readyz"; echo

  step "Build the frontend (web) image from frontend/Dockerfile"
  run docker build -t "$WEB_IMAGE" frontend

  step "Start the frontend on http://localhost:$WEB_PORT (nginx, forwards /api to the backend)"
  remove_container "$WEB"
  run docker run -d --name "$WEB" --network "$NETWORK" -p "$WEB_PORT":8080 \
    -e BACKEND_URL="http://${API}:4000" \
    --security-opt no-new-privileges:true --cap-drop ALL \
    "$WEB_IMAGE"
  wait_for "the frontend" 30 curl -fsS "http://localhost:$WEB_PORT/nginx-health"

  step "Smoke test: the web page loads and /api reaches the backend through nginx"
  run curl -fsS -o /dev/null -w '    web page: HTTP %{http_code}\n' "http://localhost:$WEB_PORT/"
  run curl -sS -o /dev/null -w '    /api/public/posters: HTTP %{http_code}\n' "http://localhost:$WEB_PORT/api/public/posters"

  printf '\n\033[1;32mShowTime is running.\033[0m\n'
  echo "  App:     http://localhost:$WEB_PORT   (sign up, create a profile, browse)"
  echo "  API:     http://localhost:$API_PORT/healthz"
  echo "  Logs:    ./scripts/manual-run.sh logs"
  echo "  Stop:    ./scripts/manual-run.sh down   (or 'wipe' to also delete the database)"
}

status() {
  docker ps -a --filter "network=$NETWORK" --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
}

down() {
  for c in "$WEB" "$API" "$REDIS" "$PG"; do remove_container "$c"; done
  if docker network inspect "$NETWORK" >/dev/null 2>&1; then run docker network rm "$NETWORK" >/dev/null; fi
  ok "containers and network removed"
}

wipe() {
  down
  if docker volume inspect "$PG_VOLUME" >/dev/null 2>&1; then run docker volume rm "$PG_VOLUME" >/dev/null; fi
  ok "database volume deleted"
}

cmd="${1:-help}"
[[ "${2:-}" == "-y" ]] && PAUSE=0
case "$cmd" in
  up) up ;;
  status) status ;;
  logs) docker logs -f "$API" ;;
  down) down ;;
  wipe) wipe ;;
  *) sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//' ;;
esac
