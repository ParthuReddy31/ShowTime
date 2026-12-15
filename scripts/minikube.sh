#!/usr/bin/env bash
# Run the ShowTime Helm chart on a local minikube cluster.
#   ./scripts/minikube.sh up        start cluster, build images, deploy
#   ./scripts/minikube.sh deploy    rebuild images and upgrade the release (cluster already running)
#   ./scripts/minikube.sh status    show pods, services and ingress
#   ./scripts/minikube.sh open      port-forward the web service to http://localhost:8082
#   ./scripts/minikube.sh test      smoke-test the API through the ingress
#   ./scripts/minikube.sh down      uninstall the release (cluster keeps running)
#   ./scripts/minikube.sh destroy   delete the minikube cluster
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PROFILE="${MINIKUBE_PROFILE:-showtime}"
NAMESPACE="showtime"
RELEASE="showtime"
HOST="showtime.local"
CPUS="${MINIKUBE_CPUS:-4}"
MEMORY="${MINIKUBE_MEMORY:-6144}"
MONITORING="${MONITORING:-0}"

log() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
die() { printf '\033[1;31mError: %s\033[0m\n' "$*" >&2; exit 1; }

require() {
  for bin in docker minikube kubectl helm; do
    command -v "$bin" >/dev/null || die "$bin is not installed (brew install $bin)"
  done
  docker info >/dev/null 2>&1 || die "Docker is not running. Start Docker Desktop and retry."
}

load_env() {
  [[ -f "$ROOT/.env" ]] || die "Missing .env. Run: cp .env.example .env and fill in TMDB_API_KEY and JWT_SECRET"
  set -a
  # shellcheck disable=SC1091
  source "$ROOT/.env"
  set +a
  [[ -n "${TMDB_API_KEY:-}" && "$TMDB_API_KEY" != "your-tmdb-v3-api-key" ]] || die "Set TMDB_API_KEY in .env"
  [[ -n "${JWT_SECRET:-}" && "$JWT_SECRET" != change-me* ]] || die "Set JWT_SECRET in .env (openssl rand -hex 32)"
  POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-showtime}"
}

kc() { kubectl --context "$PROFILE" "$@"; }

start_cluster() {
  if minikube -p "$PROFILE" status >/dev/null 2>&1; then
    log "minikube profile '$PROFILE' already running"
  else
    log "Starting minikube ($CPUS CPUs, ${MEMORY}MB, Calico CNI so NetworkPolicies are enforced)"
    minikube start -p "$PROFILE" --driver=docker --cpus="$CPUS" --memory="$MEMORY" --cni=calico
  fi
  log "Enabling addons: ingress, metrics-server"
  minikube -p "$PROFILE" addons enable ingress
  minikube -p "$PROFILE" addons enable metrics-server
  kc -n ingress-nginx rollout status deploy/ingress-nginx-controller --timeout=180s
}

install_monitoring() {
  [[ "$MONITORING" == "1" ]] || return 0
  log "Installing kube-prometheus-stack into 'monitoring'"
  helm repo add prometheus-community https://prometheus-community.github.io/helm-charts >/dev/null 2>&1 || true
  helm repo update prometheus-community >/dev/null
  helm --kube-context "$PROFILE" upgrade --install kube-prometheus-stack prometheus-community/kube-prometheus-stack \
    -n monitoring --create-namespace --wait --timeout 10m \
    --set grafana.sidecar.dashboards.searchNamespace=ALL \
    --set prometheus.prometheusSpec.serviceMonitorSelectorNilUsesHelmValues=false \
    --set prometheus.prometheusSpec.ruleSelectorNilUsesHelmValues=false
}

build_images() {
  log "Building images inside minikube's Docker daemon"
  eval "$(minikube -p "$PROFILE" docker-env)"
  docker build -t localdev/showtime-api:dev "$ROOT/backend"
  docker build -t localdev/showtime-web:dev "$ROOT/frontend"
  eval "$(minikube -p "$PROFILE" docker-env --unset)"
}

apply_secret() {
  log "Creating namespace and app secret from .env"
  kc create namespace "$NAMESPACE" --dry-run=client -o yaml | kc apply -f -
  kc -n "$NAMESPACE" create secret generic showtime-secrets \
    --from-literal=TMDB_API_KEY="$TMDB_API_KEY" \
    --from-literal=JWT_SECRET="$JWT_SECRET" \
    --from-literal=DATABASE_URL="postgres://showtime:${POSTGRES_PASSWORD}@${RELEASE}-postgres:5432/showtime" \
    --from-literal=REDIS_URL="redis://${RELEASE}-redis:6379" \
    --dry-run=client -o yaml | kc apply -f -
}

