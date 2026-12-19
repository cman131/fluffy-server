#!/usr/bin/env bash
# Update the deployed checkout and restart the service.
# Run from the repo directory on the server (e.g. /srv/fluffy-server).
set -euo pipefail

git pull --ff-only
npm ci --omit=dev
sudo systemctl restart fluffy-server
sudo systemctl --no-pager status fluffy-server
