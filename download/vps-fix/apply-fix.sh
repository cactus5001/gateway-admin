#!/bin/bash
# =============================================================================
# LogicPay VPS Build Fix — adds the missing signup-view.tsx to the VPS repo
# and triggers a Coolify redeploy.
#
# Run on the VPS (148.230.99.156) as root, from the directory that contains
# the LogicPay git repo (the one Coolify pulls from).
#
# Usage:
#   1. Upload this script + signup-view.tsx + 0001-add-signup-view.patch to
#      the VPS (e.g. /tmp/vps-fix/)
#   2. cd into the LogicPay repo root on the VPS
#   3. bash /tmp/vps-fix/apply-fix.sh
# =============================================================================
set -euo pipefail

FIX_DIR="${FIX_DIR:-/tmp/vps-fix}"
COOLIFY_URL="http://localhost:8000"
API_TOKEN="7|w06cfJSsVwb3nDSlD4FzwudmLhoF63T7I5ShFfrp4bb9cc6f"
APP_UUID="ox14fraoz9zrhlt7wpktowsk"
AUTH="Authorization: Bearer $API_TOKEN"

echo "============================================================"
echo "LogicPay VPS Build Fix — missing signup-view.tsx"
echo "============================================================"

# ---- Step 1: Locate the LogicPay git repo ----
echo ""
echo "[Step 1] Locating LogicPay git repo..."
REPO_DIR=""
for candidate in \
  /data/coolify/applications/$APP_UUID \
  /var/www/logicpay \
  /root/logicpay \
  /home/*/logicpay; do
  if [ -d "$candidate/.git" ]; then
    REPO_DIR="$candidate"
    break
  fi
done

if [ -z "$REPO_DIR" ]; then
  echo "  Could not auto-locate the repo."
  echo "  Enter the absolute path to the LogicPay git repo root:"
  read -r REPO_DIR
fi

if [ ! -d "$REPO_DIR/.git" ]; then
  echo "  ERROR: '$REPO_DIR' is not a git repository."
  exit 1
fi
echo "  Found repo: $REPO_DIR"

# ---- Step 2: Apply the patch ----
echo ""
echo "[Step 2] Applying the missing-file patch..."
cd "$REPO_DIR"

if [ -f src/components/gateway/views/signup-view.tsx ]; then
  echo "  signup-view.tsx already exists in the repo. Nothing to patch."
else
  if git apply --check "$FIX_DIR/0001-add-signup-view.patch" 2>/dev/null; then
    git apply "$FIX_DIR/0001-add-signup-view.patch"
    echo "  Patch applied."
  else
    echo "  Patch did not apply cleanly — copying file directly..."
    mkdir -p src/components/gateway/views
    cp "$FIX_DIR/signup-view.tsx" src/components/gateway/views/signup-view.tsx
    echo "  File copied."
  fi
fi

git add src/components/gateway/views/signup-view.tsx
if git diff --cached --quiet; then
  echo "  No changes to commit (file already present and unchanged)."
else
  git commit -m "fix: add missing signup-view.tsx (resolves e07255b build break)"
  echo "  Committed."
fi

# ---- Step 3: Push to origin ----
echo ""
echo "[Step 3] Pushing to origin..."
if git remote get-url origin >/dev/null 2>&1; then
  git push origin HEAD 2>&1 | sed 's/^/  /' || echo "  (push failed — you may need to push manually)"
else
  echo "  No 'origin' remote configured. Push manually after this script."
fi

# ---- Step 4: Trigger Coolify redeploy ----
echo ""
echo "[Step 4] Triggering Coolify redeploy..."
DEPLOY_RESP=$(curl -sS -X POST "$COOLIFY_URL/api/v1/applications/$APP_UUID/start" \
    -H "$AUTH" -H "Content-Type: application/json" 2>&1 || echo "{}")
echo "  Response: $DEPLOY_RESP"

DEPLOY_UUID=$(echo "$DEPLOY_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin).get('deployment_uuid',''))" 2>/dev/null || echo "")

if [ -z "$DEPLOY_UUID" ]; then
  echo "  Could not get deployment UUID. Trigger redeploy manually in Coolify UI."
  exit 0
fi
echo "  Deployment UUID: $DEPLOY_UUID"

# ---- Step 5: Monitor (up to 6 min) ----
echo ""
echo "[Step 5] Monitoring build (max 6 minutes)..."
START_TIME=$(date +%s)
MAX_WAIT=360
FINAL_STATUS="unknown"
for i in $(seq 1 24); do
  sleep 15
  ELAPSED=$(($(date +%s) - START_TIME))
  STATUS_RESP=$(curl -sS "$COOLIFY_URL/api/v1/deployments/$DEPLOY_UUID" -H "$AUTH" 2>/dev/null || echo "{}")
  STATUS=$(echo "$STATUS_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin).get('status','unknown'))" 2>/dev/null || echo "unknown")
  echo "  [${ELAPSED}s] Status: $STATUS"
  if [ "$STATUS" = "successful" ] || [ "$STATUS" = "failed" ]; then
    FINAL_STATUS="$STATUS"
    break
  fi
  if [ "$ELAPSED" -ge "$MAX_WAIT" ]; then
    FINAL_STATUS="timeout"
    break
  fi
done

# ---- Step 6: Report ----
echo ""
echo "============================================================"
echo "RESULT: $(echo "$FINAL_STATUS" | tr '[:lower:]' '[:upper:]')"
echo "============================================================"
if [ "$FINAL_STATUS" = "successful" ]; then
  echo "✓ LogicPay redeployed successfully."
  echo "  URL: https://logicpay.org"
else
  echo "✗ Deploy did not finish as 'successful'. Check Coolify logs."
fi
