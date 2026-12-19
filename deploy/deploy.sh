#!/usr/bin/env bash
# Update the deployed checkout and restart the service.
# Run from the repo directory on the server (e.g. /srv/fluffy-server).
set -euo pipefail

git pull --ff-only
npm ci --omit=dev

# New files get your default group; the service user (fluffy) must be able to read them.
sudo chown -R "$USER":fluffy .
chmod -R g+rX,o-rwx .

sudo systemctl restart fluffy-server
sudo systemctl --no-pager status fluffy-server
