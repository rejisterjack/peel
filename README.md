# Peel

Inspect the DOM, edit CSS and profile pages with 52 browser tools. Pair the extension with VS Code to apply an edit to a local file, or use the MCP server for browser automation.

[Get started](#quickstart) · [Contribute](CONTRIBUTING.md) · [Get help](SUPPORT.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)

[![Website CI](https://github.com/rejisterjack/peel/actions/workflows/web-ci.yml/badge.svg)](.github/workflows/web-ci.yml)

**Peel** is a Bun + Turborepo monorepo that ships **four
surfaces** working together: a flagship browser extension, a VS Code bridge
extension, a Next.js marketing/account web app, and a vendored Chrome DevTools
MCP server that exposes Chrome control to AI agents.

All first-party code is **free and open source (MIT)**. There are no paid
tiers, license keys, or subscriptions.

---

## What's in this monorepo?

```mermaid
graph TB
    subgraph UserDevice[User Device]
        Browser[Browser<br/>apps/ext<br/>52 visual tools]
        VSCode[VS Code<br/>apps/vsx<br/>Jump-to-source bridge]
    end

    subgraph Cloud[Cloud]
        WebApp[apps/web<br/>Next.js 15 + Postgres<br/>Auth, referrals, accounts]
        Providers[LLM Providers<br/>OpenRouter / Ollama / Fireworks / ZAI]
    end

    subgraph Optional[Optional — AI Agents]
        Mcp[apps/mcp<br/>chrome-devtools-mcp<br/>vendored from Google]
        Agent[AI Client<br/>Cursor / Claude / etc.]
    end

    Browser <-->|"WebSocket 127.0.0.1:9456<br/>JumpToSource / ApplyFix"| VSCode
    Browser -->|"AI requests<br/>user-configured key"| Providers
    Browser -.->|"Download / account site only"| WebApp
    Agent <-->|"stdio MCP"| Mcp
    Mcp -->|"Puppeteer"| Browser
```

| App                   | Path                   | What it is                                                                                                                              |
| --------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Browser extension** | [`apps/ext`](apps/ext) | WXT + React 19 + shadcn/ui + Zustand. 52 tools across Inspection, CSS, Performance, A11y, AI, Utilities. Manifest V3, Chrome + Firefox. |
| **VS Code extension** | [`apps/vsx`](apps/vsx) | WebSocket bridge on `127.0.0.1:9456`. Receives jump-to-source, apply-fix, publish-diagnostics messages from the browser extension.      |
| **Web app**           | [`apps/web`](apps/web) | Next.js 15 marketing site, NextAuth (Credentials + Google + GitHub), Postgres via Prisma, Resend email, referral program, dashboard.    |
| **MCP server**        | [`apps/mcp`](apps/mcp) | Vendored Google `chrome-devtools-mcp` — optional AI-agent surface (not required for the extension).                                     |

Shared packages:

| Package                   | Path                                                       | What it is                                                        |
| ------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------- |
| `@repo/bridge-protocol`   | [`packages/bridge-protocol`](packages/bridge-protocol)     | Zod wire protocol + auth handshake for ext ↔ vsx.                 |
| `@repo/profiler-contract` | [`packages/profiler-contract`](packages/profiler-contract) | React profiler data contract (types + Zod schemas).               |
| `@repo/profiler-analyzer` | [`packages/profiler-analyzer`](packages/profiler-analyzer) | Pure analysis engine for React profiling data.                    |
| `@repo/eslint-config`     | [`packages/eslint-config`](packages/eslint-config)         | Shared ESLint flat configs (`base`, `next-js`, `react-internal`). |
| `@repo/typescript-config` | [`packages/typescript-config`](packages/typescript-config) | Shared `tsconfig.json` bases.                                     |

The extension does **not** call the web app for license or referral APIs.
Accounts and referrals live only on the marketing/account site.

---

## Quickstart

**Prerequisites:** Node 22+ (see [`.nvmrc`](.nvmrc)), Bun 1.3+.

```sh
# 1. Install
git clone https://github.com/rejisterjack/peel.git
cd peel
bun install --frozen-lockfile

# 2. Configure the web app (only apps/web needs env vars)
cp apps/web/.env.example apps/web/.env
# Fill in DATABASE_URL, NEXTAUTH_SECRET, RESEND_API_KEY, etc.
# Production also requires UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN.

# 3. Run everything in dev (parallel across all workspaces)
bun run dev
```

### Run a single app

```sh
bun run dev --filter=peel-web   # marketing/account site at http://localhost:7393
bun run dev --filter=peel       # browser extension via WXT HMR
bun run dev --filter=fdh-vsx                   # VS Code extension host
bun run dev --filter=chrome-devtools-mcp       # optional MCP server
```

### Build, lint, type-check

```sh
bun run build         # turbo run build
bun run lint          # turbo run lint
bun run check-types   # turbo run check-types
bun run format        # prettier --write "**/*.{ts,tsx,md}"
```

For per-app deep dives, see:

- [`apps/ext/README.md`](apps/ext/README.md) — extension build, load-unpacked, tool authoring
- [`apps/web/README.md`](apps/web/README.md) — web app env vars, deploy, migrations
- [`apps/vsx/README.md`](apps/vsx/README.md) — VS Code extension dev + bridge protocol
- [`apps/mcp/README.md`](apps/mcp/README.md) — Google's chrome-devtools-mcp server docs

---

## Documentation

- **Vision** — [`VISION.md`](VISION.md)
- **Audit & roadmap** — [`AUDIT.md`](AUDIT.md) and [`MASTER_PLAN.md`](MASTER_PLAN.md)
- **Extension audit** — [`AUDIT_EXT.md`](AUDIT_EXT.md), [`MASTER_PLAN_EXT.md`](MASTER_PLAN_EXT.md)
- **Architecture & contributing per app** — see each app's `README.md` and `CLAUDE.md`
- **Security** — [`apps/mcp/SECURITY.md`](apps/mcp/SECURITY.md) covers the MCP server
  (upstream telemetry default-on; set `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS` to opt out).
  Web app security model is documented in [`apps/web/README.md`](apps/web/README.md)

---

## CI/CD

The browser extension, editor extension and web checks run on matching pushes to `dev` and `main` and on matching pull requests. Other workflows, including publication, run on pushes to `main` subject to their own path and release conditions. Vercel builds `apps/web` for production from `main`.

A production publish runs on a push to `main` when the commit subject matches the package version: `release: ext-v1.2.3` for the Chrome extension, or `release: vsx-v1.2.3` for the VS Code extension. Any other push to `main` runs checks only. Pushing a tag does not start a workflow. Path filters still apply, so a main push runs a workflow only when it touches that workflow's paths.

## License

- `apps/mcp` — Apache-2.0 (Google LLC, vendored upstream)
- All other code in this monorepo — [MIT](LICENSE)

## Acknowledgements

- [`chrome-devtools-mcp`](https://github.com/ChromeDevTools/chrome-devtools-mcp) by Google
- [WXT](https://wxt.dev) — Web Extension Toolkit
- [shadcn/ui](https://ui.shadcn.com) — UI components

## Community

[Report a bug](https://github.com/rejisterjack/peel/issues/new?template=bug_report.yml) · [Request a feature](https://github.com/rejisterjack/peel/issues/new?template=feature_request.yml) · [Improve the docs](https://github.com/rejisterjack/peel/issues/new?template=documentation.yml)

Read the [contribution guide](CONTRIBUTING.md) and [code of conduct](CODE_OF_CONDUCT.md). For sensitive findings, [report privately](https://github.com/rejisterjack/peel/security/advisories/new).

[Release verification](docs/status/RELEASE_VERIFICATION.md) · [Project status](docs/status/PROJECT_STATUS_REPORT.md) · [Licenses](#license)
