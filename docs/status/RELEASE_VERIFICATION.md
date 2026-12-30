# Peel release verification

30 December 2026 · macOS arm64 · Node 24.24.0 · Bun 1.4.5

**All 47 local checks passed** at `7c8aaf5c28160dade7e0228fe3ef06435c566785` with no skipped steps. The recorded steps took 145.76 seconds combined, including 24.48 seconds for the production web build and 8.92 seconds for the browser suite. The runner used isolated Linux Firefox and VS Code hosts, recorded zero Auth.js host errors, stopped PostgreSQL and removed the temporary checkout. The remaining external checks are listed below.

**Local candidate only.** The project uses the existing 1.0.1 extension and 0.0.1 bridge versions. These local archives contain changes beyond the published GitHub zip. Packaging creates ignored files and does not update a store or release.

| Surface         | Local commands and results                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace       | `bun install --frozen-lockfile` succeeded. The web workspace used a disposable database URL for Prisma.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Browser         | In `apps/ext`, `bun run compile`, `bun run lint --max-warnings=0` and `bun run test --coverage --maxWorkers=4` passed. 684 tests across 80 files. Coverage measured 90.78% lines, 90.75% functions, 88.27% statements and 71.14% branches. Monitored files exceeded the 70% per-file line and function thresholds.                                                                                                                                                                                                                                                                                                   |
| Packages        | `bun run zip`, `bun run zip:firefox`, `bun run test:e2e` and archive integrity checks passed. Five post-build tests. Chrome occupied 3,828 KiB against an 8,192 KiB budget. Both MV3 manifests have zero automatic page scripts and no required host permissions.                                                                                                                                                                                                                                                                                                                                                    |
| Chromium        | In `apps/web`, install the pinned Chromium with `bunx playwright install chromium` and run `bun run test:extension` after the Chrome build. A fresh profile loaded the unmodified extension, with HTTP traffic intercepted on an isolated fixture. The test used Chrome’s toolbar action and a separate popup view. Denial left the switch off. Five outlines appeared, Stop all removed them, switching tabs isolated state, Enter launched an in-page selection, all 52 tools acknowledged start and stop, and reload cleared state. These checks cover lifecycle. Individual tool behavior has separate coverage. |
| Profiler        | `bun test` in `packages/profiler-analyzer` passed 13 cases. The production extension captured and analyzed two React 19 state updates in Chromium. See the fixture details below.                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Editor          | In `apps/vsx`, `PEEL_TEST_PORT=18156 bun run test` passed 13 cases. VS Code 1.150.0 under Linux/Xvfb passed five isolated extension-host tests on port 18157. They activated the extension, verified commands and exercised handlers for jump, CSS edit and diagnostics on a scratch file. `bunx @vscode/vsce package --no-dependencies --no-git-tag-version` and VSIX integrity checks passed.                                                                                                                                                                                                                      |
| Web             | In `apps/web`, Prisma applied four migrations on PostgreSQL 16 at loopback port 18132. Lint with zero warnings, type-check, 34 Vitest tests with the database fixture enabled, production build and all 26 Chromium Playwright tests passed. The runner used 18102 with local rate limiting. Health, auth landmarks, accessibility, referral forms, schema, aliases, sitemap and error pages were checked.                                                                                                                                                                                                           |
| Account         | A synthetic account used seeded verification and reset tokens. Both worked once and rejected reuse. Browser login reached the dashboard. Referral creation and listing succeeded. Account deletion removed both user and referral rows. Use `localhost` consistently for the callback and browser URL. An initial numeric loopback attempt lost the cookie on redirect to localhost. The successful run used port 18102. Disposable database was removed.                                                                                                                                                            |
| Optional server | In `apps/mcp`, lint, strict type-check and build passed. 29 focused tests covered dispatch and telemetry. With usage reporting and update checks disabled, a local stdio SDK client initialized and listed 29 tools. The full upstream Chrome integration suite was outside this check.                                                                                                                                                                                                                                                                                                                              |

## Reproduce the checks

Use Node 24, Bun 1.4.5 and Python 3. Run `scripts/verify-release.sh all` from a checkout of the candidate commit. Each invocation exports the current HEAD without local edits or environment files. It creates a fresh home, runs a frozen install and prints the results directory. The directory retains step logs, `result.json` with commit, durations and exit codes, and packaged artifacts in release modes. The checkout and local database are disposable. Package, browser and Docker downloads can require network access. The runner never publishes or deploys.

