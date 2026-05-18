# California Justice Watch — MCP Server

> Public, read-only Model Context Protocol server exposing California criminal-justice accountability data.

[![MCP Registry](https://img.shields.io/badge/MCP%20Registry-com.cajusticewatch%2Fcajusticewatch-blue)](https://registry.modelcontextprotocol.io/v0/servers?search=cajusticewatch)
[![License](https://img.shields.io/badge/code-MIT-green)](LICENSE)
[![Data License](https://img.shields.io/badge/data-CC0%2FCC--BY-orange)](#license)

## What this is

An MCP server (live at `https://cajusticewatch.com/api/mcp`) that lets AI agents — Claude, Cursor, Cline, Continue.dev, ChatGPT, Perplexity, or any MCP/OpenAPI client — search and query 15 public databases:

| Database | Entries | Source |
|---|---:|---|
| California District Attorneys | 58 | Official complaints, news, State Bar |
| California Public Defenders | 196 | Court records, settlements, press |
| Current California Judges | 1,620 | Official court rosters |
| Officer Misconduct (Brady/Giglio) | 1,500 | Federal court dockets, settlements |
| CJP Public Discipline (records) | 247 | cjp.ca.gov |
| CJP Decision PDFs (semantic search) | 250 | cjp.ca.gov |
| CA POST Decertifications | 671 | post.ca.gov |

**Endpoint:** `https://cajusticewatch.com/api/mcp`
**Protocol:** MCP 2025-06-18 over Streamable HTTP (JSON-RPC 2.0)
**Auth:** None. CORS: `*`. Free, unmetered.

## Quick start

### Claude Desktop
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

### Claude Code
```bash
claude mcp add cajusticewatch https://cajusticewatch.com/api/mcp --transport http
```

### Cursor / Cline / Continue.dev
URL: `https://cajusticewatch.com/api/mcp` (transport: `streamable-http`)

### ChatGPT Custom Actions / Perplexity Spaces
OpenAPI URL: `https://cajusticewatch.com/openapi.json`

### Raw curl
```bash
curl https://cajusticewatch.com/api/rest/top_judges?limit=10
curl -X POST https://cajusticewatch.com/api/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

See [cajusticewatch.com/ai](https://cajusticewatch.com/ai) for one-click setup in every major AI client.

## Try these prompts

Once your agent has the server, try:

- *"Who are the top 10 California judges by CJP discipline severity, and what did each do?"*
- *"Find every California DA whose office has been sued for Brady violations since 2015."*
- *"Search CJP decisions for cases involving racial bias, with source links."*
- *"List California law-enforcement officers who lost POST certification for dishonesty."*
- *"Compare the misconduct profiles of the Los Angeles County DA and San Francisco DA."*
- *"What public defenders in California have been sanctioned by the State Bar in the last 5 years?"*

Every response cites a `source_url` you can verify — no hallucinated facts.

## Tools (15)

| Tool | Purpose |
|---|---|
| `search_das`, `get_da`, `top_das` | California District Attorneys |
| `search_defenders`, `get_defender` | Criminal defense attorneys |
| `search_judges`, `top_judges` | Current judges, ranked by CJP discipline |
| `search_officers`, `get_officer`, `top_officers` | LE misconduct database |
| `search_cjp` | CJP discipline summary records |
| `search_cjp_documents` | Semantic full-text search over 250 CJP decision PDFs |
| `search_capost` | California POST decertifications |
| `list_databases` | Inventory + entry counts |
| `list_pages` | Canonical site page index |

## Architecture

```
┌──────────────────────────────────────────────────────┐
│  AI agent (Claude / ChatGPT / Cursor / curl / ...)    │
└─────────────────────┬────────────────────────────────┘
                      │  MCP / REST / OpenAPI
                      ▼
┌──────────────────────────────────────────────────────┐
│  cajusticewatch.com — Cloudflare Pages                │
│   ├─ /api/mcp      ← JSON-RPC 2.0 (canonical)        │
│   ├─ /api/rest/*   ← plain-JSON REST wrapper         │
│   └─ /openapi.json ← OpenAPI 3.1 spec (dynamic)      │
└─────────────────────┬────────────────────────────────┘
                      │  fetch
                      ▼
┌──────────────────────────────────────────────────────┐
│  /data/*.json — public-record databases               │
│  (DAs, defenders, judges, officers, CJP, POST)        │
└──────────────────────────────────────────────────────┘
```

The MCP server itself is a single Cloudflare Pages Function — see [`src/mcp.js`](src/mcp.js).

## Why this exists

When users ask AI agents about California criminal justice, the agents often hallucinate or pull from unreliable sources. Exposing structured public-record data via MCP gives them a canonical, citable source that's far better than scraping HTML.

Everything served is already public-record. We're not exposing anything private — just making it queryable in a way that's friendly to AI agents.

## Data sourcing

Every record includes a `source_url` field pointing at the underlying public record. Sources include:

- **cjp.ca.gov** — Commission on Judicial Performance public discipline
- **post.ca.gov** — California POST decertification list
- Official California court rosters
- Federal court dockets (PACER), settlements, civil rights case records
- Named press coverage (cited inline)

Editorial severity scoring (`severity_score_editorial` field) is the project's aggregation. Underlying facts are public-record.

## Discovery files

| File | Purpose |
|---|---|
| [`/.well-known/mcp.json`](https://cajusticewatch.com/.well-known/mcp.json) | MCP discovery manifest |
| [`/.well-known/ai-plugin.json`](https://cajusticewatch.com/.well-known/ai-plugin.json) | Legacy ChatGPT plugin manifest |
| [`/llms.txt`](https://cajusticewatch.com/llms.txt) | Agent-friendly site map |
| [`/agents.txt`](https://cajusticewatch.com/agents.txt) | Agent capability declaration |
| [`/openapi.json`](https://cajusticewatch.com/openapi.json) | OpenAPI 3.1 spec |

## Official MCP Registry

Listed as `com.cajusticewatch/cajusticewatch` v0.1.0 at [registry.modelcontextprotocol.io](https://registry.modelcontextprotocol.io/v0/servers?search=cajusticewatch).

## License

- **Code** (this repo): [MIT](LICENSE)
- **Data** served by the API: public records, distributed CC0 where possible (the underlying records are public-domain government documents)
- **Editorial scoring & aggregation**: CC-BY 4.0 — attribute "California Justice Watch" and link the source

## Contact

- Website: [cajusticewatch.com](https://cajusticewatch.com)
- Contact: [cajusticewatch.com/contact](https://cajusticewatch.com/contact)

## Status

v0.1.0 — published 2026-05-16. Production-stable, queried in real-time by AI agents worldwide.

---

If you use this server, **star the repo** — it helps surface the project to other researchers, journalists, and AI-tool builders working on accountability data.
