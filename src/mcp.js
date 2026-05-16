// MCP server for cajusticewatch.com — read-only public-data tools.
// Exposes the ranking JSONs (DAs, defenders, judges, officers, CJP) so AI
// agents (Claude, Cursor, ChatGPT, etc.) can search and pull entries.
//
// Protocol: JSON-RPC 2.0 over Streamable HTTP (MCP 2025-06-18 spec).
//   POST /api/mcp      — JSON-RPC requests
//   GET  /api/mcp      — minimal info page (no SSE; clients should POST)
//
// Implements:
//   initialize, tools/list, tools/call
//
// Tools:
//   search_das, get_da
//   search_defenders, get_defender
//   search_judges
//   search_officers, get_officer
//   list_databases
//
// Does NOT expose: members, sessions, forum, follows, videos, case-specific
// data, or anything requiring auth.

const PROTOCOL_VERSION = '2025-06-18';
const SERVER_NAME = 'cajusticewatch';
const SERVER_VERSION = '0.1.0';

const DATA_FILES = {
    das: '/data/das-database.json',
    defenders: '/data/defenders-database.json',
    officers: '/data/officers-database.json',
    judges: '/data/current_judges/all_current_judges_named.json',
    cjp: '/data/cjp-discipline.json',
    capost: '/data/capost-decertifications.json',
};

// ---- helpers -------------------------------------------------------------

function jsonRpcResult(id, result) {
    return { jsonrpc: '2.0', id, result };
}

function jsonRpcError(id, code, message, data) {
    const err = { code, message };
    if (data !== undefined) err.data = data;
    return { jsonrpc: '2.0', id, error: err };
}

function respond(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, MCP-Protocol-Version, MCP-Session-Id',
        },
    });
}

async function loadData(env, request, key) {
    const path = DATA_FILES[key];
    if (!path) throw new Error(`unknown data key: ${key}`);
    const url = new URL(path, request.url);
    const r = await fetch(url.toString(), { cf: { cacheTtl: 300 } });
    if (!r.ok) throw new Error(`failed to load ${key}: ${r.status}`);
    return await r.json();
}

function lower(s) {
    return (s || '').toString().toLowerCase();
}

function fuzzyMatch(needle, hay) {
    needle = lower(needle).trim();
    if (!needle) return true;
    return lower(hay).includes(needle);
}

function entryMatches(entry, query) {
    if (!query) return true;
    const q = lower(query);
    for (const v of Object.values(entry)) {
        if (v == null) continue;
        if (typeof v === 'string' && lower(v).includes(q)) return true;
        if (Array.isArray(v) && v.some((x) => typeof x === 'string' && lower(x).includes(q))) return true;
    }
    return false;
}

// ---- tool implementations ------------------------------------------------

async function tool_search_das({ query, county, limit = 20 }, env, request) {
    const d = await loadData(env, request, 'das');
    const all = d.das || [];
    let results = all;
    if (county) results = results.filter((x) => fuzzyMatch(county, x.county));
    if (query) results = results.filter((x) => entryMatches(x, query));
    return {
        total_in_db: all.length,
        matched: results.length,
        results: results.slice(0, limit),
    };
}

async function tool_get_da({ name }, env, request) {
    if (!name) throw new Error('name is required');
    const d = await loadData(env, request, 'das');
    const all = d.das || [];
    const exact = all.find((x) => lower(x.name) === lower(name));
    if (exact) return exact;
    const partial = all.filter((x) => fuzzyMatch(name, x.name));
    if (partial.length === 1) return partial[0];
    return { error: 'no exact match', candidates: partial.slice(0, 5).map((x) => x.name) };
}

async function tool_search_defenders({ query, county, status, limit = 20 }, env, request) {
    const d = await loadData(env, request, 'defenders');
    const all = d.entries || [];
    let results = all;
    if (county) results = results.filter((x) => fuzzyMatch(county, x.county));
    if (status) results = results.filter((x) => fuzzyMatch(status, x.status));
    if (query) results = results.filter((x) => entryMatches(x, query));
    return {
        total_in_db: all.length,
        matched: results.length,
        results: results.slice(0, limit),
    };
}

