#!/usr/bin/env bash
# Proves env-validator.sh never executes .env contents.
# With the old `source`-based loader this test FAILS (the payload runs).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VALIDATOR="${SCRIPT_DIR}/env-validator.sh"

TMP="$(mktemp -d)"
trap 'rm -rf "${TMP}"' EXIT
MARKER="${TMP}/pwned"

cat > "${TMP}/.env" <<'EOF'
APP_NAME="Test App"
APP_ENV=production
APP_KEY=base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=
APP_URL=https://example.test
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=test
DB_USERNAME=test
EOF
# Literal command-substitution payload — printf keeps it unexpanded.
printf 'DB_PASSWORD="$(touch %s)"\n' "${MARKER}" >> "${TMP}/.env"

"${VALIDATOR}" -e "${TMP}/.env" -q -o "${TMP}/report.json" || true

if [[ -e "${MARKER}" ]]; then
    echo "FAIL: .env contents were executed (marker created at ${MARKER})" >&2
    exit 1
fi

grep -q 'required_var' "${TMP}/report.json"

echo "env-validator injection test OK"
