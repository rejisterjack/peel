# Peel project status

30 December 2026 · dev · local release candidate

Peel runs offline without a website account. The extension, bridge and website passed the local checks below. **Public launch remains blocked.** The production website returned HTTP 402 with Vercel’s DEPLOYMENT_DISABLED response.

## Browser tools and palette

681 extension tests. Chromium activated and stopped all 52 tools. DOM outlines, in-page search, tab isolation, denied access and reload were exercised.

Still unverified or external — Detailed output of each tool, optional AI provider and Firefox, Brave and Edge runtime checks.

## Editor bridge

13 bridge and handler tests, five VS Code host tests, authenticated socket tests and content relay tests. Chromium paired with VS Code, synchronized CSS, returned page context and disconnected.

Still unverified or external — System clipboard transfer, manual confirmation button clicks and Marketplace publication.

## Web, accounts and referrals

Four migrations, 34 web tests including local PostgreSQL, 26 production browser checks and a disposable account journey with verification, reset, login, referral creation and deletion.

Still unverified or external — Live email delivery, OAuth round trips, production Redis and hosted configuration.

## Optional agent integration

MCP stdio initialized and listed 29 tools. Targeted tests cover tool dispatch and telemetry transformations.

Still unverified or external — Full upstream integration suite and client-specific acceptance.

## Distribution and hosting

Local Chrome, Firefox and VSIX archives passed integrity checks. Public website returned HTTP 402 DEPLOYMENT_DISABLED on 30 December.

Still unverified or external — Restore production hosting, confirm provider settings, version releases and complete browser store and Marketplace submissions.

The scope follows VISION.md and MASTER_PLAN.md. This assessment supersedes the November ship report for checks repeated here. Billing, hosted session sharing and a dedicated Angular panel remain outside this release. [Verification details](RELEASE_VERIFICATION.md) distinguish functional checks from packaging and provider tests.
