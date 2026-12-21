# @docs-italia/mcp

Server MCP (Model Context Protocol) dell'istanza, per assistenti e agenti. Il server lo monta su `/mcp` (`apps/server/src/api.ts`): non è un processo a parte.

Recupera e restituisce testo dei documenti pubblicati con le sue fonti; non genera risposte. Piano di progetto: sezione 7.4.

## Strumenti

Tutti in sola lettura.

| Strumento | Cosa fa |
|---|---|
| `search_docs` | Passaggi più pertinenti, con percorso dei titoli, documento, versione e URL da citare. Filtri per publisher, documento e versione |
| `get_section` | Testo Markdown di una pagina o di una sezione, dall'URL del sito (o `docsitalia://…`) oppure da documento, versione, pagina e ancora |
| `get_toc` | Indice di una versione, con gli URL delle pagine e, a richiesta, delle sezioni |
| `list_documents` | Catalogo, con filtri per testo, tag e publisher |
| `list_versions` | Versioni pubblicate, con tipo, data e versione predefinita |

**Risorse**: `docsitalia://{publisher}/{progetto}/{documento}/{lingua}/{versione}/{pagina}`, una per pagina, in Markdown. L'elenco comprende le pagine delle versioni predefinite; si legge qualsiasi versione pubblicata.

Regole comuni:

- ogni risultato porta l'URL del sito (con lo slug vero della versione, mai l'alias), il nome del documento e la versione; dice quando la versione non è la predefinita;
- versioni ritirate: non si leggono; archiviate: fuori dalla ricerca;
- il Markdown viene dall'AST del pacchetto (`markdown.ts`): link interni, rimandi e immagini puntano al sito, le etichette `(nome)=` sono tolte, in fondo ci sono solo le note citate.

## Ricerca

Per ora senza vettori: il full-text in italiano del sito (`packages/retrieval/src/search.ts`) in modalità "almeno una parola", ordinato con `ts_rank` normalizzato sulla lunghezza della sezione. Funziona con domande in italiano scritte per esteso, non con domande in inglese su documenti italiani. La ricerca semantica (7.3) arriverà dietro lo stesso `search_docs`.

## Trasporto e accesso

- Streamable HTTP **senza sessioni**, risposte JSON: ogni `POST` crea il suo server. `GET` e `DELETE` rispondono 405.
- CORS aperto: contenuti pubblici, nessun cookie.
- Limite di frequenza per indirizzo nel server (`MCP_RATE_LIMIT`, 60 al minuto); dietro un proxy serve `TRUST_PROXY=1`. `MCP=0` spegne il server MCP.
- Nessun registro delle domande.

## Provarlo

```sh
claude mcp add --transport http docs-italia http://127.0.0.1:8080/mcp
npx @modelcontextprotocol/inspector   # trasporto "Streamable HTTP", URL …/mcp
```

Test: `bun test` in questa cartella (sezioni, Markdown, indirizzi) e `apps/server/test/server.test.ts` (strumenti, risorse e HTTP con un client MCP vero).

## Dipende da

- `@docs-italia/retrieval`, `@docs-italia/myst` (serializzatore), `@docs-italia/schema`
- `@modelcontextprotocol/sdk`, `zod`
