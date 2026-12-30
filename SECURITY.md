# Peel security policy

[Submit a private vulnerability report](https://github.com/rejisterjack/peel/security/advisories/new) to the maintainers. Keep the details out of public issues and pull requests while the problem is under review.

## When to report privately

An unpaired client can change a file, or a tool reads a tab without the requested permission. These are examples of potential security issues. If you are uncertain about the impact, use the private channel.

## What to include

- The affected version or commit, operating environment and relevant settings.
- What access you already had, what you expected and what happened.
- Minimal steps using synthetic data on a system you control, plus any known mitigation.

Exclude private page content, browsing history, pairing tokens, clipboard data, cookies and workspace paths. If a real credential was exposed, revoke or rotate it and remove the sensitive material from any shared logs.

## Safe operation

The extension and editor use separate permissions. Test with a disposable editor workspace and a clean browser profile. Remove pairing data and private site content before sharing diagnostics.

For ordinary defects, use the [support guide](SUPPORT.md). Include the affected release even when you tested the latest commit, so maintainers can assess which versions need attention.
