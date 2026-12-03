#!/usr/bin/env bash
# Opens (or closes) the Azure SQL firewall for this GitHub runner's public IP, so
# migrations can run. The server only admits Azure IPs, and GitHub-hosted runners
# are not always on Azure. The rule is named per run and job, and closed afterwards
# (the close step runs with if: always(), including on failure or cancellation).
#
# Usage: sql-firewall.sh open|close   (needs RESOURCE_GROUP; az already logged in)
set -euo pipefail

action=${1:?open or close}
rg=${RESOURCE_GROUP:?RESOURCE_GROUP not set}
server=$(az sql server list -g "$rg" --query '[0].name' -o tsv)
rule="gh-${GITHUB_RUN_ID:-local}-${GITHUB_RUN_ATTEMPT:-1}-${GITHUB_JOB:-job}"

case "$action" in
  open)
    ip=$(curl -fsS --retry 3 https://api.ipify.org)
    [[ $ip =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "::error::Couldn't get the runner's IP (got '$ip')"; exit 1; }
    az sql server firewall-rule create -g "$rg" -s "$server" -n "$rule" --start-ip-address "$ip" --end-ip-address "$ip" -o none
    echo "Opened $server to $ip ($rule)"
    ;;
  close)
    az sql server firewall-rule delete -g "$rg" -s "$server" -n "$rule" -o none 2>/dev/null || true
    echo "Closed $rule"
    ;;
  *) echo "Usage: $0 open|close"; exit 2 ;;
esac