async function tool_get_defender({ id, name }, env, request) {
    const d = await loadData(env, request, 'defenders');
    const all = d.entries || [];
    if (id) {
        const exact = all.find((x) => x.id === id);
        if (exact) return exact;
    }
    if (name) {
        const exact = all.find((x) => lower(x.name) === lower(name));
        if (exact) return exact;
        const partial = all.filter((x) => fuzzyMatch(name, x.name));
        if (partial.length === 1) return partial[0];
        return { error: 'no exact match', candidates: partial.slice(0, 5).map((x) => ({ id: x.id, name: x.name })) };
    }
    throw new Error('id or name required');
}

async function tool_search_judges({ query, court_type, limit = 50 }, env, request) {
    const d = await loadData(env, request, 'judges');
    // Format is array of [court_type, name] pairs
    const all = Array.isArray(d) ? d : [];
    let results = all;
    if (court_type) results = results.filter((p) => fuzzyMatch(court_type, p[0]));
    if (query) results = results.filter((p) => fuzzyMatch(query, p[1]));
    const formatted = results.slice(0, limit).map((p) => ({ court_type: p[0], name: p[1] }));
    return {
        total_in_db: all.length,
        matched: results.length,
        results: formatted,
    };
}

async function tool_search_officers({ query, agency, limit = 20 }, env, request) {
    const d = await loadData(env, request, 'officers');
    const all = d.officers || [];
    let results = all;
    if (agency) results = results.filter((x) => fuzzyMatch(agency, x.agency));
    if (query) results = results.filter((x) => entryMatches(x, query));
    return {
        total_in_db: all.length,
        matched: results.length,
        results: results.slice(0, limit),
    };
}

async function tool_get_officer({ name, agency }, env, request) {
    if (!name) throw new Error('name is required');
    const d = await loadData(env, request, 'officers');
    const all = d.officers || [];
    const matches = all.filter((x) => fuzzyMatch(name, x.name) && (!agency || fuzzyMatch(agency, x.agency)));
    if (matches.length === 0) return { error: 'no match' };
    if (matches.length === 1) return matches[0];
    return { error: 'multiple matches', candidates: matches.slice(0, 5).map((x) => ({ name: x.name, agency: x.agency })) };
}

// ---- Ranking tools (top-N by editorial severity score) -------------------
// "Worst-of" questions can't be answered by substring search. These tools
// return the top N records sorted by severity_score_editorial descending,
// filtering out unscored records (most database entries are unscored — only
// the manually-researched featured records have scores).

function tool_top_sorted(records, limit) {
    const scored = records.filter(r => typeof r.severity_score_editorial === 'number');
    scored.sort((a, b) => (b.severity_score_editorial || 0) - (a.severity_score_editorial || 0));
    return scored.slice(0, limit).map(r => ({
        name: r.name,
        county: r.county,
        agency: r.agency,           // officers only
        rank: r.rank,               // officers only
        status: r.status,
        misconduct_type: r.misconduct_type,
        severity_score_editorial: r.severity_score_editorial,
        severity_score_voted: r.severity_score_voted,
        vote_rationale: r.vote_rationale,
        source_url: r.source_url,
    }));
}

async function tool_top_das({ limit = 10, county } = {}, env, request) {
    const d = await loadData(env, request, 'das');
    let all = d.das || [];
    if (county) all = all.filter(x => fuzzyMatch(county, x.county));
    const results = tool_top_sorted(all, Math.max(1, Math.min(limit, 25)));
    return {
        total_in_db: (d.das || []).length,
        scored_in_db: (d.das || []).filter(r => typeof r.severity_score_editorial === 'number').length,
        results,
        note: 'Sorted by severity_score_editorial (descending). Only manually-scored records are included — most database entries lack editorial scores.',
    };
}

