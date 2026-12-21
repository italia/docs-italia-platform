# @docs-italia/retrieval

Testo, sezioni e frammenti per ricerca e RAG; ricerca ibrida.

## Compiti

- Sezioni e record per la ricerca del sito (`search.jsonl`).
- Frammenti per il RAG (`chunks.jsonl`) con il percorso dei titoli in testa e hash del contenuto.
- Normalizzazione del testo (apostrofi) prima di ricerca ed embedding.
- Ricerca sulle sezioni pubblicate (`search.ts`), condivisa dal server (`/api/search`, per il sito) e dal server MCP: full-text di PostgreSQL in italiano, con tutte le parole (`match: 'all'`, il sito) o almeno una (`match: 'any'`, le domande per esteso degli assistenti).
- In seguito: ricerca ibrida (full-text + vettoriale con Reciprocal Rank Fusion), provata in `examples/rag`.

Piano di progetto: sezioni 7.2, 7.3, 7.4.

Codice portato dal PoC (`_poc/packages/toolkit/src/text.ts`) e poi esteso.

## Dipende da

- `@docs-italia/schema`
