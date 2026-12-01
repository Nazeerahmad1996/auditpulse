---
name: auditpulse-cmmc-check
description: Check CMMC 2.0 drift and Confluence policy requirements via AuditPulse MCP before committing or merging changes linked to a Jira issue.
---

# AuditPulse CMMC 2.0 Compliance Check

Use this skill when working on a Jira ticket or security-sensitive change in a workspace where **AuditPulse** is installed.

## Remote MCP Setup

1. Enable AuditPulse's external MCP tools in **Atlassian Administration → Apps → Sites → your site → Connected apps → AuditPulse**.
2. Copy the UUID from `app.id` in `manifest.yml` (`ari:cloud:ecosystem::app/<appId>`) and add AuditPulse's remote MCP server to your AI client (Cursor, Claude Code, Antigravity, or any MCP client):

```json
{
  "mcpServers": {
    "auditpulse": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://mcp.atlassian.com/forge/<appId>"
      ]
    }
  }
}
```

## Tools

* `check-compliance-drift` — Checks whether a Jira issue (or all tracked chains) has missing CMMC 2.0 approval gates. Input: `{ "issueKey": "SEC-142" }` (optional).
* `get-control-evidence` — Returns the `Control -> Confluence Policy -> Jira Work Item -> Approval` chain and a Mermaid graph for a CMMC 2.0 control ID. Input: `{ "controlId": "AC.L2-3.1.1" }` (optional).

## Workflow

1. Call `check-compliance-drift` with the ticket's `issueKey` before opening a pull request or marking a security ticket done.
2. If `status` is `DRIFT`, report the exact **CMMC Control ID**, **Confluence Policy Code** (with URL), **Required Gate**, and **Drift Reason**. Do not mark the change audit-ready until the gate is approved in AuditPulse or via the AuditPulse Compliance Rovo Agent.
3. Call `get-control-evidence` when asked for an audit trace or compliance diagram, and present the returned chain and Mermaid diagram directly.