async function tool_top_judges({ limit = 10 } = {}, env, request) {
    // Judges DB doesn't carry severity scores in the same way; defer to CJP discipline.
    // For "worst judges" return CJP records ordered by action severity.
    const d = await loadData(env, request, 'cjp');
    const records = (d && d.records) || [];
    // Action severity ranking: removal > severe censure > censure > public admonishment > private
    const sevOrder = ['removal', 'removed', 'severe public censure', 'severe censure',
                      'public censure', 'censure', 'public admonishment', 'admonishment'];
    function actionSev(a) {
        const lo = (a || '').toLowerCase();
        for (let i = 0; i < sevOrder.length; i++) {
            if (lo.includes(sevOrder[i])) return sevOrder.length - i;
        }
        return 0;
    }
    const ranked = [...records].sort((a, b) => actionSev(b.action) - actionSev(a.action));
    return {
        total_in_db: records.length,
        results: ranked.slice(0, Math.max(1, Math.min(limit, 25))),
        note: 'Ranked by CJP action severity (removal > severe censure > censure > admonishment).',
    };
}

// Canonical site-map. Keep aligned with NAV_ROUTES in functions/api/owl-ack.js
// — if pages are added/removed, update both.
const SITE_PAGES = [
    { slug: 'home',                url: '/',                     label: 'Home',                          purpose: 'Landing page with featured content and entry points.' },
    { slug: 'about',               url: '/about',                label: 'About',                         purpose: 'About California Justice Watch.' },
    { slug: 'faq',                 url: '/faq',                  label: 'FAQ',                           purpose: 'Frequently asked questions.' },
    { slug: 'tactics',             url: '/tactics',              label: 'Prosecutorial Tactics',         purpose: 'How prosecutors gain unfair advantage.' },
    { slug: 'resources',           url: '/resources',            label: 'Resources',                     purpose: 'External legal resources.' },
    { slug: 'take-action',         url: '/take-action',          label: 'Take Action',                   purpose: 'How to get involved.' },
    { slug: 'submit',              url: '/submit',               label: 'Submit a Tip',                  purpose: 'Tip submission form for documented misconduct.' },
    { slug: 'counties',            url: '/counties',             label: 'Counties',                      purpose: 'Browse misconduct data by California county.' },
    { slug: 'top100',              url: '/top100',               label: 'Top 100 Cases',                 purpose: 'The 100 most consequential cases we track.' },
    { slug: 'worst-people',        url: '/worst-people',         label: 'Worst People (Combined)',       purpose: 'Combined ranking of DAs/judges/officers/defenders.' },
    { slug: 'worst-das',           url: '/worst-das',            label: 'Worst District Attorneys',      purpose: 'Ranked list of California DAs by severity.' },
    { slug: 'worst-defenders',     url: '/worst-defenders',      label: 'Worst Public Defenders',        purpose: 'Ranked list of public defenders by severity.' },
    { slug: 'worst-judges',        url: '/worst-judges',         label: 'Worst Judges',                  purpose: 'Ranked list of judges by CJP discipline severity.' },
    { slug: 'worst-officers',      url: '/worst-officers',       label: 'Worst Police Officers',         purpose: 'Ranked list of officers by severity.' },
    { slug: 'worst-departments',   url: '/worst-departments',    label: 'Worst Police Departments',      purpose: 'Ranked list of departments by severity.' },
    { slug: 'worst-witnesses',     url: '/worst-witnesses',      label: 'Worst Witnesses',               purpose: 'Witnesses with documented credibility issues.' },
    { slug: 'da-scorecard',        url: '/da-scorecard',         label: 'DA Scorecard',                  purpose: 'Detailed scorecards for each DA.' },
    { slug: 'defender-scorecard',  url: '/defender-scorecard',   label: 'Defender Scorecard',            purpose: 'Detailed scorecards for public defenders.' },
    { slug: 'defenders-database',  url: '/defenders-database',   label: 'Public Defenders Database',     purpose: 'Searchable database of public defenders.' },
    { slug: 'officers-database',   url: '/officers-database',    label: 'Police Officers Database',      purpose: 'Searchable database of officers with documented misconduct.' },
    { slug: 'witnesses-database',  url: '/witnesses-database',   label: 'Witnesses Database',            purpose: 'Searchable database of witnesses.' },
    { slug: 'witness-network',     url: '/witness-network',      label: 'Witness Network Graph',         purpose: 'Visualization of witness connections.' },
    { slug: 'plea-analyzer',       url: '/plea-analyzer',        label: 'Plea Analyzer',                 purpose: 'Tool for analyzing plea deals.' },
    { slug: 'sentence-calculator', url: '/sentence-calculator',  label: 'Sentence Calculator',           purpose: 'Calculate likely sentencing ranges.' },
    { slug: 'settlement-calculator', url: '/settlement-calculator', label: 'Settlement Calculator',      purpose: 'Estimate civil settlement value.' },
    { slug: 'overcharging-checker',url: '/overcharging-checker', label: 'Overcharging Checker',          purpose: 'Tool to detect overcharging in a case.' },
    { slug: 'speedy-trial',        url: '/speedy-trial',         label: 'Speedy Trial Calculator',       purpose: 'Calculate speedy-trial deadlines.' },
    { slug: 'cpra-generator',      url: '/cpra-generator',       label: 'CPRA Request Generator',        purpose: 'Generate California Public Records Act requests.' },
    { slug: 'heat-map',            url: '/heat-map',             label: 'Misconduct Heat Map',           purpose: 'County-by-county visualization of misconduct density.' },
    { slug: 'spreadsheet',         url: '/spreadsheet',          label: 'Master Scoring Spreadsheet',    purpose: 'The full master spreadsheet of all tracked records and scores.' },
    { slug: 'mcp',                 url: '/mcp.html',             label: 'Public MCP Server',             purpose: 'Technical reference for the MCP server (endpoint, transport, tool list).' },
    { slug: 'ai',                  url: '/ai',                   label: 'Use with AI',                   purpose: 'How to add CA Justice Watch as a tool in Claude, ChatGPT, Cursor, Cline, Continue.dev, Perplexity, or any AI agent. Copy-paste configs for MCP, REST, OpenAPI.' },
    { slug: 'members',             url: '/members',              label: 'Members Area',                  purpose: 'Member login and dashboard.' },
    { slug: 'feed',                url: '/feed',                 label: 'Activity Feed',                 purpose: 'Recent activity feed.' },
    { slug: 'forum',               url: '/forum',                label: 'Forum',                         purpose: 'Community discussion forum.' },
];

