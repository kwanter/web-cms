#!/bin/sh
# Frontend dev entrypoint. Idempotent: safe on every boot.
# bun install runs unconditionally: the named volume over node_modules starts
# EMPTY on first boot, so a directory-existence guard would skip install and
# die on "next: command not found". With a warm lockfile the install is a
# fast no-op.
set -e
cd /app

echo "[entrypoint] bun install --frozen-lockfile..."
bun install --frozen-lockfile

echo "[entrypoint] starting next dev on 0.0.0.0:3000"
exec bun run dev -- --hostname 0.0.0.0 --port 3000
