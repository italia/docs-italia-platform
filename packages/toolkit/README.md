# @docs-italia/toolkit

CLI docs-italia: init, check, build, dev, studio, workspace, publish, mcp.

## Compiti

- CLI `docs-italia` usata nei repository dei documenti, in CI e dal worker della piattaforma.
- Build del pacchetto, anteprima locale con ricaricamento automatico, server dello studio con SQLite.
- Studio su più documenti (`workspace.ts`, `docs-italia workspace`): ogni documento servito da `createStudio` sotto `/d/<id>`, elenco e bozze nella cartella dei dati dell'app. Lo usa l'app desktop (`apps/desktop`).
- Scheda "Pagina" dello studio (`pages.ts`): titolo e descrizione nel frontmatter, rinomina della pagina con indice, link, bozze, `previous_slugs` e `redirects` di `toc.json` aggiornati.
- Modello di documento (`template.ts`): indice, tre capitoli e un sottocapitolo con esempi di tutti i costrutti principali. Lo usano "Nuovo documento" dello studio desktop e `docs-italia init --modello`.
- Invio del pacchetto a un'istanza; server MCP locale sul repository.

Piano di progetto: sezioni 4.1, 4.2, 5, 7.4.

Codice portato dal PoC (`_poc/packages/toolkit`) e poi esteso.

## Dipende da

- `@docs-italia/schema`
- `@docs-italia/myst`
- `@docs-italia/render`
- `@docs-italia/export`
- `@docs-italia/retrieval`
- `@docs-italia/forge`
