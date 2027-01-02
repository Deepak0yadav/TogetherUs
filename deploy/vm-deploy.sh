#!/usr/bin/env bash

set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/.env.deploy}"
COMPOSE_FILE="${COMPOSE_FILE:-$ROOT_DIR/docker-compose.prod.yml}"
OVERRIDE_APP_IMAGE="${APP_IMAGE:-}"

load_env_file_safely() {
  local env_path="$1"
  local line key value

  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"

    # Ignore empty lines and comments.
    [[ -z "${line//[[:space:]]/}" || "$line" =~ ^[[:space:]]*# ]] && continue

    # Support optional "export KEY=VALUE" lines.
    line="${line#"${line%%[![:space:]]*}"}"
    if [[ "$line" == export[[:space:]]* ]]; then
      line="${line#export}"
      line="${line#"${line%%[![:space:]]*}"}"
    fi

    if [[ "$line" != *=* ]]; then
      echo "Skipping invalid env entry in $env_path: $line" >&2
      continue
    fi

    key="${line%%=*}"
    value="${line#*=}"
    key="${key%"${key##*[![:space:]]}"}"

    if [[ ! "$key" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]]; then
      echo "Skipping invalid env variable name in $env_path: $key" >&2
      continue
    fi

    # Strip matching single or double quotes around the entire value.
    if (( ${#value} >= 2 )); then
      if [[ "$value" == \"*\" && "$value" == *\" ]]; then
        value="${value:1:${#value}-2}"
      elif [[ "$value" == \'*\' && "$value" == *\' ]]; then
        value="${value:1:${#value}-2}"
      fi
    fi

    export "$key=$value"
  done < "$env_path"
}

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

load_env_file_safely "$ENV_FILE"
source "$ROOT_DIR/deploy/database.sh"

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

if docker compose version >/dev/null 2>&1; then
    COMPOSE_CMD="docker compose"
else
    COMPOSE_CMD="docker-compose"
fi

$COMPOSE_CMD --env-file "$ENV_FILE" -f "$COMPOSE_FILE" pull app
if (( ${#database_services[@]} == 0 )); then
  # Fail before replacing the running app if the external database is unreachable.
  $COMPOSE_CMD --env-file "$ENV_FILE" -f "$COMPOSE_FILE" run --rm --no-deps -T app node test-db.js
fi
# Start the HTTPS proxy on the first deployment and apply Caddyfile updates
# on subsequent runs even when Compose reuses the existing container.
$COMPOSE_CMD --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d --wait --wait-timeout 180 app caddy
$COMPOSE_CMD --env-file "$ENV_FILE" -f "$COMPOSE_FILE" exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
$COMPOSE_CMD --env-file "$ENV_FILE" -f "$COMPOSE_FILE" ps
