// This workspace owns Playwright. Run after building ../ext for Chrome.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { verifyProfiler } from "./profiler-smoke.mjs";

const extension = resolve("../ext/.output/chrome-mv3");
const context = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  args: [
    "--disable-extensions-except=" + extension,
    "--load-extension=" + extension,
    // Chrome requires this for Extensions.triggerAction on this test profile.
    "--enable-unsafe-extension-debugging",
  ],
});
context.setDefaultTimeout(8000);
try {
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  const id = new URL(worker.url()).hostname;
  const fixture = context.pages()[0];
  const url = "http://127.0.0.1:18101/";
  await context.route(/^https?:/, (route) =>
    route.request().url() === url
      ? route.fulfill({
          contentType: "text/html; charset=utf-8",
          body: '<!doctype html><html lang="en"><title>Peel fixture</title><body><main style="display:grid;gap:12px"><h1>Peel fixture</h1><p>বাংলা 🍊</p><button>Submit</button><input></main></body></html>',
        })
      : route.abort(),
  );
  await fixture.goto(url);
  const session = await context.newCDPSession(fixture);
  const nodes = fixture.locator(".fdh-dom-outline");
  const popup = await context.newPage();
  await fixture.bringToFront();
  const errors = [];
  popup.on("pageerror", (error) => errors.push(error.message));
  fixture.on("pageerror", (error) => errors.push(error.message));
  // A separate view of the popup lets Playwright interact with its controls
  // while Chrome keeps the page under inspection as the active tab.
  await popup.goto("chrome-extension://" + id + "/popup.html");
  await popup.getByText("Skip", { exact: true }).click();
  const select = async (name) => {
    await popup.getByText("Search tools...", { exact: true }).click();
    await popup.getByPlaceholder("Search tools... (type to filter)").fill(name);
    await popup
      .getByRole("option", { name: new RegExp("^" + name, "i") })
      .first()
      .click();
  };
  await select("DOM Outliner");
  await popup.getByRole("alert").filter({ hasText: "toolbar" }).waitFor();
  assert.equal(await nodes.count(), 0);
  assert.equal(await popup.getByText("Stop all").count(), 0);
  const { targetInfos } = await session.send("Target.getTargets", {
    filter: [{ type: "tab" }],
  });
  const target = targetInfos.find((tab) => tab.url === url);
  assert.ok(target);
  await (
    await context.browser().newBrowserCDPSession()
  ).send("Extensions.triggerAction", { id, targetId: target.targetId });
  await select("DOM Outliner");
  await nodes.first().waitFor();
  assert.equal(await nodes.count(), 5);
  const stopAll = popup.getByText("Stop all");
  await stopAll.waitFor();
  const other = await context.newPage();
  await other.goto(url);
  await stopAll.waitFor({ state: "detached" });
  assert.equal(await other.locator(".fdh-dom-outline").count(), 0);
  await fixture.bringToFront();
  await stopAll.click();
  await nodes.first().waitFor({ state: "detached" });
  await select("Command Palette");
  const input = fixture.getByPlaceholder("Type a command or search tools...");
  await input.waitFor();
  const toolIds = await fixture
    .locator("#fdh-overlay-container [data-tool-id]")
    .evaluateAll((items) => items.map((item) => item.dataset.toolId));
  assert.equal(new Set(toolIds).size, 52);
  await input.fill("DOM Outliner");
  await input.press("Enter");
  await nodes.first().waitFor();
  await input.waitFor({ state: "detached" });
  await stopAll.click();
  await nodes.first().waitFor({ state: "detached" });

  // Click through the real shadow-root controls. Document capture must
  // keep the selected page element while the user edits the panel.
  await select("CSS Editor");
  await fixture.locator("h1").click();
  await fixture.locator('.fdh-ce-tab[data-category="Typography"]').click();
  const color = fixture.locator('.fdh-ce-text-input[data-property="color"]');
  await color.fill("blue");
  await color.blur();
  await fixture.waitForFunction(
    () => globalThis.document.querySelector("h1").style.color === "blue",
  );
  await stopAll.click();
  await fixture.locator(".fdh-css-editor-panel").waitFor({ state: "detached" });

  const send = (type, toolId) =>
    popup.evaluate(
      (message) => globalThis.chrome.runtime.sendMessage(message),
      { type, toolId },
    );
  for (const toolId of toolIds) {
    const started = await send("POPUP_ACTIVATE_TOOL", toolId);
    assert.equal(started.success, true, toolId + ": " + started.error);
    assert.ok(
      (await send("POPUP_GET_ALL_TOOL_STATES"))[toolId]?.active,
      toolId,
    );
    assert.equal(
      (await send("POPUP_DEACTIVATE_TOOL", toolId)).success,
      true,
      toolId,
    );
    assert.deepEqual(await send("POPUP_GET_ALL_TOOL_STATES"), {});
  }
  assert.equal(await fixture.locator("#fdh-overlay-container").count(), 1);
  await send("POPUP_ACTIVATE_TOOL", "dom-outliner");
  await nodes.first().waitFor();
  await fixture.reload();
  await stopAll.waitFor({ state: "detached" });
  assert.equal(await nodes.count(), 0);
  assert.deepEqual(errors, []);
  await verifyProfiler(context, worker, id);
  console.log(
    "Passed denied access, toolbar activation, tab isolation, palette, CSS editing, Stop all, navigation and 52 tool start/stop checks.",
  );
} finally {
  await context.close();
}
