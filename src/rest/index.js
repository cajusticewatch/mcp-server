// GET /api/rest → human-readable index of the REST wrapper.
// Lists all tools by fetching tools/list from the canonical MCP server.

function corsHeaders() {
    return {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
    };
}

export async function onRequestOptions() {
    return new Response(null, { status: 204, headers: corsHeaders() });
}

export async function onRequestGet(context) {
    const { request } = context;
    const mcpUrl = new URL('/api/mcp', request.url).toString();
    const r = await fetch(mcpUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    let tools = [];
    if (r.ok) {
        const body = await r.json();
        tools = (body.result?.tools || []).map((t) => ({
            name: t.name,
            description: t.description,
            url: `/api/rest/${t.name}`,
            inputSchema: t.inputSchema,
        }));
    }
    const baseUrl = new URL('/', request.url).toString().replace(/\/$/, '');
    const info = {
        service: 'California Justice Watch REST API',
        description:
            'Plain-JSON REST wrapper around the cajusticewatch MCP tools. Use this if your AI agent or tool prefers REST over MCP/JSON-RPC. Same handlers, same data.',
        canonical_endpoint: `${baseUrl}/api/mcp`,
        openapi: `${baseUrl}/openapi.json`,
        mcp_discovery: `${baseUrl}/.well-known/mcp.json`,
        rest_usage: {
            list_tools: `GET ${baseUrl}/api/rest`,
            call_tool_get: `GET ${baseUrl}/api/rest/<tool>?param=value`,
            call_tool_post: `POST ${baseUrl}/api/rest/<tool>  body: { "param": "value" }`,
        },
        examples: [
            `GET ${baseUrl}/api/rest/list_databases`,
            `GET ${baseUrl}/api/rest/search_das?query=misconduct&county=Alameda`,
            `GET ${baseUrl}/api/rest/top_judges?limit=10`,
            `GET ${baseUrl}/api/rest/search_cjp_documents?query=racial+bias&limit=3`,
        ],
        cors: '* (any origin)',
        auth: 'none (public, read-only)',
        tools,
    };
    return new Response(JSON.stringify(info, null, 2), {
        status: 200,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=300',
            ...corsHeaders(),
        },
    });
}
