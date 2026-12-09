#!/usr/bin/env bash
# Smoke-tests a deployed Backbone instance.
# Usage: bash scripts/smoke.sh https://backbone-beige.vercel.app [share-token]
set -euo pipefail
BASE="${1:-${APP_URL:-http://localhost:3000}}"
fail=0

check() {
  local name="$1" path="$2" expect="$3"
  local code
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 30 "$BASE$path")
  if [[ "$code" == "$expect" ]]; then echo "ok   $name ($code)"; else echo "FAIL $name (got $code, want $expect)"; fail=1; fi
}

check "landing" "/" 200
check "login" "/login" 200
check "health" "/api/health" 200
check "method" "/method" 200
check "benchmark" "/benchmark" 200
check "dashboard gated" "/dashboard" 307
if [[ -n "${2:-}" ]]; then
  check "shared report (seeded mock run)" "/r/$2" 200
fi
echo "health: $(curl -s --max-time 30 "$BASE/api/health")"

exit $fail
