#!/usr/bin/env bash
# =============================================================================
# setup-keyvault.sh
# Populates Azure Key Vault secrets from a .env file.
#
# Usage:
#   ./infra/scripts/setup-keyvault.sh \
#     --env-file config/dev/.env \
#     --environment dev \
#     [--subscription <subscription-id>]
#
# Prerequisites:
#   - Azure CLI installed and logged in (az login)
#   - Caller must have "Key Vault Secrets Officer" role on the vault
#   - The Bicep infrastructure must already be deployed (vault must exist)
#
# The script reads each KEY=VALUE pair from the .env file and writes it to
# the vault as a secret named KEY (with underscores replaced by hyphens,
# matching the secret names defined in keyvault.bicep).
# =============================================================================

set -euo pipefail

# ── Colours ──────────────────────────────────────────────────────────────────
RED='\033[0;31m'
GRN='\033[0;32m'
YLW='\033[1;33m'
BLU='\033[0;34m'
NC='\033[0m'

log_info()  { echo -e "${BLU}[INFO]${NC}  $*"; }
log_ok()    { echo -e "${GRN}[OK]${NC}    $*"; }
log_warn()  { echo -e "${YLW}[WARN]${NC}  $*"; }
log_error() { echo -e "${RED}[ERROR]${NC} $*" >&2; }

# ── Defaults ─────────────────────────────────────────────────────────────────
ENV_FILE=""
ENVIRONMENT=""
SUBSCRIPTION_ID=""
DRY_RUN=false

# ── Arg parsing ──────────────────────────────────────────────────────────────
usage() {
  echo "Usage: $0 --env-file <path> --environment <dev|staging|prod> [--subscription <id>] [--dry-run]"
  exit 1
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --env-file)      ENV_FILE="$2";        shift 2 ;;
    --environment)   ENVIRONMENT="$2";     shift 2 ;;
    --subscription)  SUBSCRIPTION_ID="$2"; shift 2 ;;
    --dry-run)       DRY_RUN=true;         shift   ;;
    -h|--help)       usage ;;
    *) log_error "Unknown argument: $1"; usage ;;
  esac
done

# ── Validate inputs ───────────────────────────────────────────────────────────
[[ -z "$ENV_FILE" ]]    && { log_error "--env-file is required";    usage; }
[[ -z "$ENVIRONMENT" ]] && { log_error "--environment is required"; usage; }
[[ ! -f "$ENV_FILE" ]]  && { log_error "File not found: $ENV_FILE"; exit 1; }

case "$ENVIRONMENT" in
  dev|staging|prod) ;;
  *) log_error "Invalid environment: $ENVIRONMENT (must be dev, staging, or prod)"; exit 1 ;;
esac

# ── Set subscription if provided ─────────────────────────────────────────────
if [[ -n "$SUBSCRIPTION_ID" ]]; then
  log_info "Setting subscription: $SUBSCRIPTION_ID"
  az account set --subscription "$SUBSCRIPTION_ID"
fi

CURRENT_SUB=$(az account show --query id -o tsv)
log_info "Using subscription: $CURRENT_SUB"

# ── Discover Key Vault name ───────────────────────────────────────────────────
RG="rg-molokai-ria-${ENVIRONMENT}"
log_info "Looking up Key Vault in resource group: $RG"

KV_NAME=$(az keyvault list \
  --resource-group "$RG" \
  --query "[0].name" \
  -o tsv 2>/dev/null || echo "")

if [[ -z "$KV_NAME" ]]; then
  log_error "No Key Vault found in resource group $RG"
  log_error "Ensure the Bicep infrastructure has been deployed first."
  exit 1
fi

log_ok "Found Key Vault: $KV_NAME"
KV_URI=$(az keyvault show --name "$KV_NAME" --query "properties.vaultUri" -o tsv)
log_info "Key Vault URI: $KV_URI"

# ── Check current identity has Secrets Officer ────────────────────────────────
CURRENT_UPN=$(az ad signed-in-user show --query "userPrincipalName" -o tsv 2>/dev/null || \
              az account show --query "user.name" -o tsv)
log_info "Running as: $CURRENT_UPN"

