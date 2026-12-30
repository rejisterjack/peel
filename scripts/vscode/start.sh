#!/usr/bin/env bash
set -euo pipefail
mkdir -p "$HOME/user/User" "$HOME/ext"
cp /suite/settings.json "$HOME/user/User/settings.json"
cp -R /suite/peel-fixture "$HOME/"
cd "$HOME"
mapfile -t flags < /suite/flags
# Run unprivileged, without networking or Linux capabilities. The container
# provides isolation because Chromium's nested sandbox isn't available here.
exec timeout -k 8 90 xvfb-run -a /opt/code/code \
  "$HOME/peel-fixture" "$HOME/peel-fixture/fixture.css" \
  --user-data-dir="$HOME/user" --extensions-dir="$HOME/ext" "${flags[@]}" \
  --no-sandbox --disable-dev-shm-usage \
  --extensionDevelopmentPath=/suite/ext --extensionTestsPath=/tmp/run.cjs
