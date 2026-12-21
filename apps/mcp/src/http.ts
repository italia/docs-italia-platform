/**
 * Trasporto Streamable HTTP, senza sessioni: ogni richiesta POST crea il suo
 * server e il suo trasporto e riceve la risposta in JSON. Gli strumenti sono
 * in sola lettura e non hanno stato, quindi non servono sessioni né flussi
 * SSE, e il server si può replicare senza affinità tra le richieste.
 */
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { CatalogDeps } from './catalog.ts';
import { createServer } from './server.ts';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, GET, DELETE, OPTIONS',
  'access-control-allow-headers': 'content-type, accept, authorization, mcp-protocol-version, mcp-session-id, last-event-id',
  'access-control-expose-headers': 'mcp-session-id, mcp-protocol-version',
  'access-control-max-age': '86400',
};

export const rpcError = (status: number, message: string, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }), {
    status,
    headers: { 'content-type': 'application/json', ...CORS, ...headers },
  });

/**
 * Gestore delle richieste a /mcp. I contenuti sono pubblici e non ci sono
 * cookie: CORS aperto, così funzionano anche i client nel browser.
 */
export function mcpHandler(deps: CatalogDeps): (req: Request) => Promise<Response> {
  return async (req) => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    // GET (flusso SSE) e DELETE (fine sessione) servono solo con le sessioni
    if (req.method !== 'POST') return rpcError(405, 'Metodo non ammesso: questo server MCP è senza sessioni e risponde solo a POST.', { allow: 'POST, OPTIONS' });
    const server = createServer(deps);
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    try {
      await server.connect(transport);
      const res = await transport.handleRequest(req);
      const headers = new Headers(res.headers);
      for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
    } finally {
      await server.close();
    }
  };
}