# ── Secrets to populate (map ENV var name -> KV secret name) ─────────────────
declare -A SECRET_MAP=(
  ["PPLX_API_KEY_MOLOKAI"]="PPLX-API-KEY-MOLOKAI"
  ["HUBSPOT_API_KEY"]="HUBSPOT-API-KEY"
  ["HUBSPOT_PORTAL_ID"]="HUBSPOT-PORTAL-ID"
  ["M365_CLIENT_SECRET"]="M365-CLIENT-SECRET"
  ["COSMOS_CONNECTION_STRING"]="COSMOS-CONNECTION-STRING"
  ["COSMOS_KEY"]="COSMOS-CONNECTION-STRING"  # fallback alias
  ["AZURE_OPENAI_KEY"]="AZURE-OPENAI-KEY"
  ["BLOB_STORAGE_CONNECTION_STRING"]="BLOB-STORAGE-CONNECTION-STRING"
  ["ENTRA_B2C_CLIENT_SECRET"]="ENTRA-B2C-CLIENT-SECRET"
)

# ── Parse .env file ───────────────────────────────────────────────────────────
declare -A ENV_VARS

while IFS= read -r line || [[ -n "$line" ]]; do
  # Skip comments and blank lines
  [[ "$line" =~ ^[[:space:]]*# ]] && continue
  [[ -z "${line// }" ]] && continue

  # KEY=VALUE (may have inline comment; values may be quoted)
  if [[ "$line" =~ ^([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]]; then
    KEY="${BASH_REMATCH[1]}"
    VAL="${BASH_REMATCH[2]}"

    # Strip surrounding quotes
    VAL="${VAL%\"}"
    VAL="${VAL#\"}"
    VAL="${VAL%\'}"
    VAL="${VAL#\'}"

    # Skip placeholders
    if [[ "$VAL" =~ ^"<".*">"$ ]] || [[ "$VAL" == *"PLACEHOLDER"* ]]; then
      log_warn "Skipping placeholder: $KEY"
      continue
    fi

    ENV_VARS["$KEY"]="$VAL"
  fi
done < "$ENV_FILE"

# ── Write secrets to Key Vault ────────────────────────────────────────────────
SUCCESS_COUNT=0
SKIP_COUNT=0
ERROR_COUNT=0

log_info "Writing secrets to Key Vault $KV_NAME ..."
echo "────────────────────────────────────────────────────"

for ENV_KEY in "${!SECRET_MAP[@]}"; do
  KV_SECRET_NAME="${SECRET_MAP[$ENV_KEY]}"

  if [[ -z "${ENV_VARS[$ENV_KEY]+isset}" ]]; then
    log_warn "Skipping $KV_SECRET_NAME — $ENV_KEY not found in .env file"
    ((SKIP_COUNT++))
    continue
  fi

  SECRET_VALUE="${ENV_VARS[$ENV_KEY]}"

  if $DRY_RUN; then
    log_info "[DRY-RUN] Would set secret: $KV_SECRET_NAME = ${SECRET_VALUE:0:6}***"
    ((SUCCESS_COUNT++))
    continue
  fi

  # Check if secret already exists and compare (avoid unnecessary writes)
  EXISTING=$(az keyvault secret show \
    --vault-name "$KV_NAME" \
    --name "$KV_SECRET_NAME" \
    --query "value" -o tsv 2>/dev/null || echo "__NOT_FOUND__")

  if [[ "$EXISTING" == "$SECRET_VALUE" ]]; then
    log_ok "Unchanged: $KV_SECRET_NAME"
    ((SUCCESS_COUNT++))
    continue
  fi

  if az keyvault secret set \
    --vault-name "$KV_NAME" \
    --name "$KV_SECRET_NAME" \
    --value "$SECRET_VALUE" \
    --output none 2>&1; then
    log_ok "Set: $KV_SECRET_NAME"
    ((SUCCESS_COUNT++))
  else
    log_error "Failed to set: $KV_SECRET_NAME"
    ((ERROR_COUNT++))
  fi
done

echo "────────────────────────────────────────────────────"
log_info "Summary: ${SUCCESS_COUNT} set, ${SKIP_COUNT} skipped, ${ERROR_COUNT} errors"

if [[ $ERROR_COUNT -gt 0 ]]; then
  log_error "Completed with errors. Check output above."
  exit 1
fi

log_ok "Key Vault population complete."

# ── Restart App Services to reload Key Vault references ──────────────────────
if ! $DRY_RUN; then
  log_info "Restarting App Services in $RG to reload Key Vault references..."

  APP_NAMES=$(az webapp list \
    --resource-group "$RG" \
    --query "[].name" \
    -o tsv)

  for APP in $APP_NAMES; do
    log_info "Restarting: $APP"
    az webapp restart --name "$APP" --resource-group "$RG" --output none
    log_ok "Restarted: $APP"
  done
fi

log_ok "Done."
