#!/usr/bin/env bash
# Deploy public/ to the BoneSpin Amplify app (manual uploads, not Git-connected).
# Usage: deploy/deploy.sh [dev|prod|both]   (default: both, the current rule)
# Needs the AWS CLI signed in to the BapStack account, plus zip and curl.
set -euo pipefail

APP_ID=d24tk6ozogzyvq
REGION=us-east-2
TARGET=${1:-both}
case "$TARGET" in
  dev) BRANCHES=(dev) ;;
  prod) BRANCHES=(prod) ;;
  both) BRANCHES=(dev prod) ;;
  *) echo "Usage: $0 [dev|prod|both]" >&2; exit 2 ;;
esac

ROOT=$(cd "$(dirname "$0")/.." && pwd)
if [ -n "$(git -C "$ROOT" status --porcelain -- public)" ]; then
  echo "public/ has uncommitted changes. Commit them first so the deploy matches git." >&2
  exit 1
fi

ZIP=$(mktemp -d)/site.zip
(cd "$ROOT/public" && zip -qr "$ZIP" .)

for BR in "${BRANCHES[@]}"; do
  read -r JOB URL < <(aws amplify create-deployment --region "$REGION" --app-id "$APP_ID" --branch-name "$BR" \
    --query '[jobId, zipUploadUrl]' --output text)
  curl -sf -X PUT -H 'Content-Type: application/zip' --data-binary @"$ZIP" "$URL" > /dev/null
  aws amplify start-deployment --region "$REGION" --app-id "$APP_ID" --branch-name "$BR" --job-id "$JOB" > /dev/null
  for _ in $(seq 1 30); do
    STATUS=$(aws amplify get-job --region "$REGION" --app-id "$APP_ID" --branch-name "$BR" --job-id "$JOB" \
      --query 'job.summary.status' --output text)
    case "$STATUS" in SUCCEED|FAILED|CANCELLED) break ;; esac
    sleep 4
  done
  echo "$BR: job $JOB $STATUS ($(git -C "$ROOT" rev-parse --short HEAD))"
  [ "$STATUS" = SUCCEED ] || exit 1
done
