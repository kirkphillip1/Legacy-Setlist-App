#!/usr/bin/env bash
# Preflight before docker compose build — ensures lockfiles are present and valid.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

check_lock() {
  local file="$1"
  if [[ ! -f "$file" ]]; then
    echo "ERROR: Missing $file — run: git pull && git checkout cursor/docker-containerized-deployment"
    exit 1
  fi
  local size
  size="$(wc -c < "$file" | tr -d ' ')"
  if [[ "$size" -lt 1000 ]]; then
    echo "ERROR: $file is too small (${size} bytes). Restore from git."
    exit 1
  fi
  node -e "const l=require('./${file}'); if(!l.lockfileVersion) process.exit(1)" 2>/dev/null || {
    echo "ERROR: $file is not a valid npm lockfile (missing lockfileVersion)"
    exit 1
  }
  echo "OK: $file (${size} bytes, lockfileVersion=$(node -p "require('./${file}').lockfileVersion"))"
}

check_lock package-lock.json
check_lock server/package-lock.json
