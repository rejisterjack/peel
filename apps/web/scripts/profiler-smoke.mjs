import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

// Exercise the production DevTools panel, worker, isolated bridge and MAIN
// script against actual commits from the workspace's development React build.
export async function verifyProfiler(context, worker, id) {
  const bundle = execFileSync(
    "bun",
    [
      "build",
      "scripts/react-fixture.ts",
      "--target=browser",
      "--define",
      'process.env.NODE_ENV="development"',
    ],
    { maxBuffer: 4 * 1024 * 1024 },
  );
  const fixture = await context.newPage();
  const panel = await context.newPage();
  const errors = [];
  for (const page of [fixture, panel])
    page.on("pageerror", (error) => errors.push(error.message));
  const url = "http://127.0.0.1:18103/";
  await fixture.route(url, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html><title>Peel React fixture</title><div id="root"></div><script src="/react.js"></script></html>',
    }),
  );
  await fixture.route(url + "react.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: bundle }),
  );
  // Register before React loads, as React DevTools does. React itself calls
  // inject and supplies every commit. The original hook must keep working.
  await fixture.addInitScript(() => {
    globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      renderers: new Map(),
      commits: 0,
      inject(renderer) {
        this.renderers.set(1, renderer);
        return 1;
      },
      onCommitFiberRoot() {
        this.commits++;
      },
      onCommitFiberUnmount() {},
    };
  });
  await fixture.bringToFront();
  await fixture.goto(url);
  const increment = fixture.getByRole("button", { name: "Increment" });
  await increment.waitFor();
  const tabId = await worker.evaluate(
    async (url) =>
      (await globalThis.chrome.tabs.query({})).find((tab) => tab.url === url)
        .id,
    url,
  );
  const session = await context.newCDPSession(fixture);
  const { targetInfos } = await session.send("Target.getTargets", {
    filter: [{ type: "tab" }],
  });
  const targetId = targetInfos.find((tab) => tab.url === url).targetId;
  await (
    await context.browser().newBrowserCDPSession()
  ).send("Extensions.triggerAction", { id, targetId });
  // Headless Chrome cannot dock a DevTools panel. Provide only the inspected
  // tab id to a standalone view of the packaged panel.
  await panel.addInitScript((tabId) => {
    globalThis.chrome.devtools = { inspectedWindow: { tabId } };
  }, tabId);
  await panel.goto("chrome-extension://" + id + "/devtools-panel.html");
  const profiler = panel.getByRole("button", { name: "React Profiler" });
  try {
    await panel.getByText("Skip", { exact: true }).click();
    await profiler.click();
    await panel.getByText(/^React 19\./).waitFor();
    await panel.getByRole("button", { name: "Record", exact: true }).click();
    const stop = panel.getByRole("button", { name: "Stop", exact: true });
    await stop.waitFor();
    for (const n of [1, 2]) {
      await increment.click();
      await panel.getByText(n + " commits", { exact: true }).waitFor();
    }
    await stop.click();
    await panel.getByText(/^Score \d/).waitFor();
    await panel.getByText("Counter", { exact: true }).first().waitFor();
    await increment.click();
    assert.equal(
      await fixture.evaluate(
        () => globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__.commits,
      ),
      4,
    );
    const [download] = await Promise.all([
      panel.waitForEvent("download"),
      panel.getByTitle("Export session as JSON").click(),
    ]);
    const path = await download.path();
    const { commits } = JSON.parse(await readFile(path, "utf8"));
    assert.equal(commits.length, 2);
    const values = commits.map((commit) =>
      commit.fibers.find((f) => f.displayName === "Value"),
    );
    assert.deepEqual(
      values.map((v) => v.memoizedProps.count),
      [1, 2],
    );
    assert.equal(values[0].id, values[1].id);
    const causes = commits[1].renderCauses.find(
      (entry) => entry.componentName === "Value",
    ).causes;
    assert.deepEqual(
      causes.map((c) => c.type),
      ["props-changed"],
    );
    assert.deepEqual(causes[0].changedKeys, ["count"]);
    await panel.getByTitle("Clear session").click();
    await panel.getByText("0 commits", { exact: true }).waitFor();
    const [chooser] = await Promise.all([
      panel.waitForEvent("filechooser"),
      panel.getByTitle("Import session from JSON").click(),
    ]);
    await chooser.setFiles(path);
    await panel.getByText("2 commits", { exact: true }).waitFor();
    await panel.getByText("Value", { exact: true }).first().waitFor();
    assert.deepEqual(errors, []);
    await panel.getByRole("button", { name: "Record", exact: true }).click();
    await stop.waitFor();
    // A bad commit must leave the active recording controllable.
    await fixture.evaluate(() => {
      globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__.onCommitFiberRoot(
        1,
        {
          get current() {
            throw new Error("Fixture invalid commit");
          },
        },
        1,
      );
    });
    await panel.getByText("Fixture invalid commit").waitFor();
    assert.ok(await stop.isEnabled());
    await increment.click();
    await panel.getByText("1 commits", { exact: true }).waitFor();
    await panel.getByRole("button", { name: "Dashboard", exact: true }).click();
    await fixture.waitForFunction(
      () => globalThis.__FDH_PROFILER_ACTIVE__ === false,
    );
    await profiler.click();
    await panel.getByRole("button", { name: "Record", exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "React profiler passed. Captured two updates, component props, render causes, analysis, export and import.",
    );
  } catch (error) {
    console.error(errors, await panel.locator("body").innerText());
    throw error;
  } finally {
    await panel.close();
    await fixture.close();
  }
}
