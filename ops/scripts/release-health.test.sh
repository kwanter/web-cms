#!/usr/bin/env bash
# Run the real health check against deterministic curl and sleep doubles.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
export PATH="$temp:$PATH" GITHUB_OUTPUT="$temp/outputs" RECORD="$temp/calls"
export PREFLIGHT_URL=https://fixture.invalid/api/v1/public/ PREFLIGHT_MAX_ATTEMPTS=7 PREFLIGHT_TIMEOUT_SECONDS=10
cat > "$temp/curl" <<'BASH'
#!/usr/bin/env bash
set -eu
[[ "${!#}" == https://fixture.invalid/api/v1/health ]] || exit 2
echo call >> "$RECORD"
code="$(sed -n "$(wc -l < "$RECORD" | tr -d ' ')p" "$RECORD.codes")"
printf %s "$code"
if [[ "$code" == 000 ]]; then exit 7; fi
BASH
printf '#!/usr/bin/env bash\nexit 0\n' > "$temp/sleep"
chmod +x "$temp/curl" "$temp/sleep"

check() {
    local expected="$1" attempts="$2" status=0
    shift 2
    : > "$RECORD"
    : > "$GITHUB_OUTPUT"
    printf '%s\n' "$@" > "$RECORD.codes"
    bash "$here/release-health.sh" > "$temp/log" 2>&1 || status=$?
    if ! grep -Fxq "preflight=$expected" "$GITHUB_OUTPUT" || [[ $(wc -l < "$RECORD") -ne $attempts ]]; then
        cat "$temp/log" >&2
        exit 1
    fi
    if [[ "$expected" == ok ]]; then [[ "$status" == 0 ]]; else [[ "$status" == 1 ]]; fi
}
check ok 2 000 200
check ok 2 503 204
check ok 2 522 200
check terminal 1 401 200
check terminal 1 403 200
check terminal 1 301 200
check exhausted 7 503 503 503 503 503 503 503
echo 'Release health checks passed'
