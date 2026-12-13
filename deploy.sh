#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Profile Curator — Google Apps Script Deployment Script
#
# Usage:
#   ./deploy.sh                           # Push & create/update Web App deployment
#   ./deploy.sh --new                     # Push & create a brand-new deployment URL
#   ./deploy.sh --reauth                  # Force fresh clasp Google OAuth login
#   ./deploy.sh --description "v1.1"      # Custom deployment description
#   ./deploy.sh --open                    # Open the Apps Script project in browser
# ==============================================================================

PROJECT_TITLE="Profile Curator"
ROOT_DIR="src"
DEPLOYMENT_ID_FILE=".deployment-id"
FORCE_NEW=false
FORCE_REAUTH=false
OPEN_AFTER=false
DESCRIPTION="Profile Curator deploy $(date -u +'%Y-%m-%d %H:%M UTC')"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --new)
      FORCE_NEW=true
      shift
      ;;
    --reauth)
      FORCE_REAUTH=true
      shift
      ;;
    --open)
      OPEN_AFTER=true
      shift
      ;;
    --description|-d)
      DESCRIPTION="${2:-$DESCRIPTION}"
      shift 2
      ;;
    --help|-h)
      sed -n '4,14p' "$0"
      exit 0
      ;;
    *)
      echo "Unknown option: $1"
      exit 1
      ;;
  esac
done

# Ensure Node.js & npm are installed
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Error: Node.js and npm are required. Please install Node.js (v18+) first."
  exit 1
fi

# Resolve clasp command (global, local node_modules, or npx)
run_clasp() {
  if command -v clasp >/dev/null 2>&1; then
    clasp "$@"
  elif [[ -x "./node_modules/.bin/clasp" ]]; then
    ./node_modules/.bin/clasp "$@"
  else
    npx --yes @google/clasp "$@"
  fi
}

# Clear stale credentials and trigger interactive Google OAuth login
reauthenticate_clasp() {
  echo "      Clearing stale clasp credentials and starting fresh login..."
  run_clasp logout >/dev/null 2>&1 || true
  rm -f "${HOME}/.clasprc.json"
  run_clasp login
}

# Run a clasp command and auto-recover once on Google Workspace invalid_rapt / invalid_grant errors
run_clasp_with_reauth() {
  local output=""
  local status=0

  set +e
  output="$(run_clasp "$@" 2>&1)"
  status=$?
  set -e

  if [[ ${status} -ne 0 ]] && echo "${output}" | grep -Eq 'invalid_rapt|invalid_grant'; then
    echo "      Google Workspace OAuth session expired (invalid_rapt/invalid_grant)." >&2
    reauthenticate_clasp >&2
    set +e
    output="$(run_clasp "$@" 2>&1)"
    status=$?
    set -e
  fi

  echo "${output}"
  return ${status}
}

echo "============================================================"
echo "  Deploying: ${PROJECT_TITLE}"
echo "============================================================"

# 1. Verify clasp authentication
if [[ "${FORCE_REAUTH}" == "true" ]]; then
  echo "[1/4] Forcing fresh clasp login (--reauth)..."
  reauthenticate_clasp
elif [[ ! -f "${HOME}/.clasprc.json" ]]; then
  echo "[1/4] Not logged in to Google Apps Script (clasp). Launching login..."
  run_clasp login
else
  echo "[1/4] clasp credentials detected."
fi

# 2. Create Apps Script project if .clasp.json is missing or still uses placeholder scriptId
NEEDS_CREATE=false
if [[ ! -f ".clasp.json" ]]; then
  NEEDS_CREATE=true
elif grep -q '"YOUR_SCRIPT_ID_HERE"' .clasp.json || grep -Eq '"scriptId"[[:space:]]*:[[:space:]]*""' .clasp.json; then
  NEEDS_CREATE=true
fi

if [[ "${NEEDS_CREATE}" == "true" ]]; then
  echo "[2/4] No configured scriptId found. Creating Apps Script project '${PROJECT_TITLE}'..."
  rm -f .clasp.json
  run_clasp_with_reauth create --title "${PROJECT_TITLE}" --type webapp --rootDir "${ROOT_DIR}"
else
  echo "[2/4] Existing Apps Script project detected (.clasp.json)."
fi

# 3. Push source files from src/
echo "[3/4] Pushing source files from ./${ROOT_DIR}..."
run_clasp_with_reauth push --force

# 4. Deploy or update Web App deployment
echo "[4/4] Deploying Web App..."
DEPLOY_OUTPUT=""

if [[ "${FORCE_NEW}" == "false" && -f "${DEPLOYMENT_ID_FILE}" ]]; then
  EXISTING_ID="$(tr -d '[:space:]' < "${DEPLOYMENT_ID_FILE}")"
  if [[ -n "${EXISTING_ID}" ]]; then
    echo "      Updating existing deployment: ${EXISTING_ID}"
    DEPLOY_OUTPUT="$(run_clasp_with_reauth deploy --deploymentId "${EXISTING_ID}" --description "${DESCRIPTION}")"
  fi
fi

if [[ -z "${DEPLOY_OUTPUT}" ]]; then
  echo "      Creating new Web App deployment..."
  DEPLOY_OUTPUT="$(run_clasp_with_reauth deploy --description "${DESCRIPTION}")"
fi

echo "${DEPLOY_OUTPUT}"

# Extract deployment ID (AKfycb...)
NEW_DEPLOYMENT_ID="$(echo "${DEPLOY_OUTPUT}" | grep -Eo 'AKfycb[a-zA-Z0-9_-]+' | head -n 1 || true)"

if [[ -n "${NEW_DEPLOYMENT_ID}" ]]; then
  echo "${NEW_DEPLOYMENT_ID}" > "${DEPLOYMENT_ID_FILE}"
  WEB_APP_URL="https://script.google.com/macros/s/${NEW_DEPLOYMENT_ID}/exec"
  echo ""
  echo "============================================================"
  echo "  Deployment Successful!"
  echo "  Deployment ID : ${NEW_DEPLOYMENT_ID}"
  echo "  Web App URL   : ${WEB_APP_URL}"
  echo "============================================================"
else
  echo ""
  echo "Deployment completed. Run 'npx @google/clasp deployments' to view the Web App URL."
fi

if [[ "${OPEN_AFTER}" == "true" ]]; then
  run_clasp open
fi