| Mode          | Scope                                                                                                                                    |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `quick`       | Type checks, lint, browser coverage, shared analysis, editor and web unit tests. Database integration stays off.                         |
| `full`        | Quick checks plus focused MCP tests and build, disposable PostgreSQL, web integration tests, production build and Chromium web journeys. |
| `release`     | Quick checks plus packaged Chromium and Firefox runtime tests, archive validation, bundle budget, VS Code host and VSIX.                 |
| `performance` | Chromium build, size limit, runtime smoke and synthetic profiler benchmark.                                                              |
| `all`         | All of the above in one checkout.                                                                                                        |

Use a local Docker daemon for `full`, `release` and `all`. PostgreSQL binds to loopback on 18132. A collision fails before migrations run. The web server uses 18102 and the editor checks use 18156 and 18157. Playwright reuses its local browser cache. For the Linux editor check, provide an extracted Linux VS Code distribution matching Docker’s CPU architecture. Its root must contain the executable `code` and `resources/app`.

```sh
PEEL_VSCODE_LINUX_DIR=/path/to/VSCode-linux-arm64 scripts/verify-release.sh all
```

The Linux option takes precedence over native editor discovery. For a native installation outside the standard macOS path, point `VSCODE_EXECUTABLE_PATH` to the desktop executable. Without a desktop executable or a supplied Linux distribution, the JSON report marks the host test skipped. An invalid explicit Linux directory fails the run.

The synthetic benchmark measures parsing and serializing 200 commits with 100 components per commit, then runs the analyzer. At `7c8aaf5`, capture and serialization took 0.037 ms per commit at the median and 0.068 ms at p95. Analysis took 16.94 ms for all 200 commits. Compare timings on the same machine. They vary with load and cannot predict overhead on arbitrary pages. The 8,192 KiB bundle limit is enforced independently.

## Runner validation

Standalone performance mode at `e8ff033` passed all eight steps. Quick mode at `415da6c` passed 18 steps in 79 seconds, including 33 web tests and one expected opt-in database skip. A missing-Bun negative test failed installation, retained its JSON report and log and removed the scratch checkout.

An early combined run passed browser assertions while Auth.js rejected the loopback host. The runner and web E2E workflow now enable host trust only in test jobs. The new log check rejected the earlier server log. Full mode at `9ef7dfd` passed all 32 steps including the expanded 29-case MCP suite, four migrations, 34 web tests and 26 production Chromium journeys. The server log was clean and the disposable database stopped.

## CI and publication checks

The two release workflows call the browser or editor verification workflow at the triggering SHA. The publish job depends on that verification and downloads its same-run archive. It checks the SHA, exact release subject and packaged version. Local checks ran actionlint against all six changed workflows. Each release script accepted the expected archive and rejected both a mismatched version and a mismatched SHA. These checks stopped before publication. The web CI job runs the account test after migrating a disposable PostgreSQL service.

## Chromium profiler check

The test loads the Chrome archive into a fresh profile. A fixture registers a minimal React DevTools global hook before mounting the workspace React development renderer. The packaged DevTools panel runs in a separate extension page with the inspected tab ID provided by the harness. Two real state updates produced separate JSON-serializable commits with stable component IDs and correct prop changes. The panel calculated a score and showed the imported recording after export and clear. A deliberately malformed commit left Stop enabled. The next update was captured, and leaving the profiler stopped page recording.

The fixture checks one renderer with a supplied hook. The full React Developer Tools add-on, native DevTools docking, other React versions and cross-browser recording remain unverified. Render causes describe observed differences in bounded prop snapshots. They cannot establish all reasons a component rendered.

## Paired editor check

A temporary VS Code 1.150 profile loaded a scratch copy of the VSIX on port 18158. The harness redirected only the Copy Bridge Auth Token command’s clipboard write to memory. A fresh Chromium profile loaded the production extension. The test entered the token and port through Settings, reconnected and waited for Connected. CSS Editor selected the fixture’s main element, opened Typography and changed red to blue. After confirming fixture.css in Sync to VS Code, the test verified the exact document text in VS Code. Get Page Context returned the fixture title and URL in the editor output. Disabling the bridge cleared the worker’s connected state.

The test exposed loss of binary storage values across Chrome contexts and shadow DOM click retargeting. A unit regression now covers JSON storage and the Chromium smoke script edits a heading through the panel. The full VS Code pairing harness was disposable.

## Editor host

Native macOS VS Code passed five tests in an earlier run. Later attempts stalled despite a trusted, focused workspace with only the scratch stylesheet visible. A trace reached navigation, CSS editing and diagnostics, then waited during Revert File. The fixture now opens the test file explicitly, waits for focus and selection, reports editor state on failed waits and restores the test document without that command. The native host still timed out on this machine after those changes.

