import { defineConfig } from "@vscode/test-cli";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

// Keep editor tests separate from Bun tests and away from the user's profile.
const workspaceFolder = resolve(".vscode-test/peel-fixture");
mkdirSync(resolve(workspaceFolder, ".vscode"), { recursive: true });
writeFileSync(
  resolve(workspaceFolder, ".vscode/settings.json"),
  JSON.stringify({
    "fdh.port": 18157,
    "telemetry.telemetryLevel": "off",
  }),
);
writeFileSync(
  resolve(workspaceFolder, "fixture.css"),
  "main {\n  color: red;\n}\n",
);

const userData = resolve(".vscode-test/peel-profile");
mkdirSync(resolve(userData, "User"), { recursive: true });
writeFileSync(
  resolve(userData, "User/settings.json"),
  JSON.stringify({
    "workbench.startupEditor": "none",
    "workbench.editor.enablePreview": false,
    "window.restoreWindows": "none",
    "chat.disableAIFeatures": true,
    "telemetry.telemetryLevel": "off",
  }),
);

export const flags = [
  "--new-window",
  "--disable-extensions",
  "--disable-workspace-trust",
  "--disable-telemetry",
  "--skip-welcome",
  "--skip-release-notes",
  "--disable-background-timer-throttling",
  "--disable-renderer-backgrounding",
  "--disable-backgrounding-occluded-windows",
  "--disable-gpu",
  "--disable-updates",
];

export default defineConfig({
  files: "out/test/extension.test.js",
  useInstallation: process.env.VSCODE_EXECUTABLE_PATH
    ? { fromPath: process.env.VSCODE_EXECUTABLE_PATH }
    : undefined,
  launchArgs: [
    // Place the fixture before switches. Electron can treat a trailing path
    // as a switch value and silently start the tests without a workspace.
    workspaceFolder,
    resolve(workspaceFolder, "fixture.css"),
    `--user-data-dir=${userData}`,
    ...flags,
  ],
  mocha: { timeout: 15000 },
});