async function tool_list_pages() {
    return {
        total: SITE_PAGES.length,
        pages: SITE_PAGES,
        note: 'These are the pages of cajusticewatch.com. Each has a slug + url + purpose. Tell users about these by name when relevant; they exist as live pages on the site.',
    };
}

async function tool_top_officers({ limit = 10, agency } = {}, env, request) {
    const d = await loadData(env, request, 'officers');
    let all = d.officers || [];
    if (agency) all = all.filter(x => fuzzyMatch(agency, x.agency));
    const results = tool_top_sorted(all, Math.max(1, Math.min(limit, 25)));
    return {
        total_in_db: (d.officers || []).length,
        scored_in_db: (d.officers || []).filter(r => typeof r.severity_score_editorial === 'number').length,
        results,
        note: 'Sorted by severity_score_editorial (descending). Only manually-scored records are included.',
    };
}

function pickEntries(d) {
    if (Array.isArray(d)) return d;
    if (d && typeof d === 'object') {
        return d.das || d.entries || d.officers || d.records || [];
    }
    return [];
}

async function tool_list_databases(_args, env, request) {
    const out = {};
    for (const [key, path] of Object.entries(DATA_FILES)) {
        try {
            const d = await loadData(env, request, key);
            const meta = (d && typeof d === 'object' && !Array.isArray(d) && d.metadata) || {};
            const ents = pickEntries(d);
            out[key] = {
                path,
                total: ents.length,
                last_updated:
                    meta.last_updated ||
                    (!Array.isArray(d) && d && d.last_updated) ||
                    (!Array.isArray(d) && d && d.fetched) ||
                    null,
                description:
                    meta.description ||
                    (!Array.isArray(d) && d && d.description) ||
                    (!Array.isArray(d) && d && d.source) ||
                    null,
            };
        } catch (e) {
            out[key] = { path, error: e.message };
        }
    }
    return out;
}

