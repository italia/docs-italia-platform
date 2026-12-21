/**
 * @docs-italia/mcp — server MCP dell'istanza per assistenti e agenti
 * (todo.md, 7.4). Il server lo monta su /mcp (apps/server/src/api.ts).
 *
 * - Strumenti in sola lettura: search_docs, get_section, get_toc, list_documents, list_versions.
 * - Una risorsa MCP per ogni pagina pubblicata (docsitalia://…), in Markdown.
 * - Trasporto Streamable HTTP senza sessioni; i limiti di frequenza li applica il server.
 */
export { mcpHandler, rpcError } from './http.ts';
export { createServer, SERVER_NAME, SERVER_VERSION } from './server.ts';
export { parseLocation, pageUrl, versionBase, resourceUri, UserError, type BundleReader, type CatalogDeps } from './catalog.ts';
export { sliceSection, toMarkdown, type LinkContext } from './markdown.ts';
