#!/usr/bin/env bash
# One-time setup. Run as someone who can create app registrations and grant
# admin consent, with Owner on the subscription. Safe to re-run.
#
#   RG=rg-qualco-wordle GITHUB_REPO=Q-UK/TheDailyQ ./infra/scripts/bootstrap.sh
set -euo pipefail

RG=${RG:-rg-qualco-wordle}
LOCATION=${LOCATION:-uksouth}
GITHUB_REPO=${GITHUB_REPO:?set GITHUB_REPO=owner/repo}
AUTH_APP_NAME=${AUTH_APP_NAME:-"The Daily Q"}
DEPLOY_APP_NAME=${DEPLOY_APP_NAME:-"The Daily Q - GitHub deploy"}

TENANT_ID=$(az account show --query tenantId -o tsv)
SUB_ID=$(az account show --query id -o tsv)
echo "Tenant $TENANT_ID, subscription $SUB_ID"

az group create -n "$RG" -l "$LOCATION" -o none

app_id_by_name() { az ad app list --display-name "$1" --query '[0].appId' -o tsv; }

# 1. Sign-in app (single tenant, ID tokens for SWA custom auth).
AUTH_APP_ID=$(app_id_by_name "$AUTH_APP_NAME")
if [[ -z "$AUTH_APP_ID" ]]; then
  AUTH_APP_ID=$(az ad app create --display-name "$AUTH_APP_NAME" \
    --sign-in-audience AzureADMyOrg --enable-id-token-issuance true \
    --query appId -o tsv)
  az ad sp create --id "$AUTH_APP_ID" -o none
fi
AUTH_SECRET=$(az ad app credential reset --id "$AUTH_APP_ID" --display-name github-actions \
  --years 1 --append --query password -o tsv)

# 2. Deploy identity, federated to GitHub Actions (no stored secret).
DEPLOY_APP_ID=$(app_id_by_name "$DEPLOY_APP_NAME")
if [[ -z "$DEPLOY_APP_ID" ]]; then
  DEPLOY_APP_ID=$(az ad app create --display-name "$DEPLOY_APP_NAME" --query appId -o tsv)
  az ad sp create --id "$DEPLOY_APP_ID" -o none
fi
DEPLOY_SP_OID=$(az ad sp show --id "$DEPLOY_APP_ID" --query id -o tsv)

# GitHub may use the immutable format (repo:owner@id/name@id), so ask it.
SUB_PREFIX=$(gh api "repos/$GITHUB_REPO/actions/oidc/customization/sub" --jq .sub_claim_prefix 2>/dev/null || true)
SUB_PREFIX=${SUB_PREFIX:-"repo:$GITHUB_REPO"}
echo "GitHub OIDC subject prefix: $SUB_PREFIX"

# Jobs that use a GitHub environment get an environment:<name> subject.
for subject in "environment:production" "environment:preview"; do
  name="gh-${subject//[:\/]/-}"
  az ad app federated-credential create --id "$DEPLOY_APP_ID" --parameters "{
    \"name\": \"$name\", \"issuer\": \"https://token.actions.githubusercontent.com\",
    \"subject\": \"$SUB_PREFIX:$subject\", \"audiences\": [\"api://AzureADTokenExchange\"]
  }" -o none 2>/dev/null || echo "Federated credential $name already exists"
done

az role assignment create --assignee-object-id "$DEPLOY_SP_OID" --assignee-principal-type ServicePrincipal \
  --role Contributor --scope "/subscriptions/$SUB_ID/resourceGroups/$RG" -o none

cat <<OUT

Done. Add these GitHub Actions secrets (Settings > Secrets and variables > Actions):

  AZURE_TENANT_ID           $TENANT_ID
  AZURE_SUBSCRIPTION_ID     $SUB_ID
  AZURE_CLIENT_ID           $DEPLOY_APP_ID
  AZURE_RESOURCE_GROUP      $RG
  AUTH_CLIENT_ID            $AUTH_APP_ID
  AUTH_CLIENT_SECRET        $AUTH_SECRET
  SQL_APP_PASSWORD          <generate a strong password>
  SQL_ENTRA_ADMIN_LOGIN     <Entra group name for SQL admins>
  SQL_ENTRA_ADMIN_OBJECT_ID <that group's object ID>

The auth client secret expires in 1 year. Then run the "Infra" workflow, and
add https://<swaHostname>/.auth/login/aad/callback as a Web redirect URI on
"$AUTH_APP_NAME" (the workflow prints swaHostname). Redirect URIs are managed
by hand; each PR's job summary shows the preview callback to add.
OUT
