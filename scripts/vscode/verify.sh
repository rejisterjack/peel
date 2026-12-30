#!/usr/bin/env bash
# Mount a caller-supplied Linux VS Code installation, never a user profile.
set -euo pipefail
cd "$(dirname "$0")/../.."
root=$PWD
: "${PEEL_VSCODE_LINUX_DIR:?Provide the extracted Linux VS Code directory}"
code=$(cd "$PEEL_VSCODE_LINUX_DIR" && pwd -P)
test -x "$code/code" && test -d "$code/resources/app" || {
  echo "Expected a Linux VS Code directory containing code and resources/app" >&2
  exit 1
}
suite=$(mktemp -d "${TMPDIR:-/tmp}/peel-host.XXXXXX")
trap 'rm -rf "$suite"' EXIT
cd apps/vsx
bun run build:test-host
node --input-type=module -e 'import {flags} from "./.vscode-test.mjs"; console.log(flags.join("\n"))' > "$suite/flags"
mkdir "$suite/ext"
cp -R package.json dist "$suite/ext/"
cp out/test/extension.test.js "$suite/"
cp -R .vscode-test/peel-fixture "$suite/"
cp .vscode-test/peel-profile/User/settings.json "$suite/settings.json"
mocha=$(node -p 'require("node:path").relative("../../node_modules", require.resolve("mocha", { paths: [require("node:fs").realpathSync("node_modules/@vscode/test-cli")] }))')
image=$(docker build --quiet "$root/scripts/vscode")
docker run --rm --init --network none --cap-drop ALL --security-opt=no-new-privileges \
  --shm-size=512m -e "MOCHA_PATH=/deps/$mocha" \
  -v "$code:/opt/code:ro" -v "$suite:/suite:ro" -v "$root/node_modules:/deps:ro" "$image"
