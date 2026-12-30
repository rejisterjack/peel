import { defineConfig } from "wxt";
import tailwindcss from "@tailwindcss/vite";
import pkg from "./package.json" with { type: "json" };
import { toolCount } from "./tools/metadata";

export default defineConfig({
  manifestVersion: 3,
  zip: { excludeSources: ["coverage/**"] },
  modules: ["@wxt-dev/module-react"],
  manifest: ({ browser }) => ({
    name: "Peel",
    // Single source of truth: apps/ext/package.json. The Chrome Web Store
    // rejects uploads whose manifest version disagrees with the package
    // version, so we read it once at build time.
    version: pkg.version,
    // Phase 1.7: tool count derived from the registry so the manifest never
    // drifts from the actual loader count again.
    description: `Free, local-first debugging toolkit with ${toolCount} tools for DOM, CSS, accessibility, performance, and optional AI.`,
    permissions: [
      "activeTab",
      "storage",
      "tabs",
      "scripting",
      "clipboardWrite",
      "notifications",
      "contextMenus",
      ...(browser === "firefox" ? [] : ["sidePanel" as const]),
      "alarms",
    ],
    // Tools use temporary activeTab access. Additional origins are optional.
    // plausible.io is requested only when the user turns telemetry on.
    optional_host_permissions: [
      "http://*/*",
      "https://*/*",
      "https://plausible.io/*",
    ],
    // Requested when Responsive Preview is turned on. Denied: size guide only.
    ...(browser === "firefox"
      ? {}
      : {
          optional_permissions: ["debugger" as const],
          side_panel: { default_path: "sidepanel.html" },
        }),
    web_accessible_resources: [
      {
        resources: ["profiler-bridge-main-world.js"],
        matches: ["<all_urls>"],
      },
    ],
    commands: {
      "toggle-pesticide": {
        suggested_key: { default: "Alt+Shift+D" },
        description: "Toggle DOM Outliner",
      },
      "toggle-inspector": {
        suggested_key: { default: "Alt+Shift+I" },
        description: "Toggle Element Inspector",
      },
      "open-command-palette": {
        suggested_key: { default: "Alt+Shift+P" },
        description: "Open Command Palette",
      },
      "disable-all-tools": {
        suggested_key: { default: "Alt+Shift+0" },
        description: "Disable All Tools",
      },
    },
    ...(browser === "firefox"
      ? {
          browser_specific_settings: {
            gecko: { id: "peel@rejisterjack.com" },
          },
        }
      : {}),
  }),
  vite: () => ({
    resolve: {
      alias: {
        "@": ".",
      },
    },
    plugins: [tailwindcss()],
  }),
});
