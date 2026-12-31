#!/usr/bin/env bash
# Create or destroy the ShowTime dev environment, one Terraform layer at a time.
#
#   export TF_VAR_tmdb_api_key=<your TMDB v3 key>     # needed by 60-backend
#   ./infra.sh apply                 # all layers, in order (asks before each one)
#   ./infra.sh apply -y              # all layers, no questions
#   ./infra.sh apply 40-rds          # just one layer
#   ./infra.sh plan                  # show what would change in every layer
#   ./infra.sh destroy               # all layers, in reverse order
#   ./infra.sh destroy 100-cdn       # just one layer
set -euo pipefail
cd "$(dirname "$0")"

LAYERS=(00-vpc 10-sg 20-bastion 30-vpn 40-rds 45-elasticache 50-app-alb 60-backend 70-acm 80-web-alb 90-frontend 100-cdn)
# These two log in to the private bake instance, which only works from the VPN (or the peered default VPC).
NEEDS_VPN=(60-backend 90-frontend)

action="${1:-}"
shift || true
AUTO=0
ONLY=()
for arg in "$@"; do
  if [[ $arg == -y ]]; then AUTO=1; else ONLY+=("$arg"); fi
done

log() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
die() { printf '\033[1;31mError: %s\033[0m\n' "$*" >&2; exit 1; }

[[ $action =~ ^(apply|plan|destroy)$ ]] || { sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'; exit 1; }
command -v terraform >/dev/null || die "terraform is not installed"
aws sts get-caller-identity --query Account --output text >/dev/null 2>&1 || die "AWS credentials are not set up (run: aws configure)"

layers=("${LAYERS[@]}")
if ((${#ONLY[@]})); then
  for l in "${ONLY[@]}"; do [[ -d $l ]] || die "No layer called $l"; done
  layers=("${ONLY[@]}")
elif [[ $action == destroy ]]; then
  layers=()
  for ((i = ${#LAYERS[@]} - 1; i >= 0; i--)); do layers+=("${LAYERS[i]}"); done
fi

for layer in "${layers[@]}"; do
  log "$action $layer"
  if [[ $action != plan && " ${NEEDS_VPN[*]} " == *" $layer "* && $action == apply ]]; then
    echo "    This layer SSHes to a private instance: make sure you are connected to the VPN."
  fi
  if [[ $layer == 60-backend && $action != destroy && -z ${TF_VAR_tmdb_api_key:-} ]]; then
    die "Set your TMDB key first: export TF_VAR_tmdb_api_key=..."
  fi
  if [[ $layer == 10-sg && -z ${TF_VAR_admin_cidrs:-} ]]; then
    # Only your own IP may reach the bastion and the VPN server. Override for a wider office range:
    #   export TF_VAR_admin_cidrs='["203.0.113.0/24"]'
    my_ip=$(curl -fsS --max-time 10 https://checkip.amazonaws.com | tr -d '[:space:]') || die "Could not find your public IP: set TF_VAR_admin_cidrs"
    [[ $my_ip =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "Unexpected public IP '$my_ip': set TF_VAR_admin_cidrs"
    export TF_VAR_admin_cidrs="[\"$my_ip/32\"]"
    echo "    Bastion and VPN reachable only from $my_ip/32 (TF_VAR_admin_cidrs)"
  fi
  if [[ " ${NEEDS_VPN[*]} " == *" $layer "* && $action != destroy ]]; then
    key="${TF_VAR_bake_private_key_path:-~/.ssh/id_ed25519}"
    key="${key/#\~/$HOME}"
    [[ -f $key && -f $key.pub ]] || die "Bake SSH key $key (and $key.pub) not found: see 'Bake SSH key' in README.md"
  fi
  if [[ $AUTO == 0 && $action != plan ]]; then
    read -r -p "    Press Enter to continue, or type s to skip: " answer
    [[ $answer == s ]] && continue
  fi
  terraform -chdir="$layer" init -input=false >/dev/null
  case $action in
    plan) terraform -chdir="$layer" plan -input=false ;;
    apply) terraform -chdir="$layer" apply -input=false -auto-approve ;;
    destroy)
      # destroy needs a value for every variable, but the TMDB key is not used to delete anything
      TF_VAR_tmdb_api_key="${TF_VAR_tmdb_api_key:-unused}" terraform -chdir="$layer" destroy -input=false -auto-approve ;;
  esac
done

log "Done: $action"