async function tool_search_cjp({ query, limit = 20 }, env, request) {
    const d = await loadData(env, request, 'cjp');
    const all = (d && d.records) || [];
    let results = all;
    if (query) results = results.filter((x) => entryMatches(x, query));
    return {
        total_in_db: all.length,
        matched: results.length,
        results: results.slice(0, limit),
        source: d.source || null,
        source_url: d.source_url || null,
    };
}

// Semantic RAG search over the full text of 250 CJP discipline decisions.
// Proxies to the Mac relay's /rag-search endpoint (sqlite-vec + nomic-embed).
// Tunnel + token are the same ones used by /api/owl for the heavy LLM path.
async function tool_search_cjp_documents({ query, judge, year, limit = 5 }, env, request) {
    if (!env.CLAUDE_RELAY_URL || !env.CLAUDE_RELAY_TOKEN) {
        return { error: 'rag relay not configured (CLAUDE_RELAY_URL/TOKEN missing)' };
    }
    if (!query || typeof query !== 'string' || !query.trim()) {
        return { error: 'query is required' };
    }
    const url = env.CLAUDE_RELAY_URL.replace(/\/$/, '') + '/rag-search';
    const r = await fetch(url, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${env.CLAUDE_RELAY_TOKEN}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            query: query.trim(),
            judge: (judge || '').trim() || undefined,
            year: year || undefined,
            limit: Math.max(1, Math.min(parseInt(limit) || 5, 20)),
        }),
    });
    if (!r.ok) return { error: `rag relay ${r.status}` };
    const data = await r.json();
    return {
        query: data.query,
        matched: (data.results || []).length,
        results: data.results || [],
        elapsed_sec: data._relay?.elapsed_sec,
        source: 'cjp.ca.gov public decisions (250 PDFs)',
    };
}

async function tool_search_capost({ query, agency, limit = 20 }, env, request) {
    const d = await loadData(env, request, 'capost');
    const all = (d && d.records) || [];
    let results = all;
    if (agency) results = results.filter((x) => fuzzyMatch(agency, x.agency || x.department));
    if (query) results = results.filter((x) => entryMatches(x, query));
    return {
        total_in_db: all.length,
        matched: results.length,
        results: results.slice(0, limit),
        source: d.source || null,
        source_url: d.source_url || null,
    };
}

// ---- tool registry -------------------------------------------------------

