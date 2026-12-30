import * as vscode from "vscode";
import { randomUUID } from "node:crypto";
import type { BridgeMessage } from "./server";
import { highlightRange, clearHighlights, highlightLine } from "./decorations";
import { FDHDiagnostics } from "./diagnostics";
import {
  formatInspectElement,
  performanceAuditHtml,
} from "./performance-audit-view";

function resolveFilePath(file: string): vscode.Uri | null {
  // Source map path overrides (e.g. webpack://app/src/ → workspace/src/)
  const config = vscode.workspace.getConfiguration("fdh");
  const overrides = config.get<Record<string, string>>(
    "sourceMapPathOverrides",
    {},
  );
  for (const [pattern, replacement] of Object.entries(overrides)) {
    if (file.startsWith(pattern)) {
      file = replacement + file.slice(pattern.length);
      break;
    }
  }

  // Strip common source map prefixes
  file = file.replace(/^webpack:\/\/\//, "");
  file = file.replace(/^webpack-internal:\/\/\//, "");

  // Absolute path
  if (file.startsWith("/")) {
    return vscode.Uri.file(file);
  }

  // Try relative to each workspace folder
  const folders = vscode.workspace.workspaceFolders;
  if (folders) {
    for (const folder of folders) {
      const uri = vscode.Uri.joinPath(folder.uri, file);
      return uri;
    }
  }

  return vscode.Uri.file(file);
}

// ---------------------------------------------------------------------------
// Phase 1 handlers
// ---------------------------------------------------------------------------

export function handleJumpToSource(message: BridgeMessage): void {
  const { file, line, column } = (message.payload ?? {}) as {
    file: string;
    line: number;
    column: number;
  };
  if (!file) {
    return;
  }

  const uri = resolveFilePath(file);
  if (!uri) {
    return;
  }

  const ln = Math.max(0, (line ?? 1) - 1);
  const col = Math.max(0, (column ?? 0) - 1);

  clearHighlights();

  vscode.window
    .showTextDocument(uri, {
      selection: new vscode.Range(ln, col, ln, col),
      preview: false,
    })
    .then((editor) => {
      if (line > 0) {
        highlightLine(editor, line);
      }
    })
    .then(undefined, (err) => {
      vscode.window.showWarningMessage(
        `Peel: Could not open ${file}: ${err.message}`,
      );
    });
}

export function handleOpenInEditor(message: BridgeMessage): void {
  const { file, line, column } = (message.payload ?? {}) as {
    file: string;
    line?: number;
    column?: number;
  };
  if (!file) {
    return;
  }

  const uri = resolveFilePath(file);
  if (!uri) {
    return;
  }

  const ln = line ? Math.max(0, line - 1) : 0;
  const col = column ? Math.max(0, column - 1) : 0;

  vscode.window
    .showTextDocument(uri, {
      selection: new vscode.Range(ln, col, ln, col),
      preview: false,
    })
    .then(undefined, (err) => {
      vscode.window.showWarningMessage(
        `Peel: Could not open ${file}: ${err.message}`,
      );
    });
}

export function handleHighlightSource(message: BridgeMessage): void {
  const { file, startLine, startCol, endLine, endCol } = (message.payload ??
    {}) as {
    file: string;
    startLine: number;
    startCol: number;
    endLine: number;
    endCol: number;
  };
  if (!file) {
    return;
  }

  const uri = resolveFilePath(file);
  if (!uri) {
    return;
  }

  clearHighlights();

  vscode.workspace
    .openTextDocument(uri)
    .then((doc) => {
      return vscode.window.showTextDocument(doc, { preview: false });
    })
    .then((editor) => {
      highlightRange(editor, startLine, startCol, endLine, endCol);
    })
    .then(undefined, (err) => {
      vscode.window.showWarningMessage(
        `Peel: Could not highlight ${file}: ${err.message}`,
      );
    });
}

// ---------------------------------------------------------------------------
// Phase 1 — InspectElement
// ---------------------------------------------------------------------------

export function handleInspectElement(message: BridgeMessage): void {
  const payload = (message.payload ?? {}) as {
    selector?: string;
    html?: string;
    computedStyles?: Record<string, string>;
  };

  const output = vscode.window.createOutputChannel("Peel Inspector");
  output.appendLine(formatInspectElement(payload));
  output.show(true);
}

// ---------------------------------------------------------------------------
// Phase 1 — ApplyFix (existing)
// ---------------------------------------------------------------------------

export async function handleApplyFix(message: BridgeMessage): Promise<void> {
  const { file, content, description } = (message.payload ?? {}) as {
    file: string;
    content: string;
    description: string;
  };
  if (!file || !content) {
    return;
  }
  try {
    const uri = resolveFilePath(file);
    if (!uri || !vscode.workspace.getWorkspaceFolder(uri)) {
      throw new Error("Choose a workspace file.");
    }
    const doc = await vscode.workspace.openTextDocument(uri);
    await reviewChange(doc, content, description || file, askForApproval);
  } catch (error) {
    void vscode.window.showWarningMessage(
      `Peel: Could not review fix: ${String(error)}`,
    );
  }
}

// ---------------------------------------------------------------------------
// Phase 2 — CSS edits
// ---------------------------------------------------------------------------

export function handleApplyCSSEdit(message: BridgeMessage): void {
  const { file, edits } = (message.payload ?? {}) as {
    file: string;
    edits: Array<{
      selector: string;
      property: string;
      value: string;
      oldValue: string;
    }>;
  };
  if (!file || !edits?.length) {
    return;
  }

  const uri = resolveFilePath(file);
  if (!uri) {
    return;
  }

  vscode.workspace
    .openTextDocument(uri)
    .then((doc) => {
      const wsEdit = new vscode.WorkspaceEdit();

      for (const edit of edits) {
        // Find the selector in the file
        for (let i = 0; i < doc.lineCount; i++) {
          const lineText = doc.lineAt(i).text;
          if (lineText.includes(edit.selector)) {
            // Find the property within this rule block
            let braceDepth = 0;
            let foundProp = false;
            for (let j = i; j < doc.lineCount && j < i + 200; j++) {
              const text = doc.lineAt(j).text;
              for (const ch of text) {
                if (ch === "{") {
                  braceDepth++;
                }
                if (ch === "}") {
                  braceDepth--;
                }
              }

              const propMatch = text.match(
                new RegExp(
                  `(\\s*${escapeRegex(edit.property)}\\s*:\\s*)([^;]+)(;)`,
                ),
              );
              if (propMatch && braceDepth > 0) {
                const startCol = propMatch.index! + propMatch[1].length;
                const endCol = startCol + propMatch[2].length;
                wsEdit.replace(
                  uri,
                  new vscode.Range(j, startCol, j, endCol),
                  edit.value,
                );
                foundProp = true;
                break;
              }

              if (braceDepth <= 0 && text.includes("}")) {
                break;
              }
            }
            if (foundProp) {
              break;
            }
          }
        }
      }

      vscode.workspace.applyEdit(wsEdit).then((success) => {
        if (success) {
          vscode.window.showInformationMessage(
            `Peel: Applied ${edits.length} CSS edit(s)`,
          );
        }
      });
    })
    .then(undefined, (err) => {
      vscode.window.showWarningMessage(
        `Peel: Could not apply CSS edits: ${err.message}`,
      );
    });
}

// ---------------------------------------------------------------------------
// Phase 3 — Fix preview and application
// ---------------------------------------------------------------------------

type ReviewChoice = (description: string) => Thenable<string | undefined>;

function askForApproval(description: string) {
  return vscode.window.showInformationMessage(
    `Apply this fix? ${description}`,
    "Apply",
    "Reject",
  );
}

/** Preview the complete candidate using two read-only buffers. */
async function reviewChange(
  doc: vscode.TextDocument,
  candidate: string,
  description: string,
  choose: ReviewChoice,
): Promise<boolean> {
  const initial = doc.getText();
  const version = doc.version;
  if (candidate === initial) {
    return false;
  }
  const scheme = `peel-fix-${randomUUID()}`;
  const before = doc.uri.with({ scheme, query: "before" });
  const after = doc.uri.with({ scheme, query: "after" });
  const provider = vscode.workspace.registerTextDocumentContentProvider(
    scheme,
    {
      provideTextDocumentContent: (uri) =>
        uri.query === "after" ? candidate : initial,
    },
  );
  const findPreview = () =>
    vscode.window.tabGroups.all
      .flatMap((group) => group.tabs)
      .find(
        (tab) =>
          tab.input instanceof vscode.TabInputTextDiff &&
          tab.input.modified.toString() === after.toString(),
      );
  try {
    await vscode.commands.executeCommand(
      "vscode.diff",
      before,
      after,
      `Peel Fix: ${description} — ${vscode.workspace.asRelativePath(doc.uri)}`,
      { preview: false },
    );
    if ((await choose(description)) !== "Apply" || !findPreview()) {
      return false;
    }
    if (doc.isClosed || doc.version !== version) {
      throw new Error(
        "The source changed during review. Request a new preview.",
      );
    }
    const edit = new vscode.WorkspaceEdit();
    edit.replace(
      doc.uri,
      new vscode.Range(doc.positionAt(0), doc.positionAt(initial.length)),
      candidate,
    );
    if (!(await vscode.workspace.applyEdit(edit))) {
      throw new Error("Edit was not applied.");
    }
    await vscode.window.showTextDocument(doc, { preview: false });
    return true;
  } finally {
    const tab = findPreview();
    try {
      if (tab) {
        await vscode.window.tabGroups.close(tab, true);
      }
    } finally {
      provider.dispose();
    }
  }
}

export async function handlePreviewFix(
  message: BridgeMessage,
  choose: ReviewChoice = askForApproval,
): Promise<boolean> {
  const { file, original, fixed, description } = (message.payload ?? {}) as {
    file: string;
    original: string;
    fixed: string;
    description: string;
  };
  if (!file || !fixed || !original) {
    return false;
  }
  try {
    const uri = resolveFilePath(file);
    if (!uri || !vscode.workspace.getWorkspaceFolder(uri)) {
      throw new Error("Choose a workspace file.");
    }
    const doc = await vscode.workspace.openTextDocument(uri);
    const text = doc.getText();
    const start = text.indexOf(original);
    if (start < 0 || start !== text.lastIndexOf(original)) {
      throw new Error(
        "The suggested snippet must match one location in the source.",
      );
    }
    const candidate =
      text.slice(0, start) + fixed + text.slice(start + original.length);
    return await reviewChange(doc, candidate, description, choose);
  } catch (error) {
    void vscode.window.showWarningMessage(
      `Peel: Could not preview fix: ${String(error)}`,
    );
    return false;
  }
}

export async function handleApplySourceFix(
  message: BridgeMessage,
  choose: ReviewChoice = askForApproval,
): Promise<boolean> {
  const { file, edits } = (message.payload ?? {}) as {
    file: string;
    edits: Array<{
      range: { sl: number; sc: number; el: number; ec: number };
      newText: string;
    }>;
  };
  if (!file || !edits?.length) {
    return false;
  }
  try {
    const uri = resolveFilePath(file);
    if (!uri || !vscode.workspace.getWorkspaceFolder(uri)) {
      throw new Error("Choose a workspace file.");
    }
    const doc = await vscode.workspace.openTextDocument(uri);
    const changes = edits
      .map(({ range, newText }) => {
        const start = new vscode.Position(range.sl - 1, range.sc - 1);
        const end = new vscode.Position(range.el - 1, range.ec - 1);
        if (
          start.isAfter(end) ||
          !doc.validatePosition(start).isEqual(start) ||
          !doc.validatePosition(end).isEqual(end)
        ) {
          throw new Error("Invalid source range.");
        }
        return { start: doc.offsetAt(start), end: doc.offsetAt(end), newText };
      })
      .sort((a, b) => b.start - a.start);
    let candidate = doc.getText();
    let limit = candidate.length;
    for (const change of changes) {
      if (change.end > limit) {
        throw new Error("Overlapping edits.");
      }
      candidate =
        candidate.slice(0, change.start) +
        change.newText +
        candidate.slice(change.end);
      limit = change.start;
    }
    return await reviewChange(
      doc,
      candidate,
      `Review ${edits.length} source edit(s)`,
      choose,
    );
  } catch (error) {
    void vscode.window.showWarningMessage(
      `Peel: Could not review source edits: ${String(error)}`,
    );
    return false;
  }
}

// ---------------------------------------------------------------------------
// Phase 4 — Diagnostics
// ---------------------------------------------------------------------------

export function handlePublishDiagnostics(message: BridgeMessage): void {
  const { diagnostics } = (message.payload ?? {}) as {
    diagnostics: Array<{
      file: string;
      line: number;
      column: number;
      severity: string;
      message: string;
      rule: string;
    }>;
  };
  if (!diagnostics) {
    return;
  }

  FDHDiagnostics.instance.publish(diagnostics);
}

export function handleClearDiagnostics(_message: BridgeMessage): void {
  FDHDiagnostics.instance.clear();
}

// ---------------------------------------------------------------------------
// Phase 4 — File creation
// ---------------------------------------------------------------------------

export function handleCreateFile(message: BridgeMessage): void {
  const { filePath, content, openAfterCreate } = (message.payload ?? {}) as {
    filePath: string;
    content: string;
    openAfterCreate: boolean;
  };
  if (!filePath) {
    return;
  }

  const uri = resolveFilePath(filePath);
  if (!uri) {
    return;
  }

  const encoder = new TextEncoder();
  vscode.workspace.fs
    .writeFile(uri, encoder.encode(content))
    .then(() => {
      if (openAfterCreate) {
        vscode.window.showTextDocument(uri);
      }
      vscode.window.showInformationMessage(`Peel: Created ${filePath}`);
    })
    .then(undefined, (err) => {
      vscode.window.showWarningMessage(
        `Peel: Could not create ${filePath}: ${err.message}`,
      );
    });
}

// ---------------------------------------------------------------------------
// PerformanceAudit — surface CWV scores + opportunities as an information
// banner. (A dedicated webview could be added later; this minimum-viable
// handler ensures the message is no longer silently dropped.)
// ---------------------------------------------------------------------------

export function handlePerformanceAudit(message: BridgeMessage): void {
  const payload = (message.payload ?? {}) as {
    url?: string;
    overallScore?: number;
    metrics?: Array<{ metric: string; value: number; rating: string }>;
    opportunities?: Array<{ id: string; title: string; savingsMs: number }>;
  };
  const score = payload.overallScore;
  const url = payload.url ?? "current page";
  if (typeof score !== "number") {
    return;
  }

  const grade = score >= 90 ? "Good" : score >= 50 ? "Needs Work" : "Poor";
  const topOpp = (payload.opportunities ?? [])
    .slice()
    .sort((a, b) => b.savingsMs - a.savingsMs)
    .slice(0, 1)
    .map(
      (o) => ` — top opportunity: ${o.title} (-${Math.round(o.savingsMs)}ms)`,
    )
    .join("");
  const metricSummary = (payload.metrics ?? [])
    .map(
      (m) =>
        `${m.metric}=${m.value}${m.metric === "CLS" ? "" : "ms"}(${m.rating})`,
    )
    .join(" ");

  vscode.window.showInformationMessage(
    `Peel Performance: ${grade} (${score}/100) on ${url}${topOpp}`,
  );
  const panel = vscode.window.createWebviewPanel(
    "peelPerformanceAudit",
    "Peel Performance",
    vscode.ViewColumn.Beside,
    {},
  );
  panel.webview.html = performanceAuditHtml(payload);
  if (metricSummary) {
    vscode.window.setStatusBarMessage(`Peel: ${metricSummary}`, 10_000);
  }
}

// ---------------------------------------------------------------------------
// Handler routing
// ---------------------------------------------------------------------------

const handlerMap: Record<string, (message: BridgeMessage) => void> = {
  JumpToSource: handleJumpToSource,
  OpenInEditor: handleOpenInEditor,
  ApplyFix: handleApplyFix,
  InspectElement: handleInspectElement,
  HighlightSource: handleHighlightSource,
  ApplyCSSEdit: handleApplyCSSEdit,
  PreviewFix: handlePreviewFix,
  ApplySourceFix: handleApplySourceFix,
  PublishDiagnostics: handlePublishDiagnostics,
  ClearDiagnostics: handleClearDiagnostics,
  CreateFile: handleCreateFile,
  PerformanceAudit: handlePerformanceAudit,
};

export function handleMessage(message: BridgeMessage): void {
  const handler = handlerMap[message.type];
  if (handler) {
    handler(message);
  }
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
