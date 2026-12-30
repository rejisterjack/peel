import assert from "node:assert";
import * as vscode from "vscode";
import {
  handleJumpToSource,
  handleApplyCSSEdit,
  handlePublishDiagnostics,
} from "../handlers";
import { FDHDiagnostics } from "../diagnostics";

async function waitUntil(check: () => boolean) {
  for (let i = 0; i < 100; i++) {
    if (check()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail("VS Code did not reflect the bridge action");
}

/**
 * Smoke test: the extension activates and contributes the documented
 * commands. Runs under the @vscode/test-electron extension host.
 *
 * Detailed unit coverage of the bridge lives in `server.test.ts` (no VS Code
 * needed).
 */
suite("Extension smoke", () => {
  test("extension is present and activates", async () => {
    const ext = vscode.extensions.getExtension("fdh.fdh-vsx");
    assert.ok(ext, "Extension fdh.fdh-vsx is not installed");
    await ext!.activate();
    assert.strictEqual(ext!.isActive, true);
  });

  test("commands are registered", async () => {
    const commands = await vscode.commands.getCommands(true);
    assert.ok(
      commands.includes("fdh.restartServer"),
      "fdh.restartServer missing",
    );
    assert.ok(commands.includes("fdh.showStatus"), "fdh.showStatus missing");
  });

  test("jumps, edits, and publishes diagnostics on a scratch file", async () => {
    const folder = vscode.workspace.workspaceFolders?.[0];
    assert.equal(folder?.name, "peel-fixture");
    const file = "fixture.css";
    const uri = vscode.Uri.joinPath(folder!.uri, file);
    handleJumpToSource({
      type: "JumpToSource",
      payload: { file, line: 2, column: 3 },
    });
    await waitUntil(
      () =>
        vscode.window.activeTextEditor?.document.uri.toString() ===
        uri.toString(),
    );
    const editor = vscode.window.activeTextEditor!;
    assert.equal(editor.selection.start.line, 1);
    assert.equal(editor.selection.start.character, 2);
    handleApplyCSSEdit({
      type: "ApplyCSSEdit",
      payload: {
        file,
        edits: [
          {
            selector: "main",
            property: "color",
            value: "blue",
            oldValue: "red",
          },
        ],
      },
    });
    await waitUntil(() => editor.document.getText().includes("color: blue;"));
    const diagnostics = FDHDiagnostics.init();
    try {
      handlePublishDiagnostics({
        type: "PublishDiagnostics",
        payload: {
          diagnostics: [
            { selector: "input", rule: "label", message: "Missing label" },
            {
              file,
              line: 2,
              column: 3,
              severity: "warning",
              rule: "contrast",
              message: "Low contrast",
            },
          ],
        },
      });
      await waitUntil(() =>
        vscode.languages
          .getDiagnostics(uri)
          .some((d) => d.source === "Peel" && d.range.start.line === 1),
      );
    } finally {
      diagnostics.dispose();
      await vscode.commands.executeCommand("workbench.action.files.revert");
    }
  });
});