const TOOLS = {
    search_das: {
        description: 'Search the public database of California District Attorneys with documented misconduct or controversy. Returns name, county, in-office date, misconduct type, description, source URL.',
        inputSchema: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'Free-text query — matched against any field' },
                county: { type: 'string', description: 'Filter to a specific California county' },
                limit: { type: 'integer', default: 20, minimum: 1, maximum: 100 },
            },
        },
        handler: tool_search_das,
    },
    get_da: {
        description: 'Get a full DA record by name (exact or close partial match).',
        inputSchema: {
            type: 'object',
            properties: { name: { type: 'string', description: 'DA name' } },
            required: ['name'],
        },
        handler: tool_get_da,
    },
    search_defenders: {
        description: 'Search the public database of California public defenders with documented case outcomes, failures, or systemic-context entries. Includes Bar number, county, office, score.',
        inputSchema: {
            type: 'object',
            properties: {
                query: { type: 'string' },
                county: { type: 'string' },
                status: { type: 'string', description: 'e.g. "Active", "Suspended"' },
                limit: { type: 'integer', default: 20, minimum: 1, maximum: 100 },
            },
        },
        handler: tool_search_defenders,
    },
    get_defender: {
        description: 'Get a full defender record by Bar number id or name.',
        inputSchema: {
            type: 'object',
            properties: { id: { type: 'string' }, name: { type: 'string' } },
        },
        handler: tool_get_defender,
    },
    search_judges: {
        description: 'Search current California judges by name and/or court type (e.g., "superior", "appeal", "supreme"). Returns name + court type pairs.',
        inputSchema: {
            type: 'object',
            properties: {
                query: { type: 'string' },
                court_type: { type: 'string', description: '"superior", "appeal", "supreme", etc.' },
                limit: { type: 'integer', default: 50, minimum: 1, maximum: 500 },
            },
        },
        handler: tool_search_judges,
    },
    search_officers: {
        description: 'Search the public database of California law enforcement officers with documented misconduct or decertification. Includes name, agency, basis.',
        inputSchema: {
            type: 'object',
            properties: {
                query: { type: 'string' },
                agency: { type: 'string', description: 'Police department or agency name' },
                limit: { type: 'integer', default: 20, minimum: 1, maximum: 100 },
            },
        },
        handler: tool_search_officers,
    },
    get_officer: {
        description: 'Get a full officer record by name (with optional agency filter for disambiguation).',
        inputSchema: {
            type: 'object',
            properties: { name: { type: 'string' }, agency: { type: 'string' } },
            required: ['name'],
        },
        handler: tool_get_officer,
    },
    search_cjp: {
        description: 'Search the California Commission on Judicial Performance (CJP) public-discipline records — judges censured, admonished, or removed for misconduct. Source: cjp.ca.gov public decisions.',
        inputSchema: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'Free-text query against any field' },
                limit: { type: 'integer', default: 20, minimum: 1, maximum: 100 },
            },
        },
        handler: tool_search_cjp,
    },
    search_cjp_documents: {
        description: 'Semantic search over the full text of CJP public-discipline decisions (250 PDFs ingested). Use this for topic questions ("racial bias", "drug-related misconduct", "ex parte communications") or when you need passages, not just summary records. Returns matching passages with citations. Distinct from search_cjp (which searches the summary-record JSON).',
        inputSchema: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'Topic or phrase to find in the decision text' },
                judge: { type: 'string', description: 'Optional judge-name filter (substring match)' },
                year: { type: 'integer', description: 'Optional year filter (e.g. 2020)' },
                limit: { type: 'integer', default: 5, minimum: 1, maximum: 20 },
            },
            required: ['query'],
        },
        handler: tool_search_cjp_documents,
    },
    search_capost: {
        description: 'Search the California POST decertification database — law enforcement officers stripped of their POST certification. Source: post.ca.gov public records.',
        inputSchema: {
            type: 'object',
            properties: {
                query: { type: 'string' },
                agency: { type: 'string', description: 'Police department or agency name' },
                limit: { type: 'integer', default: 20, minimum: 1, maximum: 100 },
            },
        },
        handler: tool_search_capost,
    },
    list_databases: {
        description: 'List all public databases exposed by this MCP server with their metadata (entry counts, last updated, descriptions).',
        inputSchema: { type: 'object', properties: {} },
        handler: tool_list_databases,
    },
    top_das: {
        description: 'Return the top-N California DAs by editorial severity score (descending). Use for "worst DA" / "most-disciplined DA" / ranking questions. Optional county filter. Only manually-scored records are returned.',
        inputSchema: {
            type: 'object',
            properties: {
                limit:  { type: 'integer', default: 10, minimum: 1, maximum: 25 },
                county: { type: 'string', description: 'Optional county filter, e.g. "San Mateo"' },
            },
        },
        handler: tool_top_das,
    },
    top_judges: {
        description: 'Return the top-N California judges by CJP discipline severity (removal > censure > admonishment, descending). Use for "worst judge" / "most-disciplined judge" / ranking questions.',
        inputSchema: {
            type: 'object',
            properties: {
                limit: { type: 'integer', default: 10, minimum: 1, maximum: 25 },
            },
        },
        handler: tool_top_judges,
    },
    top_officers: {
        description: 'Return the top-N California law enforcement officers by editorial severity score (descending). Use for "worst officer" / "most-disciplined officer" / ranking questions. Optional agency filter.',
        inputSchema: {
            type: 'object',
            properties: {
                limit:  { type: 'integer', default: 10, minimum: 1, maximum: 25 },
                agency: { type: 'string', description: 'Optional agency filter, e.g. "Riverside County Sheriff"' },
            },
        },
        handler: tool_top_officers,
    },
    list_pages: {
        description: 'Return the canonical list of pages on cajusticewatch.com — slug, URL, label, and purpose. Use this when the user asks about features/pages/tools of the site, OR when you need to recommend a page, OR before saying "I do not have access to X" — the page may actually exist.',
        inputSchema: { type: 'object', properties: {} },
        handler: tool_list_pages,
    },
};

