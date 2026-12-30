# Peel implementation plan

Prioritize the browser and editor workflow. The website and optional agent server can ship independently. Effort estimates cover engineering time and exclude provider approval.

## PEEL-01 · Route one user action per document

An ungranted page stays untouched. Stop all and navigation reset only the targeted document.

Completed locally · 1 day · Independent

## PEEL-02 · Verify both browser packages and the tool catalog

Manifest V3 archives contain no automatic site scripts. All 52 tools start and stop in Chromium.

Completed locally · 4 hours · Depends on PEEL-01

## PEEL-03 · Connect page actions to the paired editor

Worker relays authenticated actions. Isolated editor host jumps, edits and publishes a diagnostic. VSIX builds.

Completed locally · 1 day · Depends on PEEL-01

## PEEL-04 · Repair account navigation and session identity

Auth pages have headings. OAuth uses the linked database id. Production web and local account checks pass.

Completed locally · 1 day · Independent

## PEEL-05 · Validate the optional MCP server

Server builds and answers initialize and tools/list with data collection disabled.

Completed locally · 4 hours · Independent

## PEEL-06 · Restore production and publish approved releases

Production serves a healthy page and database check. Live email and OAuth work. Approved versions and listing URLs are recorded.

Blocked externally · 1 day plus external review · Depends on PEEL-02, PEEL-03, PEEL-04, PEEL-05

[Task records with affected paths](implementation-plan.json)
