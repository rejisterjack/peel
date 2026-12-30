# Peel production readiness

**Local suite passed. Public release on hold.** Local run on macOS arm64, 30 December 2026. Tested commit `7c8aaf5c28160dade7e0228fe3ef06435c566785`.

The homepage returned HTTP 402 with DEPLOYMENT_DISABLED. Verify the project restriction with the hosting provider before promotion.

[Feature matrix](FEATURE_TEST_MATRIX.md) · [Performance](PERFORMANCE_REPORT.md) · [Release checklist](RELEASE_CHECKLIST.md) · [Machine-readable evidence](release-readiness.json)

## Scope

The matrix covers 5 historical features and 6 implementation tasks. 0 rows have local evidence, 3 need additional review and 2 need external verification.

684 browser extension tests, 13 analyzer tests, 13 bridge tests and five archive checks. The separate Linux Firefox check exercises DOM Outliner and Stop All. The release path uses an isolated Linux VS Code instance for five editor-host tests. The native macOS editor timed out on repeated runs. Recheck it before release. The same run passed 34 web checks with PostgreSQL, 26 Chromium journeys and 29 MCP tests.

Changes between this run and report preparation affected `docs/status/RELEASE_VERIFICATION.md`. Recheck the exact promotion commit.

## Reproduce locally

Bun 1.4.5, Node 24, npm, Chromium, Docker with PostgreSQL 16 and an isolated VS Code host. Firefox needs a separate working runtime. To reproduce the editor checks on Linux, set PEEL_VSCODE_LINUX_DIR to an extracted VS Code distribution matching the Docker architecture. See scripts/vscode/. Install Git, Bash, Python 3 and actionlint. Ensure the required loopback ports are free and provision disposable services only.

Run `scripts/verify-release.sh all` from the repository root at the intended commit. The runner uses committed sources. Check the printed result location, confirm the commit, require a zero exit and inspect each step for skipped cases. Keep raw logs private and redact credentials before sharing evidence.

Run `python3 scripts/check-release-evidence.py` to check references and summary counts. The workflow runs this consistency check after checkout. It does not retest the product or authorize publication.

Use `quick` for rapid feedback, `full` for integration, `release` for packaging or publication checks, `performance` for measurements and `all` for the combined run. See [`scripts/verify-release.sh`](../../scripts/verify-release.sh) for the exact selection. Keep toolchain caches separate from test data and avoid overlapping runs sharing fixed ports.

## Recorded results

Lines 90.78%. Branches 71.14%. Extension Vitest coverage for 684 tests in 80 files. Editor, web, MCP and shared packages are outside this profile.

Full coverage targets, the 60-minute workload and the complete platform matrix remain unproven. Timings below are individual step durations. Zero seconds can mean a sub-second command.

| Step                      | Seconds | Exit |
| ------------------------- | ------- | ---- |
| `archive`                 | 0.064   | 0    |
| `checkout`                | 0.076   | 0    |
| `install`                 | 8.884   | 0    |
| `bridge-protocol-lint`    | 0.588   | 0    |
| `bridge-protocol-types`   | 0.384   | 0    |
| `profiler-contract-lint`  | 0.31    | 0    |
| `profiler-contract-types` | 0.429   | 0    |
| `profiler-analyzer-lint`  | 0.392   | 0    |
| `profiler-analyzer-types` | 0.245   | 0    |
| `ext-lint`                | 2.147   | 0    |
| `ext-types`               | 2.16    | 0    |
| `vsx-lint`                | 0.326   | 0    |
| `web-lint`                | 0.888   | 0    |
| `web-types`               | 1.585   | 0    |
| `ext-unit`                | 13.143  | 0    |
| `analysis`                | 0.016   | 0    |
| `editor-unit`             | 1.223   | 0    |
| `chromium-install`        | 0.291   | 0    |
| `chrome-package`          | 1.49    | 0    |
| `firefox-package`         | 1.703   | 0    |
| `chrome-integrity`        | 0.025   | 0    |
| `chrome-extract`          | 0.032   | 0    |
| `firefox-integrity`       | 0.022   | 0    |
| `firefox-extract`         | 0.034   | 0    |
| `sources-integrity`       | 0.015   | 0    |
| `manifest`                | 0.599   | 0    |
| `firefox-runtime`         | 4.276   | 0    |
| `size-budget`             | 0.012   | 0    |
| `chromium-runtime`        | 5.337   | 0    |
| `profiler-benchmark`      | 0.049   | 0    |
| `editor-host`             | 6.226   | 0    |
| `vsix-package`            | 1.588   | 0    |
| `vsix-integrity`          | 0.005   | 0    |
| `mcp-lint`                | 24.028  | 0    |
| `mcp-check-types`         | 10.171  | 0    |
| `mcp-build`               | 16.661  | 0    |
| `mcp-unit`                | 0.804   | 0    |
| `mcp-version`             | 0.615   | 0    |
| `postgres`                | 0.12    | 0    |
| `postgres-ready`          | 1.069   | 0    |
| `migrations`              | 1.001   | 0    |
| `web-integration`         | 2.057   | 0    |
| `web-build`               | 24.482  | 0    |
| `web-ready`               | 1.108   | 0    |
| `web-e2e`                 | 8.915   | 0    |
| `auth-runtime`            | 0.016   | 0    |
| `postgres-stop`           | 0.152   | 0    |

## Local artifact identity

| Local file               | SHA-256                                                            |
| ------------------------ | ------------------------------------------------------------------ |
| `fdh-vsx-0.0.1.vsix`     | `bf7719fbfe72dd841449aafc38affc298e3c545acae045929f886622d4a4e527` |
| `peel-1.0.1-chrome.zip`  | `ffc519d38b10b928395a1082890af97e4ff296fd459923bfb041ba721ef945d7` |
| `peel-1.0.1-firefox.zip` | `ffa6109600d421d43376c03a4bed55b052f3dee778b8308e06e6f1bd375a7a92` |
| `peel-1.0.1-sources.zip` | `9deaa8fce3f35df4bdf92ad38a078e805ba9e8c3c08b3c536f57694b4618f87f` |

## External checks

| UTC                       | Read-only GET                  | HTTP | Provider response                   |
| ------------------------- | ------------------------------ | ---- | ----------------------------------- |
| 2026-12-30T13:21:58+00:00 | https://peel.rejisterjack.com/ | 402  | x-vercel-error: DEPLOYMENT_DISABLED |

Finish the supported browser matrix and real editor interaction checks. Verify website OAuth, mail and quota settings. Match signed ZIP and VSIX versions and checksums to the reviewed commit before store submission.

## Recovery

Retain prior signed artifacts, website revision and database backup. Confirm protocol compatibility before switching versions and retest previously paired editors.

For earlier results and environment-specific limits see [release verification](RELEASE_VERIFICATION.md). The read-only checks above reflect the last observed public deployment. No publication, migration of live data or release approval follows from a local run.