// ---- MCP method dispatch -------------------------------------------------

async function handleMcp(message, env, request) {
    const id = message.id ?? null;

    if (message.method === 'initialize') {
        return jsonRpcResult(id, {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
            instructions:
                'Read-only public databases of California legal-system actors with documented misconduct: DAs, public defenders, current judges, officers, CJP discipline. Use list_databases to see what is available, then search_X / get_X to query.',
        });
    }

    if (message.method === 'notifications/initialized') {
        return null; // notifications get no response
    }

    if (message.method === 'tools/list') {
        const tools = Object.entries(TOOLS).map(([name, t]) => ({
            name,
            description: t.description,
            inputSchema: t.inputSchema,
        }));
        return jsonRpcResult(id, { tools });
    }

    if (message.method === 'tools/call') {
        const { name, arguments: args = {} } = message.params || {};
        const tool = TOOLS[name];
        if (!tool) return jsonRpcError(id, -32601, `tool not found: ${name}`);
        try {
            const result = await tool.handler(args, env, request);
            return jsonRpcResult(id, {
                content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
                isError: false,
            });
        } catch (e) {
            return jsonRpcResult(id, {
                content: [{ type: 'text', text: `Error: ${e.message}` }],
                isError: true,
            });
        }
    }

    if (message.method === 'ping') {
        return jsonRpcResult(id, {});
    }

    return jsonRpcError(id, -32601, `method not found: ${message.method}`);
}

// ---- HTTP entry points ---------------------------------------------------

export async function onRequestOptions() {
    return respond({ ok: true });
}

export async function onRequestGet(context) {
    return respond({
        server: SERVER_NAME,
        version: SERVER_VERSION,
        protocol: PROTOCOL_VERSION,
        transport: 'streamable-http',
        endpoint: '/api/mcp',
        method: 'POST',
        info: 'POST JSON-RPC 2.0 messages to this endpoint. Tools: ' + Object.keys(TOOLS).join(', '),
        docs: 'https://modelcontextprotocol.io',
    });
}

export async function onRequestPost(context) {
    const { request, env } = context;
    let body;
    try {
        body = await request.json();
    } catch (e) {
        return respond(jsonRpcError(null, -32700, 'parse error: invalid JSON'), 400);
    }

    if (Array.isArray(body)) {
        // batch
        const results = await Promise.all(body.map((m) => handleMcp(m, env, request)));
        return respond(results.filter((r) => r !== null));
    }

    const result = await handleMcp(body, env, request);
    if (result === null) {
        return new Response(null, { status: 202 });
    }
    return respond(result);
}
