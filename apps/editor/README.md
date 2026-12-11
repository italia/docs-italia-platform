# @docs-italia/editor

Interfaccia dell'editor (Vite + React): studio locale ed editor ospitato.

## Compiti

- Struttura del documento, editor del sorgente MyST (CodeMirror), anteprima con il renderer del sito.
- Schede Pagina, Problemi, Git, Metadati, Genera. "Pagina" (`src/PagePanel.tsx`): titolo, descrizione per i motori di ricerca e indirizzo della pagina aperta, salvati nel frontmatter; cambiare l'indirizzo rinomina il file e reindirizza quello vecchio.
- Editor visuale (`src/visual/`, Tiptap): la pagina come sequenza di blocchi, ognuno mostrato come nel sito; un clic lo apre nell'editor adatto (testo, avviso, figura, tabella, codice, etichetta, o sorgente per il resto). Al termine si riscrive solo quel blocco, con `applyEdits` di `@docs-italia/myst`: il resto del file resta identico. Ruoli, riferimenti e note dentro il testo sono pastiglie che tornano nel file come erano (`src/visual/ast.ts`).
- Lo stesso codice gira nello studio locale (SQLite) e nell'istanza (PostgreSQL).
- Studio su più documenti (`src/Workspace.tsx`, `docs-italia workspace` e `apps/desktop`): se il server risponde a `/api/workspace`, la pagina iniziale è l'elenco dei documenti e ogni documento si apre in `#/d/<id>`, con le API sotto `/d/<id>` (`setDocumentBase` in `src/api.ts`).

Piano di progetto: sezioni 5.2, 5.3, 5.6, 5.7.

Codice portato dal PoC (`_poc/apps/editor`) e poi esteso.

## Dipende da

- `@docs-italia/render`
- `@tiptap/*` (ProseMirror) per il testo dell'editor visuale
