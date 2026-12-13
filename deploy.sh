#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Profile Curator — Google Apps Script Deployment Script
#
# Usage:
#   ./deploy.sh                           # Push & create/update Web App deployment
#   ./deploy.sh --new                     # Push & create a brand-new deployment URL
#   ./deploy.sh --description "v1.1"      # Custom deployment description
#   ./deploy.sh --open                    # Open the Apps Script project in browser
# ==============================================================================

PROJECT_TITLE="Profile Curator"
ROOT_DIR="src"
DEPLOYMENT_ID_FILE=".deployment-id"
FORCE_NEW=false
OPEN_AFTER=false
DESCRIPTION="Profile Curator deploy $(date -u +'%Y-%m-%d %H:%M UTC')"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --new)
      FORCE_NEW=true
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
      sed -n '4,13p' "$0"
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

echo "============================================================"
echo "  Deploying: ${PROJECT_TITLE}"
echo "============================================================"

# 1. Verify clasp authentication
if [[ ! -f "${HOME}/.clasprc.json" ]]; then
  echo "[1/4] Not logged in to Google Apps Script (clasp). Launching login..."
  run_clasp login
else
  echo "[1/4] clasp credentials detected."
fi

# 2. Create Apps Script project if .clasp.json does not exist
if [[ ! -f ".clasp.json" ]]; then
  echo "[2/4] No .clasp.json found. Creating Apps Script project '${PROJECT_TITLE}'..."
  run_clasp create --title "${PROJECT_TITLE}" --type webapp --rootDir "${ROOT_DIR}"
else
  echo "[2/4] Existing Apps Script project detected (.clasp.json)."
fi

# 3. Push source files from src/
echo "[3/4] Pushing source files from ./${ROOT_DIR}..."
run_clasp push --force

# 4. Deploy or update Web App deployment
echo "[4/4] Deploying Web App..."
DEPLOY_OUTPUT=""

if [[ "${FORCE_NEW}" == "false" && -f "${DEPLOYMENT_ID_FILE}" ]]; then
  EXISTING_ID="$(tr -d '[:space:]' < "${DEPLOYMENT_ID_FILE}")"
  if [[ -n "${EXISTING_ID}" ]]; then
    echo "      Updating existing deployment: ${EXISTING_ID}"
    DEPLOY_OUTPUT="$(run_clasp deploy --deploymentId "${EXISTING_ID}" --description "${DESCRIPTION}")"
  fi
fi

if [[ -z "${DEPLOY_OUTPUT}" ]]; then
  echo "      Creating new Web App deployment..."
  DEPLOY_OUTPUT="$(run_clasp deploy --description "${DESCRIPTION}")"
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
