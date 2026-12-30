#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
version=$(node -p "require('./apps/ext/package.json').version")
zip="$PWD/apps/ext/.output/peel-${version}-firefox.zip"
test -f "$zip"
image=$(docker build --quiet scripts/firefox)
docker run --rm --init --network none --shm-size=512m \
  -v "$zip:/tmp/peel.xpi:ro" "$image"
