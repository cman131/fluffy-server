#!/usr/bin/env bash
# Update the deployed checkout and restart the service.
# Works from any directory: it always acts on the checkout that contains this script.
set -euo pipefail

SERVICE=fluffy-server
HEALTH_TIMEOUT_SECONDS=15

cd "$(dirname "${BASH_SOURCE[0]}")/.."

PREVIOUS_COMMIT=$(git rev-parse HEAD)

# On any failure, say how to get back to the commit that was deployed before this run.
print_rollback_hint() {
  local status=$?
  if [ "$status" -ne 0 ]; then
    echo >&2
    echo "Deploy failed (exit $status). To roll back to the previous version:" >&2
    echo "  git reset --hard $PREVIOUS_COMMIT && npm ci --omit=dev && sudo systemctl restart $SERVICE" >&2
  fi
}
trap print_rollback_hint EXIT

# The listen port comes from the systemd unit so it can't drift from the real service.
service_port() {
  local port
  port=$(systemctl show --property=Environment --value "$SERVICE" | grep -oE '(^| )PORT=[0-9]+' | grep -oE '[0-9]+$' || true)
  echo "${port:-3101}"
}

wait_until_healthy() {
  local url="http://127.0.0.1:$(service_port)/"
  local attempt
  for ((attempt = 1; attempt <= HEALTH_TIMEOUT_SECONDS; attempt++)); do
    if curl --silent --fail --output /dev/null "$url"; then
      echo "Healthy: $url responded after $attempt attempt(s)."
      return 0
    fi
    sleep 1
  done
  echo "Not healthy: $url did not respond within ${HEALTH_TIMEOUT_SECONDS}s. Recent logs:" >&2
  sudo journalctl --unit "$SERVICE" --lines 30 --no-pager >&2 || true
  return 1
}

git pull --ff-only
npm ci --omit=dev

# New files get your default group; the service user (fluffy) must be able to read them.
sudo chown -R "$USER":fluffy .
chmod -R g+rX,o-rwx .

sudo systemctl restart "$SERVICE"
# status exits non-zero for a crashed unit; the health check below reports that with logs.
sudo systemctl --no-pager status "$SERVICE" || true
wait_until_healthy
