/**
 * Server MCP sull'indice dell'esempio (todo.md, 7.4), con trasporto stdio.
 * Recupera e restituisce frammenti con le loro fonti; non genera risposte:
 * la risposta la scrive l'assistente che lo interroga.
 *
 *   claude mcp add docs-italia-rag -- bun /percorso/examples/rag/mcp.ts
 *
 * Strumenti: search_docs, get_section, list_documents.
 * Su stdout passa solo il protocollo: i messaggi vanno su stderr.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { connect } from './src/db.ts';
import { localEmbedder, type Embedder } from './src/embed.ts';
import { search, type Hit } from './src/search.ts';

const sql = connect();
let embedder: Promise<Embedder> | undefined;
// il modello si carica alla prima ricerca (qualche secondo la prima volta, poi è in cache)
const getEmbedder = () => (embedder ??= localEmbedder());

/** Ogni frammento porta documento, versione e URL canonico, per citare la fonte. */
const formatHit = (h: Hit, i: number) =>
  [`## ${i + 1}. ${h.path.slice(1).join(' › ')}`, `Documento: ${h.documentName} · versione: ${h.version}`, `Fonte: ${h.url}`, '', h.text.split('\n').slice(2).join('\n')].join('\n');

const server = new McpServer({ name: 'docs-italia-rag', version: '0.0.1' });

server.registerTool(
  'search_docs',
  {
    title: 'Cerca nei documenti di Docs Italia',
    description:
      'Ricerca ibrida (semantica e per parole) nelle linee guida pubblicate su Docs Italia. Restituisce frammenti di testo con il percorso dei titoli, il documento, la versione e l\'URL da citare. ' +
      'Hybrid (semantic + keyword) search over guidelines published on Docs Italia (Italian public administration). Returns passages with heading path, document, version and the URL to cite. Queries can be in Italian or English; Italian works best.',
    inputSchema: {
      query: z.string().min(2).describe('Domanda o parole da cercare / question or keywords'),
      document: z.string().optional().describe('Limita a un documento (slug, es. lg-pdnd-docs); vedi list_documents'),
      limit: z.number().int().min(1).max(20).optional().describe('Numero di frammenti (predefinito 5)'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ query, document, limit }) => {
    const hits = await search(sql, await getEmbedder(), query, { document, limit: limit ?? 5 });
    const text = hits.length ? hits.map(formatHit).join('\n\n---\n\n') : 'Nessun risultato.';
    return { content: [{ type: 'text', text }] };
  },
);

server.registerTool(
  'get_section',
  {
    title: 'Leggi una sezione',
    description:
      'Testo completo di una sezione, a partire dall\'URL restituito da search_docs (con l\'ancora). Utile quando un frammento è parte di una sezione più lunga. ' +
      'Full text of a section, given a URL returned by search_docs.',
    inputSchema: { url: z.string().describe('URL della sezione, con #ancora') },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ url }) => {
    // i frammenti di una sezione lunga hanno lo stesso URL: si riuniscono in ordine
    const rows = await sql`select c.text, c.path, d.name, d.version, d.base_url || c.url as url
      from rag_chunk c join rag_document d on d.slug = c.document
      where d.base_url || c.url = ${url} order by c.ord`;
    if (!rows.length) return { content: [{ type: 'text', text: `Sezione non trovata: ${url}` }], isError: true };
    const seen = new Set<string>();
    const body = rows
      .flatMap((r: { text: string }) => r.text.split('\n').slice(2).join('\n').split('\n\n'))
      .filter((b: string) => (seen.has(b) ? false : (seen.add(b), true))) // l'ultimo blocco si ripete nel frammento successivo
      .join('\n\n');
    const r = rows[0];
    return { content: [{ type: 'text', text: `# ${r.path.slice(1).join(' › ')}\nDocumento: ${r.name} · versione: ${r.version}\nFonte: ${r.url}\n\n${body}` }] };
  },
);

server.registerTool(
  'list_documents',
  {
    title: 'Elenca i documenti',
    description: 'Documenti indicizzati, con slug, nome, versione, tag e numero di frammenti. / Indexed documents.',
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async () => {
    const rows = await sql`select d.slug, d.name, d.version, d.tags, d.base_url, count(c.*)::int as n
      from rag_document d left join rag_chunk c on c.document = d.slug group by d.slug order by d.name`;
    const text = rows.map((r: { slug: string; name: string; version: string; tags: string[]; base_url: string; n: number }) =>
      `- ${r.slug}: ${r.name} (versione ${r.version}; ${r.n} frammenti; tag: ${r.tags.join(', ') || '—'}) ${r.base_url}`).join('\n');
    return { content: [{ type: 'text', text }] };
  },
);

await server.connect(new StdioServerTransport());
console.error('docs-italia-rag: server MCP pronto (stdio)');
