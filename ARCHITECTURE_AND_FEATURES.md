# AuditPulse — Living Architecture & Feature Documentation

> Updated continuously after every build slice and dual review pass (Bug Reviewer + Anti-Slop Reviewer).

## Project Overview

**AuditPulse** is a serverless Atlassian Forge app (`jira:globalPage` + `jira:issuePanel` Custom UI) for **Codegeist 2026** (*Apps for Specialized Industries*). It traces live compliance chains across **Control → Confluence Policy → Jira Work Item → Approval Evidence** in a zero-library Swiss-minimalist SVG Evidence Graph, paired with an in-ticket Jira issue panel, a Rovo Compliance Agent, Teamwork Graph integration, and `rovo:mcp` tools for coding IDEs.

---

## Slice 1 — Backend Foundation, Manifest Scopes & 1-Click CMMC Demo Seeder
**Status:** Complete & Dual-Reviewed (2026-11-30)

* Built CMMC 2.0 catalog (`src/data/cmmcCatalog.js`), `api.asUser()` Jira REST v3 & Confluence REST v2 client (`src/services/atlassianClient.js`), KVS-backed compliance engine (`src/engine/complianceEngine.js`), and resolver (`src/index.js`).
* Hardened per dual review: `memoryMB: 512`, Forge `401` consent passthrough, parallel idempotent seeding with `globalId` remote links, CSV formula-injection neutralization, numeric `spaceId` & `status=current` checks, and plainspoken copy.

---

## Slice 2 — Zero-Library Swiss-Minimalist Evidence Graph UI
**Status:** Complete & Dual-Reviewed (2026-11-30)

* Built zero-library React + SVG `EvidenceGraph.js`, `InspectorPanel.js`, `AuditPacketModal.js`, `BrandLogo.js`, `apiClient.js`, and `styles.css`.
* Hardened per dual review: `INLINE_RUNTIME_CHUNK=false` + `permissions.content.styles: ['unsafe-inline']` for Forge CSP, lazy `import('@forge/bridge')` for standalone local preview (`npm start`), **Switch project** reset control, chain-scoped rationale reset, pointer-capture guards, filter sync, and Escape/clipboard/Safari Blob fixes.

---

## Slice 3 — Teamwork Graph Integration & Proactive Jira Drift Trigger
**Status:** Complete & Dual-Reviewed (2026-11-30)

* **`src/services/teamworkGraphClient.js`:** Calls `api.asUser().requestTeamworkGraph(query, variables, operationName)` with `auditpulse_userWorkItems` (`atlassianUserAssignedJiraWorkItems` selecting `id`, `key`, `summary`, `status { name }`) and `auditpulse_pageContributors` (`confluencePageContributors(id: $pageId)`), handling Preview partial-null nodes, ARI validation, and transient retries.
* **`src/triggers.js` & `handleIssueUpdatedTrigger`:** Listens to `avi:jira:updated:issue` with both `filter.ignoreSelf: true` and `event?.selfGenerated` guard, flipping tracked verified chains to `drift` on substantive field updates (`status`, `description`, `summary`, `assignee`, `labels`).

---

## Slice 4 — Rovo Compliance Agent, `rovo:mcp` & Open-Source `SKILL.md`
**Status:** Complete & Dual-Reviewed (2026-11-30)

* **`manifest.yml`:** Added `app.rovo` metadata (`tag: apulse`), `rovo:agent` (`auditpulse-compliance-agent`), `rovo:mcp` (`auditpulse-mcp` exposing `check-compliance-drift` and `get-control-evidence`), and 3 `action` modules.
* **`src/rovoActions.js` & `src/engine/complianceEngine.js`:** Normalized Forge `action` `(payload, context)` extraction for `cloudId` and `principal.accountId`, added `asApp()` read fallback on `getJiraIssue` for remote MCP clients without prior consent, validated `issueKey`/`controlId`, and sanitized Mermaid node IDs & labels.
* **`SKILL.md`:** Open-source agent skill (`auditpulse-cmmc-check`) in the repo root for Cursor, Claude Code, and Antigravity.

---

## Slice 5 — Deployment & Clean-Install QA
**Status:** Deployed v3.0.0 to `one-atlas-imcv.atlassian.net` (2026-11-30)

* Passed `forge lint` with 0 errors and 0 warnings; deployed `v3.0.0` (eligible for **Runs on Atlassian**) and upgraded Jira + installed into Confluence.

---

## Slice 6 — True 1-to-Many Branching Evidence Graph (DAG)
**Status:** Complete & Dual-Reviewed (2026-11-30)

* Upgraded to 3 CMMC 2.0 Controls → 4 Confluence Policies → 5 Jira Work Items → 5 Evidence Gates (`AC.L2-3.1.1` → `SEC-POL-01` & `SEC-POL-04` → 3 Jira tickets, 1 Drift + 2 Verified).
* Applied all DAG reviewer patches: deterministic sorting by `(control.id, policy.code, workItem.key)`, `selectedChains` scoped to `filteredChains`, policy-scoped `MCP payload` preview, `"Work items (N)"` list focusing `workItem:<key>`, and singular/plural Audit Packet header counts.

