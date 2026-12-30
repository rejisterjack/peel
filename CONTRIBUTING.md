# Contributing to Peel

Start with a [bug](https://github.com/rejisterjack/peel/issues/new?template=bug_report.yml), [feature proposal](https://github.com/rejisterjack/peel/issues/new?template=feature_request.yml) or [documentation correction](https://github.com/rejisterjack/peel/issues/new?template=documentation.yml). Small fixes can go straight to a pull request. For a public interface or storage change, discuss the compatibility plan first.

Read the [code of conduct](CODE_OF_CONDUCT.md). Send suspected vulnerabilities through the [private channel](https://github.com/rejisterjack/peel/security/advisories/new).

## Find the right code

| Path                   | Responsibility               |
| ---------------------- | ---------------------------- |
| [`apps/ext`](apps/ext) | Browser tools and panel      |
| [`apps/vsx`](apps/vsx) | VS Code bridge               |
| [`apps/mcp`](apps/mcp) | DevTools MCP integration     |
| [`apps/web`](apps/web) | Site and accounts            |
| [`packages`](packages) | Shared protocol and profiler |

[Distribution](docs/distribution.md) · [Extension](apps/ext/README.md) · [Editor](apps/vsx/README.md)

## Work locally

Fork the repository, clone your fork and create a topic branch from the current `dev` branch. Use `git fetch upstream dev` after adding `https://github.com/rejisterjack/peel.git` as the upstream remote. Keep generated builds, real data and credentials out of the diff.

Bun, Node 24 and a separate browser profile. Install from the root. These commands cover the extension and editor. Check the affected app before review.

```sh
bun install --frozen-lockfile
(cd apps/ext && bun run test && bun run build)
(cd apps/vsx && bun run test && bun run build)
```

See the [verification guide](docs/status/RELEASE_VERIFICATION.md) for integration prerequisites and additional checks. For documentation changes, run the edited examples with synthetic inputs and follow the changed links.

## Test the change

Try the tool in two tabs. Confirm Stop removes overlays and listeners, navigation clears tab state and a denied permission leaves the page unchanged. Test bridge changes in both directions.

## Submit for review

1. Run `git diff --check` and inspect the staged files with `git diff --cached`.
2. Open a focused pull request against `dev`. Include the previous behavior, the new result and the commands you ran. State which checks still need another environment.
3. Explain how existing users can upgrade and roll back changes to configuration, data or public interfaces. Update the [changelog](CHANGELOG.md) for user-visible behavior.

First-party contributions use [MIT](LICENSE). Preserve the [Apache-2.0 license](apps/mcp/LICENSE) and notices for vendored MCP code. Maintainers handle promotion to `main` and publication.
