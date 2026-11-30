#!/usr/bin/env bash
# Usage: AUTH_CLIENT_ID=... redirect-uri.sh add|remove <uri>
set -euo pipefail
op=$1 uri=$2
app=${AUTH_CLIENT_ID:?}
current=$(az ad app show --id "$app" --query 'web.redirectUris' -o json)
if [[ $op == add ]]; then
  next=$(jq -c --arg u "$uri" '(. + [$u]) | unique' <<<"$current")
else
  next=$(jq -c --arg u "$uri" 'map(select(. != $u))' <<<"$current")
fi
[[ "$next" == "$(jq -c 'unique' <<<"$current")" && $op == add ]] && { echo "Already registered"; exit 0; }
id=$(az ad app show --id "$app" --query id -o tsv)
az rest --method PATCH --uri "https://graph.microsoft.com/v1.0/applications/$id" \
  --headers Content-Type=application/json --body "{\"web\":{\"redirectUris\":$next}}"
echo "$op $uri"
