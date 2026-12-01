# AuditPulse

AuditPulse is an Atlassian Forge app for Jira and Confluence that tracks CMMC 2.0 compliance chains from control requirement to Confluence policy, Jira work item, and recorded approval gate.

## What it does

- **Evidence graph in Jira (`jira:globalPage`)**: Maps CMMC 2.0 controls (`AC.L2-3.1.1`, `CM.L2-3.4.2`, `AU.L2-3.3.1`) to Confluence policy pages, linked Jira issues, and approval status.
- **Live drift detection (`avi:jira:updated:issue`)**: Flags a verified chain as drifted when a tracked Jira issue's status, description, summary, assignee, or labels change without renewed sign-off.
- **Teamwork Graph enrichment**: Queries Atlassian Teamwork Graph for assigned Jira work items and Confluence page contributors, falling back cleanly to Jira remote links when not yet indexed.
- **Rovo Agent & MCP (`rovo:agent`, `rovo:mcp`)**: Exposes `check-compliance-drift`, `get-control-evidence`, and `approve-compliance-gate` in Rovo, plus `check-compliance-drift` and `get-control-evidence` over MCP.
- **Audit packet export**: Generates a CSV packet of every tracked control, policy link, Jira status, approver, and timestamp.

For Rovo and MCP usage patterns, see [`SKILL.md`](./SKILL.md).

## Prerequisites

- Node.js 20+ and npm
- [Forge CLI](https://developer.atlassian.com/platform/forge/set-up-forge/) logged into your Atlassian developer account
- A Jira and Confluence Cloud development site

## Local development

Install dependencies at the root and in the Custom UI directory:

```bash
npm install
cd static/hello-world && npm install
```

Run the UI locally with mock data (no Jira site required):

```bash
cd static/hello-world
npm start
```

Build the Custom UI bundle before deploying:

```bash
cd static/hello-world
npm run build
```

## Deploy to Forge

From the `auditpulse` directory:

```bash
forge lint
forge deploy
forge install
```

After the initial install, run `forge deploy` to push updates to your site. If you install on a site that has both Jira and Confluence, install AuditPulse on both products so it can create and read Confluence policy pages.
