#!/usr/bin/env bash
# Deploy a git ref (default: main) of the BoneSpin game server to the TileDrop
# Lightsail instance. Games in progress are saved and carry on after the restart.
#   deploy/deploy-server.sh [dev|prod|both] [ref]   (default: both, the current rule)
# Needs the Caddy routes for /bonespin/ and /bonespin-dev/ (Caddyfile in
# tuckerbrennan/bapstackgames, applied by its deploy/deploy-server.sh).
set -euo pipefail
TARGET=${1:-both}
REF=${2:-main}
case "$TARGET" in
  dev) ENVS="dev" ;;
  prod) ENVS="prod" ;;
  both) ENVS="dev prod" ;;
  *) echo "Usage: $0 [dev|prod|both] [ref]" >&2; exit 2 ;;
esac
HOST=ubuntu@77.113.21.183
KEY=${KEY:-$HOME/.ssh/lightsail-us-east-2.pem}
cd "$(git rev-parse --show-toplevel)"
for ENV in $ENVS; do
  git archive --format=tar "$REF" server public deploy | ssh -i "$KEY" "$HOST" "
    set -e
    id bonespin >/dev/null 2>&1 || sudo useradd --system --no-create-home --shell /usr/sbin/nologin bonespin
    rm -rf /tmp/bonespin-$ENV && mkdir -p /tmp/bonespin-$ENV && tar -x -C /tmp/bonespin-$ENV
    cd /tmp/bonespin-$ENV/server && npm ci --omit=dev --no-audit --no-fund >/dev/null
    sudo mkdir -p /opt/bonespin && sudo rm -rf /opt/bonespin/$ENV.old
    [ -d /opt/bonespin/$ENV ] && sudo mv /opt/bonespin/$ENV /opt/bonespin/$ENV.old
    sudo mv /tmp/bonespin-$ENV /opt/bonespin/$ENV && sudo chown -R root:root /opt/bonespin/$ENV
    sudo cp /opt/bonespin/$ENV/deploy/bonespin@.service /etc/systemd/system/bonespin@.service
    sudo systemctl daemon-reload && sudo systemctl enable bonespin@$ENV >/dev/null 2>&1 && sudo systemctl restart bonespin@$ENV
    sleep 1; systemctl is-active bonespin@$ENV
  "
  echo "Deployed $(git rev-parse --short "$REF") to the BoneSpin $ENV game server."
done
