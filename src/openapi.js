// Dynamic OpenAPI 3.1 spec for cajusticewatch.com REST API.
// Generated from the MCP tools/list response so it stays in sync with the
// canonical tool registry in functions/api/mcp.js.
//
//   GET /openapi.json → application/json OpenAPI 3.1 document
//
// Enables: ChatGPT custom actions, Perplexity Spaces, generic OpenAPI clients,
// Postman/Insomnia import.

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

function inputSchemaToParameters(inputSchema) {
    const params = [];
    if (!inputSchema || !inputSchema.properties) return params;
    const required = new Set(inputSchema.required || []);
    for (const [name, schema] of Object.entries(inputSchema.properties)) {
        params.push({
            name,
            in: 'query',
            required: required.has(name),
            description: schema.description || undefined,
            schema: {
                type: schema.type || 'string',
                ...(schema.default !== undefined ? { default: schema.default } : {}),
                ...(schema.minimum !== undefined ? { minimum: schema.minimum } : {}),
                ...(schema.maximum !== undefined ? { maximum: schema.maximum } : {}),
            },
        });
    }
    return params;
}

export async function onRequestGet(context) {
    const { request } = context;
    const baseUrl = new URL('/', request.url).toString().replace(/\/$/, '');

    const mcpUrl = `${baseUrl}/api/mcp`;
    const r = await fetch(mcpUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    let tools = [];
    if (r.ok) {
        const body = await r.json();
        tools = body.result?.tools || [];
    }

    const paths = {};
    for (const t of tools) {
        const parameters = inputSchemaToParameters(t.inputSchema);
        paths[`/api/rest/${t.name}`] = {
            get: {
                operationId: t.name,
                summary: t.description?.split('.')[0]?.slice(0, 120) || t.name,
                description: t.description || '',
                tags: ['cajusticewatch'],
                parameters,
                responses: {
                    200: {
                        description: 'Tool result as plain JSON.',
                        content: {
                            'application/json': {
                                schema: { type: 'object', additionalProperties: true },
                            },
                        },
                    },
                    400: {
                        description: 'Invalid arguments or upstream tool error.',
                        content: {
                            'application/json': {
                                schema: {
                                    type: 'object',
                                    properties: {
                                        _error: { type: 'string' },
                                        _code: { type: 'integer' },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        };
    }

    const spec = {
        openapi: '3.1.0',
        info: {
            title: 'California Justice Watch API',
            version: '0.1.0',
            description:
                'Public, read-only API for California criminal-justice accountability data: District Attorneys, public defenders, current judges, law enforcement officer misconduct, Commission on Judicial Performance discipline records (records + full-text decision PDFs), and POST decertifications. Use this OpenAPI spec to add cajusticewatch as a custom action in ChatGPT, a Perplexity Space, or any OpenAPI-aware AI agent. The same tools are also available via the canonical Model Context Protocol (MCP) endpoint at /api/mcp.',
            contact: {
                name: 'California Justice Watch',
                url: baseUrl,
            },
            license: {
                name: 'Public records (CC0-equivalent). Editorial scoring CC-BY 4.0.',
                url: `${baseUrl}/about`,
            },
        },
        servers: [{ url: baseUrl }],
        tags: [
            {
                name: 'cajusticewatch',
                description:
                    'California Justice Watch — public-data tools for AI agents researching California criminal-justice accountability.',
                externalDocs: {
                    description: 'MCP server documentation',
                    url: `${baseUrl}/api/mcp`,
                },
            },
        ],
        paths,
        components: {
            securitySchemes: {},
        },
        externalDocs: {
            description: 'MCP discovery manifest',
            url: `${baseUrl}/.well-known/mcp.json`,
        },
    };

    return new Response(JSON.stringify(spec, null, 2), {
        status: 200,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=600',
            ...corsHeaders(),
        },
    });
}
