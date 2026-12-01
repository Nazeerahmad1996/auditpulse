# AuditPulse MCP Setup Guide

AuditPulse exposes read-only CMMC 2.0 compliance tools over Atlassian's remote Forge MCP gateway (`rovo:mcp`). Any MCP-compatible client—such as **Antigravity**, **Cursor**, or **Claude Code**—can query live Jira/Confluence compliance drift and pull control evidence directly from your editor.

---

## 1. Enable MCP Access in Atlassian Administration

Before connecting an MCP client, enable external MCP tools for AuditPulse on your Atlassian site:

1. Open **Atlassian Administration** at [admin.atlassian.com](https://admin.atlassian.com).
2. Select your site (for example, `one-atlas-imcv`).
3. In the left sidebar under **Site settings**, open **Connected apps**.
4. Find **AuditPulse** (or **auditpulse DEV** for development installs) and click **View app details**.
5. Scroll to the **Tools** section and confirm **Expose tools to MCP-compatible apps** is **Enabled**.

---

## 2. Remote MCP Endpoint

Atlassian hosts each Forge app's remote MCP server at:

```text
https://mcp.atlassian.com/forge/<appId>
```

The `<appId>` is the UUID from `app.id` in `manifest.yml` (`ari:cloud:ecosystem::app/<appId>`). For this repository, the endpoint is:

```text
https://mcp.atlassian.com/forge/1f548e41-b0e2-4a66-beac-a52317e6dba2
```

Authentication uses Atlassian **OAuth 2.1** (`mcp-remote` opens a one-time browser sign-in prompt on first connection). All tool calls run with the signed-in user's Atlassian permissions.

---

## 3. Connect Your MCP Client

### Antigravity

Add `auditpulse` to `~/.gemini/config/mcp_config.json` (or via **MCP Servers → Raw Config**), then reload MCP servers:

```json
{
  "mcpServers": {
    "auditpulse": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://mcp.atlassian.com/forge/1f548e41-b0e2-4a66-beac-a52317e6dba2"
      ]
    }
  }
}
```

> **macOS + nvm note:** If your IDE does not inherit your shell `PATH`, use the full path to `npx` (for example `/Users/<you>/.nvm/versions/node/v24.x.x/bin/npx`) and pass your Node `bin` directory in `env.PATH`.

### Cursor

Add the same `mcpServers.auditpulse` block to `.cursor/mcp.json` (project-level) or `~/.cursor/mcp.json` (global), then restart or refresh MCP in Cursor settings.

### Claude Code

Register the server directly from your terminal:

```bash
claude mcp add --transport http auditpulse https://mcp.atlassian.com/forge/1f548e41-b0e2-4a66-beac-a52317e6dba2
```

Run `/mcp` inside Claude Code to complete the one-time Atlassian OAuth sign-in.

---

## 4. Available MCP Tools

| Tool | Input | What it returns |
| --- | --- | --- |
| `check-compliance-drift` | `{ "issueKey": "SEC-142" }` *(optional)* | Active CMMC 2.0 drift summary and tracked chains. Omit `issueKey` to check all tracked chains. |
| `get-control-evidence` | `{ "controlId": "AC.L2-3.1.1" }` *(optional)* | Full `Control -> Confluence Policy -> Jira Work Item -> Approval` trace plus a Mermaid diagram. Omit `controlId` to list all tracked controls. |

> **Development installs:** When testing against the Forge `development` environment, Atlassian appends `_development` to tool names (`check-compliance-drift_development`, `get-control-evidence_development`). Production installs expose the base names.

---

## 5. Pair With `SKILL.md`

Drop [`SKILL.md`](./SKILL.md) into your agent's skills folder so your coding assistant automatically checks `check-compliance-drift` before opening a pull request or marking a security ticket done.

---

## 6. Quick Verification

1. Open **AuditPulse** in Jira and click **Load CMMC 2.0 demo** (if no compliance data is loaded yet).
2. In your MCP client, ask:
   * *"Run `check-compliance-drift` to check active CMMC 2.0 drift."*
   * *"Run `get-control-evidence` for `AC.L2-3.1.1` and show the Mermaid diagram."*
3. Confirm the response matches the live graph in Jira.

---

## Troubleshooting

* **`No compliance data loaded yet` (`seeded: false`):** Open AuditPulse in Jira and load the CMMC 2.0 demo scenario first.
* **Browser OAuth prompt does not open or times out:** Ensure Node.js 20+ is installed, run `npx -y mcp-remote https://mcp.atlassian.com/forge/1f548e41-b0e2-4a66-beac-a52317e6dba2` once in a terminal to complete OAuth, then reconnect your IDE.
* **Tools not visible after connecting:** Verify **Expose tools to MCP-compatible apps** is enabled in Atlassian Administration (Step 1) and that you selected the right Atlassian site during OAuth consent.
