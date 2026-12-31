#!/usr/bin/env bash
set -euo pipefail

if [ -z "$PREFLIGHT_URL" ]; then
  echo "::error::PRODUCTION_API_URL is not set. Configure it as a repository variable."
  exit 1
fi

# Health endpoint lives at the API root (/api/v1/health), not under
# the /public route group. Strip a trailing /public segment first.
HEALTH_BASE="${PREFLIGHT_URL%/}"
HEALTH_BASE="${HEALTH_BASE%/public}"
HEALTH_URL="${HEALTH_BASE}/health"
echo "Checking production API health"

ATTEMPT=0
MAX_ATTEMPTS=${PREFLIGHT_MAX_ATTEMPTS}
TIMEOUT=${PREFLIGHT_TIMEOUT_SECONDS}

while (( ATTEMPT < MAX_ATTEMPTS )); do
  ATTEMPT=$((ATTEMPT + 1))
  echo "  Attempt $ATTEMPT/$MAX_ATTEMPTS..."

  # curl already writes 000 on transport errors. Replace the output on failure.
  HTTP_CODE=$(curl -s -o /dev/null -w '%{http_code}' \
    --max-time "$TIMEOUT" \
    --connect-timeout 5 \
    "$HEALTH_URL" 2>/dev/null) || HTTP_CODE=000

  case "$HTTP_CODE" in
    200|204)
      echo "  ✓ Backend healthy (HTTP $HTTP_CODE)"
      echo "preflight=ok" >> "$GITHUB_OUTPUT"
      exit 0
      ;;
    # Terminal failures — do not retry
    401|403|404|405)
      echo "::error::API health check failed with HTTP $HTTP_CODE. Check access policy and routing."
      echo "preflight=terminal" >> "$GITHUB_OUTPUT"
      exit 1
      ;;
    # Retryable failures
    000|408|429|500|502|503|504|522)
      echo "  ⚠ HTTP $HTTP_CODE (retryable)"
      if (( ATTEMPT < MAX_ATTEMPTS )); then
        BACKOFF=$((ATTEMPT * 3))
        echo "  Waiting ${BACKOFF}s before retry..."
        sleep "$BACKOFF"
      fi
      ;;
    # Any other code is terminal
    *)
      echo "::error::Preflight TERMINAL failure: unexpected HTTP $HTTP_CODE"
      echo "preflight=terminal" >> "$GITHUB_OUTPUT"
      exit 1
      ;;
  esac
done

echo "::error::Preflight exhausted all $MAX_ATTEMPTS attempts without a healthy response."
echo "preflight=exhausted" >> "$GITHUB_OUTPUT"
exit 1
