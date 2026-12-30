import assert from "node:assert";
import * as vscode from "vscode";
import {
  handleJumpToSource,
  handlePreviewFix,
  handleApplySourceFix,
  handleApplyCSSEdit,
  handlePublishDiagnostics,
} from "../handlers";
import { FDHDiagnostics } from "../diagnostics";

function editorState() {
  return JSON.stringify({
    trusted: vscode.workspace.isTrusted,
    folders: vscode.workspace.workspaceFolders?.map((folder) => folder.name),
    focused: vscode.window.state.focused,
    active: vscode.window.activeTextEditor?.document.fileName,
    visible: vscode.window.visibleTextEditors.map(
      (editor) => editor.document.fileName,
    ),
    tabs: vscode.window.tabGroups.all.flatMap((group) =>
      group.tabs.map((tab) => tab.label),
    ),
  });
}

async function showFixture() {
  const folder = vscode.workspace.workspaceFolders?.[0];
  assert.equal(folder?.name, "peel-fixture", editorState());
  const uri = vscode.Uri.joinPath(folder!.uri, "fixture.css");
  const doc = await vscode.workspace.openTextDocument(uri);
  const editor = await vscode.window.showTextDocument(doc, {
    viewColumn: vscode.ViewColumn.One,
    preserveFocus: false,
    preview: false,
  });
  await waitUntil(() => vscode.window.activeTextEditor?.document === doc);
  return editor;
}

// The Revert File command can wait indefinitely for a confirmation dialog.
// Restrict cleanup to this test's scratch document and restore it explicitly.
async function restoreFixture(doc: vscode.TextDocument, original: string) {
  assert.equal(
    vscode.workspace.getWorkspaceFolder(doc.uri)?.name,
    "peel-fixture",
  );
  assert.equal(vscode.workspace.asRelativePath(doc.uri), "fixture.css");
  if (doc.getText() !== original) {
    const edit = new vscode.WorkspaceEdit();
    edit.replace(
      doc.uri,
      new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)),
      original,
    );
    assert.ok(await vscode.workspace.applyEdit(edit), editorState());
  }
  if (doc.isDirty) {
    assert.ok(await doc.save(), editorState());
  }
  assert.equal(doc.getText(), original);
}

async function waitUntil(check: () => boolean) {
  for (let i = 0; i < 100; i++) {
    if (check()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail("VS Code did not reflect the bridge action " + editorState());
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
    const editor = await showFixture();
    const file = "fixture.css";
    const uri = editor.document.uri;
    const original = editor.document.getText();
    editor.selection = new vscode.Selection(0, 0, 0, 0);
    handleJumpToSource({
      type: "JumpToSource",
      payload: { file, line: 2, column: 3 },
    });
    await waitUntil(
      () =>
        vscode.window.activeTextEditor?.document.uri.toString() ===
          uri.toString() &&
        editor.selection.start.line === 1 &&
        editor.selection.start.character === 2,
    );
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
      await restoreFixture(editor.document, original);
    }
  });

  test("reviews snippets without replacing surrounding text or closing the user's editor", async () => {
    const file = "fixture.css";
    const editor = await showFixture();
    const doc = editor.document;
    const original = doc.getText();
    const change = {
      type: "PreviewFix" as const,
      payload: {
        file,
        original: "red",
        fixed: "blue",
        description: "Change color",
        fixId: "review",
      },
    };
    const diff = () =>
      vscode.window.tabGroups.all
        .flatMap((g) => g.tabs)
        .find((t) => t.input instanceof vscode.TabInputTextDiff);
    const preview = async (choice: string) => {
      await waitUntil(() => !!diff());
      const input = diff()!.input as vscode.TabInputTextDiff;
      assert.equal(
        (await vscode.workspace.openTextDocument(input.original)).getText(),
        original,
      );
      assert.equal(
        (await vscode.workspace.openTextDocument(input.modified)).getText(),
        original.replace("red", "blue"),
      );
      return choice;
    };
    try {
      assert.equal(
        await handlePreviewFix(change, () => preview("Reject")),
        false,
      );
      assert.equal(doc.getText(), original);
      assert.equal(
        await handlePreviewFix(change, () => preview("Apply")),
        true,
      );
      assert.equal(doc.getText(), original.replace("red", "blue"));
      await waitUntil(() => !diff());
      assert.equal(
        vscode.window.activeTextEditor?.document.uri.toString(),
        editor.document.uri.toString(),
      );
      assert.equal(await handlePreviewFix(change, async () => "Apply"), false);
    } finally {
      await restoreFixture(doc, original);
    }
  });

  test("rejects stale source edits during approval", async () => {
    const file = "fixture.css";
    const doc = (await showFixture()).document;
    const original = doc.getText();
    const change = {
      type: "ApplySourceFix" as const,
      payload: {
        file,
        edits: [{ range: { sl: 2, sc: 10, el: 2, ec: 13 }, newText: "blue" }],
      },
    };
    try {
      const result = await handleApplySourceFix(change, async () => {
        const edit = new vscode.WorkspaceEdit();
        edit.insert(doc.uri, doc.positionAt(0), "/* local */");
        await vscode.workspace.applyEdit(edit);
        return "Apply";
      });
      assert.equal(result, false);
      assert.equal(doc.getText(), "/* local */" + original);
    } finally {
      await restoreFixture(doc, original);
    }
  });
});
