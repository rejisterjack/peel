/** Inspect the current document without injecting code or acquiring access. */
export async function readToolState(tabId: number) {
  try {
    const result = await browser.tabs.sendMessage(tabId, { type: "BG_PING" });
    if (result?.pong) {
      return result as {
        pong: true;
        activeTools: string[];
        states: Record<
          string,
          {
            active: true;
            config: Record<string, unknown>;
            activatedAt: number;
            toolId: string;
          }
        >;
      };
    }
  } catch {
    // No receiver before the first tool is run or after navigating away.
  }
  return null;
}

/**
 * Only a user-invoked tool can install the runner. The browser enforces the
 * temporary activeTab grant or an explicit site grant on executeScript.
 */
export async function ensureToolRunner(tabId: number) {
  const state = await readToolState(tabId);
  if (state) return state;
  try {
    await browser.scripting.executeScript({
      target: { tabId },
      files: ["/content-scripts/content.js"],
    });
  } catch {
    throw new Error(
      "Open Peel from the toolbar on a regular web page to allow access to this tab.",
    );
  }
  const ready = await readToolState(tabId);
  if (!ready)
    throw new Error(
      "Peel could not connect to the page. Reload the tab and try again.",
    );
  return ready;
}
