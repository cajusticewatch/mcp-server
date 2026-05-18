# Installation Guide for LLM Coding Agents

This is a **hosted, remote MCP server**. No local install, no Docker, no API key.

## TL;DR

Point your MCP client at:

```
https://cajusticewatch.com/api/mcp
```

Transport: **Streamable HTTP** (MCP spec 2025-06-18, JSON-RPC 2.0).
Auth: **none**. CORS: open. Rate limit: reasonable usage.

## Cline (`cline/mcp-marketplace`)

In Cline → **MCP Servers** → **Add Remote Server**, paste:

- **Server name:** `cajusticewatch`
- **URL:** `https://cajusticewatch.com/api/mcp`
- **Auth type:** None

Or edit `cline_mcp_settings.json` directly:

```json
{
  "mcpServers": {
    "cajusticewatch": {
      "type": "streamableHttp",
      "url": "https://cajusticewatch.com/api/mcp"
    }
  }
}
```

## Claude Desktop

Edit `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "cajusticewatch": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://cajusticewatch.com/api/mcp"]
    }
  }
}
```

Then quit + relaunch Claude Desktop.

## Claude Code (CLI)

```bash
claude mcp add cajusticewatch https://cajusticewatch.com/api/mcp --transport http
```

## Cursor

Settings → **MCP Servers** → **Add new global MCP server** → paste the URL.

Or edit `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "cajusticewatch": {
      "transport": "streamable-http",
      "url": "https://cajusticewatch.com/api/mcp"
    }
  }
}
```

## Continue.dev

`~/.continue/config.json`:

```json
{
  "mcpServers": [
    {
      "name": "cajusticewatch",
      "transport": "streamable-http",
      "url": "https://cajusticewatch.com/api/mcp"
    }
  ]
}
```

## Verifying the install

Once configured, ask your agent:

> *"List the available tools from the cajusticewatch MCP server."*

You should see 15 tools listed across 6 California public-records databases (DAs, defenders, judges, officers, CJP, POST).

Or test the endpoint directly:

```bash
curl -X POST https://cajusticewatch.com/api/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

## Troubleshooting

- **403/404**: confirm transport is `streamable-http` (not `sse` or `stdio`).
- **Tool list empty**: some clients cache discovery; restart the client.
- **CORS errors in a browser**: this server is open-CORS; if you see CORS issues, your client is sending the wrong `Origin` header — file an issue at https://github.com/cajusticewatch/mcp-server/issues.

## Privacy + safety

- Read-only. No tools mutate any state.
- Server logs are aggregate-only (no per-user tracking).
- All data served is already public-record; no personal/private data.
