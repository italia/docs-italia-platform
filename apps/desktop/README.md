# @docs-italia/desktop

Studio desktop: l'editor dello studio su più documenti, ognuno nella cartella del proprio repository Git. È un'alternativa a `docker compose up` per chi non usa Docker, e nelle cartelle dei documenti non aggiunge niente.

## Cosa fa

- **Elenco dei documenti.** Si aggiunge la cartella di un documento già clonato, scelta con il selettore del sistema, oppure si clona un repository da un indirizzo `https://`. Per ora solo repository pubblici.
- **Nuovo documento dal modello.** Titolo, descrizione facoltativa e nome della cartella (proposto dal titolo). L'app crea la cartella nella cartella dei documenti (predefinita `Documenti/Docs Italia`, si cambia con "Cambia…"), ci scrive il modello, la rende un repository Git con un primo commit e apre il documento. Il modello (`packages/toolkit/src/template.ts`) ha una pagina iniziale e tre capitoli, uno con un sottocapitolo, con esempi di elenchi, citazioni, `pull-quote`, `epigraph`, avvisi, testo suggerito, glossario, note, codice, tabelle (anche con didascalia), una figura e riferimenti incrociati. Ogni pagina spiega i costrutti che usa.
- **Stesso editor dello studio.** Sorgente, editor visuale, anteprima, problemi, Git (branch e commit), metadati. Ogni documento si apre sotto `/d/<id>`.
- **Nome ed email dei commit** si impostano una volta nell'app e valgono per tutti i documenti: chi non ha mai configurato Git può fare commit lo stesso.
- **Controllo di Git.** Se il comando `git` non c'è, l'app spiega come installarlo. Senza Git si modifica e si salva nei file, ma non si clona e non si fa commit.
- **Fuori dalle cartelle dei documenti.** Elenco, impostazioni e bozze (un SQLite per documento) stanno nella cartella dei dati dell'app. Togliendo un documento dall'elenco la cartella resta dov'è; riaggiungendola tornano anche le bozze.

Non c'è ancora: push, pull request, accesso a GitHub per i repository privati, generazione del sito, del PDF e dell'EPUB dentro l'app pacchettizzata (si fa con `docs-italia build` o nella CI del repository).

## Come è fatto

Il guscio è sottile. `src/index.ts` (processo principale [Electrobun](https://electrobun.dev), runtime Bun) avvia `startWorkspace` di `@docs-italia/toolkit` su `127.0.0.1` con una porta libera e apre una finestra su quell'indirizzo. Aggiunge solo quello che il browser non sa fare: selettore delle cartelle, link aperti nel browser di sistema, menu dell'applicazione, cartella dei dati dell'utente.

Tutto il resto è lo stesso codice che gira nel browser con:

```sh
(cd apps/editor && bun run build) && bun run docs-italia workspace   # http://127.0.0.1:4323
```

Sicurezza del server locale: ascolta solo su `127.0.0.1`; le richieste che modificano qualcosa devono avere l'intestazione `X-Docs-Italia`; accetta solo l'intestazione `Host` del proprio indirizzo (contro il DNS rebinding); il clone accetta solo `https://`, senza credenziali nell'URL. La finestra è in `sandbox`: la pagina non parla con il processo principale se non via HTTP.

## Sviluppo e build

Electrobun 2.x arriva con il toolchain Hutch: al primo comando il pacchetto npm `electrobun` scarica Hutch, Bun e l'SDK (in `~/.hutch` e in `.hutch/devkit`, che non va in Git).

```sh
bun install
(cd apps/editor && bun run build)        # l'interfaccia viene copiata nel pacchetto
cd apps/desktop
bun run dev                              # build di sviluppo e avvio
bun run build                            # build/dev-<os>-<arch>/
bun run build:stable                     # build di rilascio, in artifacts/
```

Il controllo dei tipi del guscio richiede `.hutch/devkit` (dopo `bunx electrobun prepare`): `bunx tsc --noEmit -p apps/desktop`. Per questo non è nel `typecheck` della radice.

Provato su macOS arm64 (build di sviluppo, 102 MB). Windows e Linux sono supportati da Electrobun ma non ancora provati. Mancano icona, firma e notarizzazione.

Piano di progetto: sezione 5.7.

## Dipende da

- `@docs-italia/toolkit` (`startWorkspace`)
- `electrobun` 2.0.8 (bootstrap npm del toolchain Hutch)
