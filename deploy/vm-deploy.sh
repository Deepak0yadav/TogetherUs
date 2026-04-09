#!/usr/bin/env bash

set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/.env.deploy}"
COMPOSE_FILE="${COMPOSE_FILE:-$ROOT_DIR/docker-compose.prod.yml}"
OVERRIDE_APP_IMAGE="${APP_IMAGE:-}"

resolve_registry() {
  local image_ref="$1"
  local first_segment

  if [[ -z "$image_ref" || "$image_ref" != */* ]]; then
    echo "docker.io"
    return
  fi

  first_segment="${image_ref%%/*}"
  if [[ "$first_segment" == *.* || "$first_segment" == *:* || "$first_segment" == "localhost" ]]; then
    echo "$first_segment"
    return
  fi

  echo "docker.io"
}

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing deploy env file: $ENV_FILE" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

if [[ -n "$OVERRIDE_APP_IMAGE" ]]; then
  export APP_IMAGE="$OVERRIDE_APP_IMAGE"
fi

APP_REGISTRY="$(resolve_registry "${APP_IMAGE:-}")"
REGISTRY_LOGIN_USER="${REGISTRY_USERNAME:-${DOCKERHUB_USERNAME:-${GHCR_USERNAME:-}}}"
REGISTRY_LOGIN_PASSWORD="${REGISTRY_PASSWORD:-${DOCKERHUB_TOKEN:-${GHCR_TOKEN:-}}}"

cd "$ROOT_DIR"

if [[ -n "$REGISTRY_LOGIN_USER" && -n "$REGISTRY_LOGIN_PASSWORD" ]]; then
  echo "$REGISTRY_LOGIN_PASSWORD" | docker login "$APP_REGISTRY" -u "$REGISTRY_LOGIN_USER" --password-stdin
fi

docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" pull app
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d --wait app caddy
docker image prune -f >/dev/null 2>&1 || true
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" ps
