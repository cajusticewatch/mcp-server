// REST wrapper for the MCP server tools at /api/mcp.
// Same handlers, plain JSON in/out — no JSON-RPC envelope.
// Lets non-MCP agents (ChatGPT custom actions, Perplexity, raw curl,
// browser fetch) call the same 15 tools as MCP clients.
//
//   GET  /api/rest/<tool>?param1=value1&param2=value2   → calls MCP tool with args
//   POST /api/rest/<tool>                               → JSON body becomes args
//
// Returns the tool's raw result as JSON (extracted from the MCP content envelope).

function corsHeaders() {
    return {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
    };
}

function jsonResponse(body, status = 200, extraHeaders = {}) {
    return new Response(JSON.stringify(body, null, 2), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            ...corsHeaders(),
            ...extraHeaders,
        },
    });
}

function coerceArg(v) {
    if (v === 'true') return true;
    if (v === 'false') return false;
    if (v === 'null') return null;
    if (/^-?\d+$/.test(v)) return parseInt(v, 10);
    if (/^-?\d*\.\d+$/.test(v)) return parseFloat(v);
    return v;
}

async function callMcpTool(toolName, args, request) {
    const mcpUrl = new URL('/api/mcp', request.url).toString();
    const r = await fetch(mcpUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/call',
            params: { name: toolName, arguments: args },
        }),
    });
    if (!r.ok) {
        return { _proxy_error: `MCP HTTP ${r.status}` };
    }
    const body = await r.json();
    if (body.error) {
        return { _error: body.error.message, _code: body.error.code };
    }
    const text = body.result?.content?.[0]?.text;
    if (text == null) return body.result || {};
    try {
        return JSON.parse(text);
    } catch {
        return { _raw: text };
    }
}

export async function onRequestOptions() {
    return new Response(null, { status: 204, headers: corsHeaders() });
}

export async function onRequestGet(context) {
    const { request, params } = context;
    const tool = params.tool;
    if (!tool) {
        return jsonResponse({ error: 'tool name required in path: /api/rest/<tool>' }, 400);
    }
    const url = new URL(request.url);
    const args = {};
    for (const [k, v] of url.searchParams.entries()) {
        args[k] = coerceArg(v);
    }
    const result = await callMcpTool(tool, args, request);
    const status = result._error || result._proxy_error ? 400 : 200;
    return jsonResponse(result, status, {
        'Cache-Control': 'public, max-age=300',
    });
}

export async function onRequestPost(context) {
    const { request, params } = context;
    const tool = params.tool;
    if (!tool) {
        return jsonResponse({ error: 'tool name required in path: /api/rest/<tool>' }, 400);
    }
    let args = {};
    try {
        const body = await request.text();
        if (body.trim()) args = JSON.parse(body);
    } catch (e) {
        return jsonResponse({ error: `invalid JSON body: ${e.message}` }, 400);
    }
    const result = await callMcpTool(tool, args, request);
    const status = result._error || result._proxy_error ? 400 : 200;
    return jsonResponse(result, status);
}
