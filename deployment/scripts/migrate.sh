#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/blinkmail}"
ENV_FILE="${ENV_FILE:-/etc/blinkmail/backend.env}"

if [[ -f "${ENV_FILE}" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
  set +a
fi

cd "${APP_DIR}"
npm --workspace=backend run db:migrate
