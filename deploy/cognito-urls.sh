#!/usr/bin/env bash
# Adds BoneSpin's addresses to the shared sign-in client's callback and
# sign-out URLs (tiledrop-web in pool tiledrop-players). update-user-pool-client
# replaces the whole client config, so this reads it first and sends every
# field back with the new URLs added. Safe to run more than once.
set -euo pipefail
POOL=us-east-2_2UIeWljMB
CLIENT=323b0msbllsogg9o3h0717nvvl
REGION=us-east-2
ADD='["https://bonespin.bapstack.com/","https://dev.bonespin.bapstack.com/","http://localhost:8788/"]'
CUR=$(aws cognito-idp describe-user-pool-client --region "$REGION" --user-pool-id "$POOL" --client-id "$CLIENT" --query UserPoolClient --output json)
echo "$CUR" > "/tmp/tiledrop-web-client-$(date +%s).json"   # a copy to roll back from
NEW=$(echo "$CUR" | jq --argjson add "$ADD" '
  .CallbackURLs = ((.CallbackURLs // []) + $add | unique)
  | .LogoutURLs = ((.LogoutURLs // []) + $add | unique)
  | del(.CreationDate, .LastModifiedDate, .ClientSecret)')
aws cognito-idp update-user-pool-client --region "$REGION" --cli-input-json "$NEW" > /dev/null
aws cognito-idp describe-user-pool-client --region "$REGION" --user-pool-id "$POOL" --client-id "$CLIENT" \
  --query 'UserPoolClient.[CallbackURLs, LogoutURLs]' --output json
