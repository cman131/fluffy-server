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

# Older installs generated their nginx site from a template that aliased /stylesheets/ to
# this checkout. nginx (www-data) cannot read the checkout, so that location 403s and every
# page loses its CSS. Strip it from any site config that points at this checkout so Express
# serves the assets. A no-op once the config is clean.
remove_nginx_static_alias() {
  local filter="$PWD/deploy/strip-nginx-static-alias.awk"
  local config stripped backup changed=0
  local configs
  configs=$(sudo grep --recursive --files-with-matches --fixed-strings --no-messages \
    "alias $PWD/public/" /etc/nginx/sites-available /etc/nginx/conf.d || true)

  for config in $configs; do
    stripped=$(mktemp)
    sudo awk -f "$filter" "$config" > "$stripped"
    if cmp --silent "$stripped" "$config"; then
      rm -f "$stripped"
      continue
    fi
    backup="$config.bak-$(date +%Y%m%d%H%M%S)"
    sudo cp --preserve=all "$config" "$backup"
    sudo cp "$stripped" "$config"
    rm -f "$stripped"
    echo "Removed the nginx /stylesheets/ alias from $config (backup: $backup)."
    changed=1
  done

  [ "$changed" -eq 1 ] || return 0
  if sudo nginx -t; then
    sudo systemctl reload nginx
  else
    echo "nginx -t failed after editing; restoring the previous config." >&2
    for config in $configs; do
      backup=$(ls -1t "$config".bak-* 2>/dev/null | head -n 1 || true)
      [ -z "$backup" ] || sudo cp --preserve=all "$backup" "$config"
    done
    return 1
  fi
}

git pull --ff-only
npm ci --omit=dev

# New files get your default group; the service user (fluffy) must be able to read them.
sudo chown -R "$USER":fluffy .
chmod -R g+rX,o-rwx .

remove_nginx_static_alias

sudo systemctl restart "$SERVICE"
# status exits non-zero for a crashed unit; the health check below reports that with logs.
sudo systemctl --no-pager status "$SERVICE" || true
wait_until_healthy
