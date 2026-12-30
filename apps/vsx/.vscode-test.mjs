import { defineConfig } from "@vscode/test-cli";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

// Keep editor tests separate from Bun tests and away from the user's profile.
const workspaceFolder = resolve(".vscode-test/peel-fixture");
mkdirSync(resolve(workspaceFolder, ".vscode"), { recursive: true });
writeFileSync(
  resolve(workspaceFolder, ".vscode/settings.json"),
  JSON.stringify({ "fdh.port": 18157, "telemetry.telemetryLevel": "off" }),
);
writeFileSync(
  resolve(workspaceFolder, "fixture.css"),
  "main {\n  color: red;\n}\n",
);

export default defineConfig({
  files: "out/test/extension.test.js",
  workspaceFolder,
  useInstallation: process.env.VSCODE_EXECUTABLE_PATH
    ? { fromPath: process.env.VSCODE_EXECUTABLE_PATH }
    : undefined,
  launchArgs: [
    "--disable-extensions",
    "--disable-workspace-trust",
    "--disable-telemetry",
  ],
  mocha: { timeout: 15000 },
});