For reproducibility, `scripts/vscode/verify.sh` runs the same compiled Mocha suite against the production extension in Linux VS Code under Xvfb. The runner mounts the editor, fixture and dependencies read-only. The unprivileged container has external networking disabled and drops Linux capabilities. The test workspace and profile are copied into disposable storage. Two independent Linux runs passed all five tests, as did the integrated helper. Offline marketplace and shell environment warnings did not prevent execution.

The VS Code host opened actual read-only diffs for a scratch stylesheet. Test callbacks supplied the Apply and Reject choices. Rejection left the file untouched, approval changed only the unique snippet and a source edit made while the review was open canceled the proposed change. The host checked the original and modified buffers, preview cleanup and preservation of the source editor. The earlier standalone diff-base assertion was retired in favor of these two host tests.

## Account concurrency

In `apps/web`, set `DATABASE_URL` to a migrated disposable PostgreSQL database named `peel` on loopback and run `PEEL_ACCOUNT_INTEGRATION=1 bun run test`. The integration test skips by default. A simulated provider refusal left no registration. Accepted verification and reset messages contained the expected links. The test read the actual generated tokens from those messages, checked their stored hashes and submitted each token twice concurrently. Each pair returned one 200 and one 400. Resend and the Upstash client boundary were mocked. The rate-limit tests checked quota isolation across policies, a shared per-account limit across IPs, HTTP 429 reset metadata and retryable HTTP 503 responses on timeout or provider failure.

## Firefox runtime check

After `bun run zip:firefox` in `apps/ext`, run `scripts/firefox/verify.sh` from the root. A Debian container runs Firefox 153.9.0esr under Xvfb as an unprivileged user with external networking disabled. The probe loads the unsigned Firefox ZIP as a temporary extension using Firefox’s local debugger and uses native keystrokes on a local HTML fixture. Alt+Shift+D changed the shadow-root outline count from zero to three. Alt+Shift+0 removed all three. Browser shutdown logged channel-close messages after both assertions.

The earlier native macOS attempt using a temporary installation of Playwright Firefox 150.0.2 (build 1522) timed out even on a blank page. macOS reported `Operation not permitted` for `plugin-container.app`. Headless logs also reported `RenderCompositorSWGL failed mapping default framebuffer`. Native macOS Firefox remains unverified.

## Artifacts

The runner retains these artifacts in its result directory. SHA-256 values identify this specific local build at `7c8aaf5`. Archive metadata may change between builds.

| File                     |     Bytes | SHA-256                                                            |
| ------------------------ | --------: | ------------------------------------------------------------------ |
| `fdh-vsx-0.0.1.vsix`     |    97,983 | `bf7719fbfe72dd841449aafc38affc298e3c545acae045929f886622d4a4e527` |
| `peel-1.0.1-chrome.zip`  | 1,126,413 | `ffc519d38b10b928395a1082890af97e4ff296fd459923bfb041ba721ef945d7` |
| `peel-1.0.1-firefox.zip` | 1,126,440 | `ffa6109600d421d43376c03a4bed55b052f3dee778b8308e06e6f1bd375a7a92` |
| `peel-1.0.1-sources.zip` |   685,675 | `9deaa8fce3f35df4bdf92ad38a078e805ba9e8c3c08b3c536f57694b4618f87f` |

Direct builds write archives under `apps/ext/.output/` and `apps/vsx/`. Web and optional server build products are under `apps/web/.next/` and `apps/mcp/build/src/bin/`.

## Remaining conditions

The public website at https://peel.rejisterjack.com/ returned HTTP 402 and Vercel’s `DEPLOYMENT_DISABLED` header on 30 December. Restore the deployment and verify live health, managed rate limiting, OAuth callbacks and email delivery before announcing availability. OAuth identity tests used fixtures. Email delivery and AI provider requests used no live credentials. Repeatable native macOS VS Code testing, native macOS Firefox, Edge and Brave runtime behavior, cross-browser profiling, system clipboard transfer, manual confirmation button clicks and signed distribution remain unverified. Browser stores and Marketplace require authorized publication and release versioning. The website build reported Auth.js dependency warnings about Edge compression APIs. Extension tests emitted a Vitest and coverage package patch-version warning. Neither prevented the checks above.

## Latest release evidence

[Production readiness](PRODUCTION_READINESS.md) · [Feature matrix](FEATURE_TEST_MATRIX.md) · [Release checklist](RELEASE_CHECKLIST.md)
