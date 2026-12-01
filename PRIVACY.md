# Privacy Policy — AuditPulse

**Last updated:** December 1, 2026

AuditPulse is an Atlassian Forge application that runs entirely within Atlassian's cloud infrastructure (**Runs on Atlassian**). It makes **zero external network calls** and sends no customer data to third-party servers.

## What Data AuditPulse Accesses

When installed on a Jira and Confluence Cloud site, AuditPulse accesses only the data required for compliance tracking using least-privilege Atlassian scopes and user-scoped permissions (`asUser()`):

* **Jira work items:** Issue keys, summaries, statuses, assignees, labels, remote links, and audit comments.
* **Confluence pages & spaces:** Policy page titles, IDs, URLs, and page contributor metadata via Atlassian Teamwork Graph.
* **User identity:** The Atlassian `accountId` and display name of the signed-in user who records or verifies a compliance approval gate.

## Where Data Is Stored

All compliance state and approval records are stored strictly inside your Atlassian Cloud site using:

1. **Atlassian Forge Key-Value Store (KVS)** scoped to your site installation.
2. **Jira Issue Properties (`auditpulse_chain`)** attached to tracked Jira work items so Jira UI, Rovo Agent, and Remote MCP stay in sync.

No data is copied, cached, or stored outside Atlassian Cloud.

## Data Retention & Deletion

* Clicking **Change project or reset → Reset demo** inside AuditPulse deletes stored compliance state from Forge KVS and removes `auditpulse_chain` properties from tracked issues.
* Uninstalling AuditPulse from your Atlassian site removes all Forge KVS data according to Atlassian Forge's standard data retention lifecycle.

## Contact

For privacy questions or data requests, open an issue in this repository or contact the app maintainer via GitHub (`Nazeerahmad1996`).
