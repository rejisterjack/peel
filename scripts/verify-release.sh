#!/usr/bin/env bash
# Run committed sources only. Local credentials, .env files and working tree
# changes are intentionally excluded from the verification process.
set -euo pipefail
cd "$(dirname "$0")/.."
exec python3 -I scripts/verify-release.py "$@"
