/**
 * @docs-italia/retrieval — testo dall'AST per la ricerca del sito
 * (search.jsonl) e frammenti per il RAG (chunks.jsonl); ricerca sulle
 * sezioni pubblicate, comune al server e al server MCP.
 */
export { blockText, chunks, estimateTokens, normalizeText, searchRecords, sectionsOf } from './text.ts';
export { normalizeQuery, search, type SearchHit, type SearchOptions } from './search.ts';
