# Implementation progress

30 December 2026 · dev · baseline 2b2e1eb

- **PEEL-01 and PEEL-02 completed.** The worker serializes actions by tab, injects on explicit use, waits for the runner and reads the live document state. Popup, side panel, keyboard and DevTools share the action path. The on-page palette opens immediately and routes selections back to the correct tab. Added packaged Chromium regression checks and both MV3 targets to extension CI.
- **PEEL-03 completed.** The content runner relays editor actions through the worker’s authenticated socket. Disabling pairing disconnects it. CSS sync requests a real stylesheet path, using the source map when available. The editor ignores diagnostics without file locations and retains those findings in the output channel. Restored auto-start, isolated host tests and VSIX packaging. A paired run exposed two issues. Chrome storage now uses a JSON-compatible key representation and panel clicks preserve the selected page element. The repeat run synchronized the scratch stylesheet and returned page context. Editor review now preserves surrounding text, uses read-only previews and rejects stale or ambiguous changes.
- **PEEL-04 completed.** Added navigation to login, semantic form headings and accurate telemetry copy. Updated crawler tests to verify the canonical 52 tools. OAuth resolves linked database identities before issuing a session. A disposable PostgreSQL account passed the local journey. Verification and reset tokens now have a single successful consumer under contention. Registration writes its user and token together. Email templates escape user text. Account quotas follow the account across IPs and provider timeouts return 503.
- **PEEL-05 completed.** Declared the formatter’s missing ESTree types. The MCP SDK and server now use the same Zod installation through the v3 compatibility export. Build and CI propagate compiler and CLI failures.
- **PEEL-06 blocked externally.** Hosting is disabled. No provider authorization, deployment, store submission, push or tag was attempted.

The [verification log](RELEASE_VERIFICATION.md) describes the limits of these results. The November report is historical.

## Latest release evidence

[Production readiness](PRODUCTION_READINESS.md) · [Feature matrix](FEATURE_TEST_MATRIX.md) · [Release checklist](RELEASE_CHECKLIST.md)