helm_deploy() {
  log "Deploying Helm release '$RELEASE'"
  local extra=()
  if [[ "$MONITORING" == "1" ]]; then
    extra+=(--set monitoring.serviceMonitor.enabled=true --set monitoring.prometheusRule.enabled=true)
  fi
  helm --kube-context "$PROFILE" upgrade --install "$RELEASE" "$ROOT/helm/showtime" \
    -n "$NAMESPACE" \
    -f "$ROOT/helm/showtime/values.yaml" \
    -f "$ROOT/helm/showtime/values-minikube.yaml" \
    --set-string postgresql.password="$POSTGRES_PASSWORD" \
    ${extra[@]+"${extra[@]}"}
  # Images keep the same :dev tag, so force new pods to pick up a rebuild.
  kc -n "$NAMESPACE" rollout restart deploy/"$RELEASE"-api deploy/"$RELEASE"-web
  kc -n "$NAMESPACE" rollout status statefulset/"$RELEASE"-postgres --timeout=180s
  kc -n "$NAMESPACE" rollout status deploy/"$RELEASE"-api --timeout=180s
  kc -n "$NAMESPACE" rollout status deploy/"$RELEASE"-web --timeout=180s
}

print_access() {
  cat <<EOF

ShowTime is running on minikube (profile: $PROFILE, namespace: $NAMESPACE).

Option A - through the ingress (same path as production):
  1. Once:   echo "127.0.0.1 $HOST" | sudo tee -a /etc/hosts
  2. Keep running in another terminal:   minikube -p $PROFILE tunnel
  3. Open:   http://$HOST

Option B - quick port-forward (no hosts entry or tunnel needed):
  ./scripts/minikube.sh open      then open http://localhost:8082
EOF
  if [[ "$MONITORING" == "1" ]]; then
    echo
    echo "Grafana: kubectl --context $PROFILE -n monitoring port-forward svc/kube-prometheus-stack-grafana 3001:80"
    echo "         user admin, password: kubectl --context $PROFILE -n monitoring get secret kube-prometheus-stack-grafana -o jsonpath='{.data.admin-password}' | base64 -d"
  fi
}

smoke_test() {
  log "Smoke-testing http://$HOST through the ingress (needs 'minikube tunnel' and the hosts entry)"
  local email="smoke-$(date +%s)@example.com"
  curl -fsS "http://$HOST/" -o /dev/null && echo "web: ok"
  local token
  token="$(curl -fsS -X POST "http://$HOST/api/auth/register" -H 'content-type: application/json' \
    -d "{\"email\":\"$email\",\"password\":\"SmokeTest123!\"}" | sed -E 's/.*"token":"([^"]+)".*/\1/')"
  [[ -n "$token" ]] && echo "register (Postgres): ok"
  curl -fsS "http://$HOST/api/catalog/movie/trending" -H "authorization: Bearer $token" -o /dev/null \
    && echo "catalog (TMDB via API + Redis): ok" \
    || echo "catalog: failed - check TMDB_API_KEY: kubectl --context $PROFILE -n $NAMESPACE logs deploy/$RELEASE-api"
}

case "${1:-up}" in
  up)
    require; load_env; start_cluster; install_monitoring; build_images; apply_secret; helm_deploy
    kc -n "$NAMESPACE" get pods,svc,ingress
    print_access
    ;;
  deploy)
    require; load_env; build_images; apply_secret; helm_deploy; print_access ;;
  status)
    kc -n "$NAMESPACE" get pods,svc,ingress,networkpolicy ;;
  open)
    echo "http://localhost:8082  (Ctrl+C to stop)"
    kc -n "$NAMESPACE" port-forward svc/"$RELEASE"-web 8082:80 ;;
  test)
    smoke_test ;;
  down)
    helm --kube-context "$PROFILE" uninstall "$RELEASE" -n "$NAMESPACE" || true
    kc delete namespace "$NAMESPACE" --ignore-not-found ;;
  destroy)
    minikube delete -p "$PROFILE" ;;
  *)
    sed -n '2,9p' "$0"; exit 1 ;;
esac
