#!/usr/bin/env bash
# Sourced by both VM scripts after loading .env.deploy.
database_services=()
case "${DATABASE_URL:-}" in
  postgres://*|postgresql://*)
    # Preserve the original Compose service and volume for existing deployments.
    if [[ "$DATABASE_URL" =~ ^postgres(ql)?://([^/]*@)?postgres(:[0-9]+)?/ ]]; then
      : "${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD for bundled PostgreSQL}"
      export COMPOSE_PROFILES="${COMPOSE_PROFILES:+$COMPOSE_PROFILES,}bundled-postgres"
      database_services=(postgres)
    fi
    ;;
  *)
    echo 'Set DATABASE_URL in .env.deploy to the PostgreSQL URI from Connect.' >&2
    exit 1
    ;;
esac
