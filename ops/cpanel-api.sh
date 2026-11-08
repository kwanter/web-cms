#!/usr/bin/env bash
# ops/cpanel-api.sh — call cPanel UAPI (read/write modules) from this workstation.
#
# Egress caveat: this network cannot reach 103.58.102.40 on 2083/443 (only :80
# passes), so the call is tunnelled over SSH unless CPANEL_TUNNEL_HOST is empty.
# TLS is still verified against CPANEL_HOST via curl --resolve.
#
# Usage:  ops/cpanel-api.sh <Module>/<function> [query-string]
#   ops/cpanel-api.sh Variables/get_user_information
#   ops/cpanel-api.sh Fileman/list_files 'dir=/home/pntanahf/public_html'
#
# For multi-call work (upload → extract → restart across roots) pre-open the
# forward once and the wrapper reuses it instead of paying an SSH handshake per
# call: ssh -N -L 127.0.0.1:18443:103.58.102.40:2083 devragrin &
#
# Credentials and connection defaults come from $CPANEL_ENV_FILE
# (default ~/.cpanel-api.env, mode 600): CPANEL_USER, CPANEL_TOKEN,
# CPANEL_HOST, CPANEL_TARGET, CPANEL_PORT, CPANEL_TUNNEL_HOST, CPANEL_TUNNEL_PORT.
set -euo pipefail

ENV_FILE="${CPANEL_ENV_FILE:-$HOME/.cpanel-api.env}"
if [ ! -r "$ENV_FILE" ]; then
    echo "cpanel-api: cannot read credentials file $ENV_FILE" >&2
    exit 2
fi
set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a

: "${CPANEL_USER:?CPANEL_USER not set in $ENV_FILE}"
: "${CPANEL_TOKEN:?CPANEL_TOKEN not set in $ENV_FILE}"
CPANEL_HOST="${CPANEL_HOST:-web8-cpn.neohosting.id}"
CPANEL_TARGET="${CPANEL_TARGET:-103.58.102.40}"
CPANEL_PORT="${CPANEL_PORT:-2083}"
CPANEL_TUNNEL_HOST="${CPANEL_TUNNEL_HOST:-}"
CPANEL_TUNNEL_PORT="${CPANEL_TUNNEL_PORT:-18443}"

if [ $# -lt 1 ]; then
    echo "usage: $0 <Module>/<function> [query-string]" >&2
    exit 2
fi

path="$1"
query="${2:-}"

tunnel_pid=""
body_file=""
cleanup() {
    [ -n "$tunnel_pid" ] && kill "$tunnel_pid" 2>/dev/null || true
    [ -n "$body_file" ] && rm -f "$body_file"
}
trap cleanup EXIT

if [ -n "$CPANEL_TUNNEL_HOST" ]; then
    if ! nc -z 127.0.0.1 "$CPANEL_TUNNEL_PORT" 2>/dev/null; then
        ssh -N -o BatchMode=yes -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 \
            -L "127.0.0.1:${CPANEL_TUNNEL_PORT}:${CPANEL_TARGET}:${CPANEL_PORT}" \
            "$CPANEL_TUNNEL_HOST" &
        tunnel_pid=$!
        for _ in $(seq 1 40); do
            nc -z 127.0.0.1 "$CPANEL_TUNNEL_PORT" 2>/dev/null && break
            sleep 0.25
        done
        if ! nc -z 127.0.0.1 "$CPANEL_TUNNEL_PORT" 2>/dev/null; then
            echo "cpanel-api: SSH tunnel via $CPANEL_TUNNEL_HOST did not open port $CPANEL_TUNNEL_PORT" >&2
            exit 3
        fi
    fi
    base="https://${CPANEL_HOST}:${CPANEL_TUNNEL_PORT}"
    resolve=(--resolve "${CPANEL_HOST}:${CPANEL_TUNNEL_PORT}:127.0.0.1")
else
    base="https://${CPANEL_HOST}:${CPANEL_PORT}"
    resolve=()
fi

url="${base}/execute/${path}"
[ -n "$query" ] && url="${url}?${query}"

# Capture the body in a file, not in $(...): a failing curl must not abort the
# script before the body is shown, and raw module output (get_file_content,
# binary downloads) must survive without newline or NUL mangling.
body_file="$(mktemp "${TMPDIR:-/tmp}/cpanel-api.XXXXXX")"
curl_rc=0
curl -sS --fail-with-body --max-time 40 "${resolve[@]}" \
    -H "Authorization: cpanel ${CPANEL_USER}:${CPANEL_TOKEN}" \
    -o "$body_file" "$url" || curl_rc=$?

cat "$body_file"

if [ "$curl_rc" -ne 0 ]; then
    echo "cpanel-api: curl failed with exit $curl_rc" >&2
    exit "$curl_rc"
fi

# UAPI answers HTTP 200 even for module/permission errors; the body carries
# status 1/0. Bodies that are not JSON (raw file downloads) are passed through.
if command -v python3 >/dev/null 2>&1; then
    verdict="$(python3 -c '
import json, sys
try:
    payload = json.load(open(sys.argv[1], "rb"))
except Exception:
    print(2)
else:
    print(1 if payload.get("status") == 1 else 0)
' "$body_file" 2>/dev/null || echo 2)"
    if [ "$verdict" = "0" ]; then
        echo "cpanel-api: UAPI returned status 0 (see errors above)" >&2
        exit 1
    fi
fi
