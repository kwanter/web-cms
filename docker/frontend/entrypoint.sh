#!/bin/sh
# Frontend dev entrypoint. Idempotent: safe on every boot.
# npm install runs unconditionally: the named volume over node_modules starts
# EMPTY on first boot, so a directory-existence guard would skip install and
# die on "next: command not found". With a warm lockfile the install is a
# fast no-op. (npm install, not npm ci — ci wipes node_modules every boot.)
set -e
cd /app

echo "[entrypoint] npm install (production deps only used by next dev)..."
npm install --no-audit --no-fund

echo "[entrypoint] starting next dev on 0.0.0.0:3000"
exec npm run dev -- --hostname 0.0.0.0 --port 3000
