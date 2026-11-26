// Minimal client for the hosted Concordium Agent Registry MCP service.
// https://agent-registry-mcp.concordium.com/mcp  (JSON-RPC 2.0, tools/call)
// The service holds no keys: builder tools return sign-ready payload hex.

const MCP_URL = 'https://agent-registry-mcp.concordium.com/mcp';
let nextId = 1;

async function callTool(name, args) {
  const res = await fetch(MCP_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method: 'tools/call', params: { name, arguments: args } }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`MCP ${name} HTTP ${res.status}`);
  const text = await res.text();
  // Response may be plain JSON or SSE-framed; extract the JSON payload.
  let jsonText = text;
  if (text.includes('data:')) {
    for (const line of text.splitlines()) {
      if (line.startsWith('data:')) { jsonText = line.slice(5).trim(); break; }
    }
  }
  const rpc = JSON.parse(jsonText);
  if (rpc.error) throw new Error(`MCP ${name} rpc error: ${JSON.stringify(rpc.error).slice(0, 300)}`);
  const content = rpc.result && rpc.result.content;
  if (!content || !content.length) throw new Error(`MCP ${name}: empty result`);
  const textPart = content.find((c) => c.type === 'text');
  if (rpc.result.isError) throw new Error(`MCP ${name} tool error: ${textPart ? textPart.text.slice(0, 400) : '?'}`);
  try { return JSON.parse(textPart.text); } catch { return textPart.text; }
}

module.exports = { callTool, MCP_URL };