---

## Slice 7 — Editorial Studio Visual Redesign & Dual Review Hardening
**Status:** Complete & Dual-Reviewed — Gate 1 (Code) & Gate 2 (Anti-Slop / Human Craft) PASS (2026-12-01)

* **Column Swimlanes (`EvidenceGraph.js`, `styles.css`):** Recessed `#0E1015` vertical column containers with quiet mono column headers (`01 · CONTROLS`, `02 · POLICIES`, `03 · WORK ITEMS`, `04 · EVIDENCE`) and live per-column counts.
* **3-Tier Editorial Node Cards (`graphLayout.js`, `EvidenceGraph.js`):** Monospace ID pill + source tag + calm solid status indicator, clean titles (stripped duplicate policy codes and `[AuditPulse]` prefixes), and hairline footer displaying real domain/link counts (`2 policies linked`, `2 work items`, `Teamwork Graph`).
* **Arrowhead SVG Edges & Floating Zoom/Legend Bar:** Directional SVG `<marker>` arrowheads, crisp architectural double-ring selected outline, and bottom floating zoom controls (`−`, `100%`, `+`, `Fit view` with zoom-compensated pointer drag) + compact legend.
* **Upgraded Inspector & Safe Context Popover (`InspectorPanel.js`, `App.js`):** Breadcrumb header with `Jira ↗`/`Confluence ↗` + `×` close button, full-width `DRIFT DETECTED` / `COMPLIANT` status banner with relative timestamps, clickable **Compliance chain trail** pills, 1-click copy chips on Control ID, Policy Code, and Work Item key, Jira status chip, quoted CMMC requirement card, and plainspoken **Approval gate** action card. Context pill opens a 2-step reset confirmation popover.
* **Security, Hydration & Craft Hardening:** Removed `403` `asApp()` fallback bypass, re-hydrated Teamwork Graph & live Jira state after `resolveDrift`/`simulateDrift`, tightened `resolveDriftByTarget` strict `issueKey` matching, fixed KVS read-modify-write race, assigned seeded Jira issues with `400` fallback, aligned MCP preview schema to kebab-case `manifest.yml`/`SKILL.md` contracts, synced Audit Packet modal rows with `packet.chains`, removed stale backend DAG builder, and replaced scaffold `README.md` and dev-jargon copy with plain human prose.

---

## Slice 8 — In-Ticket Jira Issue Panel (`jira:issuePanel`)
**Status:** Complete & Dual-Reviewed (2026-12-05)

* **`manifest.yml` & `static/hello-world/public/panel-icon.svg`:** Added `jira:issuePanel` (`auditpulse-issue-panel`) sharing the `main` Custom UI bundle, omitting `viewportSize` for Forge auto-resizing, and bundling a transparent high-contrast shield SVG icon (`resource:main;panel-icon.svg`).
* **Backend (`src/engine/complianceEngine.js`, `src/index.js`):** Added `getIssueCompliance` resolver that validates the Jira issue key, hydrates only matched chain(s), propagates Forge auth errors, and derives `/jira/apps/<appId>/<envId>` via `@forge/api`'s `getAppContext()`.
* **Frontend (`IssuePanelView.js`, `App.js`, `apiClient.js`, `styles.css`):** Context-gated root routing prevents `GlobalGraphApp` from mounting in panel mode, enables native Atlassian Design Tokens (`view.theme.enable()`), supports inline `Record approval` / `Revoke`, debounced + follow-up `JIRA_ISSUE_CHANGED` refresh plus a manual `Refresh` action, and `View graph ↗` navigation via `@forge/bridge` `router.navigate`.

---

## Slice 9 — Deterministic SHA-256 Audit Packet Checksum
**Status:** Complete & Dual-Reviewed (2026-12-05)

* **`src/engine/compliancePure.mjs`:** Extracted pure, zero-Forge-dependency helpers for deterministic chain sorting, OWASP CSV formula-injection neutralization (covering leading `=`, `+`, `-`, `@`, `\t`, `\r`, `\n`, and Unicode whitespace), fail-closed compliance status export, UTF-8 LF-only SHA-256 hashing (`node:crypto`), Mermaid sanitization, and substantive Jira changelog filtering.
* **`AuditPacketModal.js` & `styles.css`:** Added a quiet `SHA-256` verification bar with `Copy` (using `navigator.clipboard` + iframe `<textarea>` fallback) that matches `shasum -a 256` / `Get-FileHash -Algorithm SHA256` on the downloaded CSV bit-for-bit.

---

## Slice 10 — Zero-Dependency Node Unit Test Suite
**Status:** Complete & Dual-Reviewed (2026-12-05)

* **`package.json` (`npm test`):** Added `"test": "node --test \"tests/*.test.mjs\""` with zero added dependencies.
* **`tests/compliancePure.test.mjs` & `tests/graphLayout.test.mjs`:** 11 tests across 5 suites covering OWASP CSV formula injection + RFC 4180 quoting interaction, SHA-256 determinism & 1-byte tamper detection, fail-closed status handling, Mermaid sanitization/deduplication, malformed Jira changelog filtering, and branching DAG deduplication & sticky-drift invariants.
