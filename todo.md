# Nuovo Docs Italia — piano

Versione 12 · 21 dicembre 2026 — task della ricerca semantica con pgvector (7.7)

Versione 11 · 21 dicembre 2026 — server MCP senza vettori su `/mcp` (7.4), anticipato rispetto al resto della fase 6; ricerca in `retrieval`; limiti di frequenza dall'ultima voce di `X-Forwarded-For`

Versione 10 · 14 dicembre 2026 — seed ridotto (versione attuale e due precedenti per documento), lista degli URL del sito attuale in `data/` (B1), redirect dei vecchi URL in formato Astro, sitemap del sito (E7); release v0.2.0 in produzione

Versione 9 · 14 dicembre 2026 — sezione 0 aggiornata: istanza su AKS (decisione 4), per ora le organizzazioni italia e teamdigitale, istanza esclusa dai motori di ricerca

Versione 8 · 11 dicembre 2026 — editor visuale come interfaccia principale, MyST solo come formato di salvataggio (5.3); frontmatter delle pagine e redirect (3.4, 3.7); studio desktop (5.7)

Versione 7 · 11 dicembre 2026 — priorità al passaggio dal sito attuale al nuovo (sezione 0, con l'elenco dei task)

Versione 6 · 17 novembre 2026 — adottato MyST; aggiunti RAG e server MCP; risultati del PoC del toolkit (sezione 12); dashboard di amministrazione (6.6)

## Sintesi

Obiettivi:

1. **Salvare ciò che c'è oggi** e ripopolare un nuovo Docs Italia partendo dai repository GitHub, senza dipendere dal database di Read the Docs.
2. **Due formati di documento**: l'RST attuale, invariato, e un nuovo formato Markdown più semplice, con l'alberatura del documento in un file JSON. Entrambi producono lo stesso albero sintattico (AST).
3. **Build e anteprima nei repository**: ogni documento si costruisce e si visualizza in locale e in CI, come fa oggi `eid-wallet-it-docs`. Docs Italia riceve un pacchetto già pronto e lo pubblica.
4. **Editor nel repository**: un'applicazione avviabile con Docker Compose, con SQLite per lo stato locale, che domani ospiterà un editor visuale per il Markdown.
5. **Contenuti interrogabili da sistemi di intelligenza artificiale**: i documenti pubblicati vengono indicizzati in un database vettoriale, e un server MCP (Model Context Protocol) espone ricerca e lettura agli assistenti e agli agenti (RAG, *retrieval-augmented generation*).
6. **Piattaforma riusabile**: server TypeScript, sito Astro, PostgreSQL, file server, editor Vite + React; il tutto installabile da altre PA come propria istanza.

Le scelte principali:

- **Il formato Markdown è MyST** (decisione presa), non Markdown semplice. MyST è un'estensione di CommonMark con direttive e ruoli equivalenti a quelli Sphinx, ha un parser TypeScript, un AST documentato e un serializzatore che riscrive l'AST in Markdown. Due repository del corpus lo usano già.
- **Un solo AST per i due formati**: l'AST di MyST. L'RST viene letto da Sphinx e convertito in quell'AST; il MyST viene letto direttamente in TypeScript. Sito, PDF, EPUB, ricerca ed editor lavorano tutti sull'AST, senza sapere da quale formato viene.
- **L'unità di pubblicazione è un pacchetto** (AST, indice, risorse, PDF, EPUB). Lo producono allo stesso modo la CLI in locale, la GitHub Action nel repository e il worker della piattaforma.
- **Ricerca e RAG partono dagli stessi dati**: le sezioni del pacchetto alimentano sia la ricerca testuale del sito sia gli embedding. Gli embedding vivono in PostgreSQL con pgvector, quindi non serve un secondo database.
- **Le versioni non ricostruibili** con la toolchain nuova vengono pubblicate come **versioni archiviate**, cioè l'HTML e i file scaricabili prodotti oggi, serviti così come sono.

---

## 0. Priorità attuale: sostituire il sito attuale

Dall'11 dicembre 2026 la priorità è **mettere online la nuova piattaforma al posto di docs.italia.it**. Tutto quello che non serve al passaggio (RAG, studio ed editor, anteprime delle PR, GitHub Action con OIDC) aspetta. Il server MCP senza vettori è stato anticipato il 21 dicembre 2026 (7.4): usa solo la ricerca e i pacchetti che il passaggio richiede già, e si spegne con `MCP=0`.

**Infrastruttura di destinazione (decisa)**: il cluster AKS `developers-italia-prod`, con il chart di `deploy/helm/docs-italia` e la CI di `.github/workflows/ci.yml`. Due ambienti: **test** (`https://docs-italia-test.developers.italia.it`, deploy a ogni push su `main`) e **produzione** (`https://docs-italia.developers.italia.it`, deploy a ogni tag `vX.Y.Z`, con release GitHub). I values degli ambienti stanno in `teamdigitale/k8s-configuration`, `helm/docs-italia/`. Il dominio `docs.italia.it` arriverà su questa istanza al passaggio (G4).

**Organizzazioni, per ora**: `italia` e `teamdigitale`, su cui abbiamo i permessi. AgID, INGV, icdp-digital-library e pagopa vengono dopo (A2).

### 0.1 Quando il passaggio è "fatto"

1. L'istanza è online su un dominio di prova, in HTTPS, con il sito escluso dai motori di ricerca finché il DNS non passa.
2. **Tutti i 105 documenti dell'inventario** sono pubblicati. Per ognuno la **versione predefinita è ricostruita** con la toolchain nuova ed è navigabile: indice, tutte le pagine, immagini, pagina singola, PDF ed EPUB scaricabili. Le altre versioni attive sono ricostruite o archiviate (2.3).
3. **Ogni URL pubblico del sito attuale**, non solo la radice delle versioni, risponde sul nuovo sito con 200, oppure con un 301 verso la pagina equivalente, oppure con un 410 motivato. Nessun 404 su un URL che oggi risponde. Il rapporto è nel repository.
4. Le ancore delle versioni predefinite (`pagina.html#sezione`) esistono anche nelle pagine nuove, o hanno un id di compatibilità.
5. Dopo il cambio del DNS gli URL restano quelli di oggi. Si invia la sitemap a Search Console, si leggono ogni giorno i 404 e si aggiungono redirect. Il ritorno al sito attuale resta possibile per tutto il periodo di stabilizzazione.

### 0.2 Da dove si parte

- **Fatto**: server con sincronizzazione da `italia-conf`, worker, conversione RST, pubblicazione (12.7). Sito Astro con URL compatibili, alias, `_images/`, download ai vecchi URL, sitemap, canonici, pagina 410 per le versioni ritirate. Dashboard con magic link. Banco esteso con 201 versioni su 205. Demo locale con 229 versioni di 93 documenti. **Istanza online su AKS** (chart Helm, immagini e chart pubblicati dalla CI, release v0.1.0 in produzione).
- **Stato dell'istanza di produzione** (verificato il 14 dicembre 2026): 2 publisher, `italia` (71 documenti) e `teamdigitale` (3); ogni documento ha **solo la bozza**, perché le versioni dell'inventario non sono state importate (D3). L'ambiente di test ha solo `teamdigitale` (3 documenti); la pagina di errore di nginx vista su `/api/publishers` era passeggera. Prima di C3 entrambi erano indicizzabili (`robots.txt` aperto, nessun `noindex`); C3 è sul test dal deploy di `main` e in produzione con la release v0.2.0.
- **La bozza** è la versione costruita dal branch predefinito del repository (`master` o `main`), come nel sito attuale: è pubblica, all'URL `/…/it/bozza/`, e non è un testo riservato in lavorazione. La versione *attuale* è un'altra cosa: quella predefinita, cioè l'ultima release (alias `stabile`) o quella indicata in `versions.default`. Coincidono solo nei documenti senza release (26 dei 65 di `italia` e `teamdigitale`). La piattaforma crea la bozza per ogni documento, anche dove il sito attuale non la pubblica (per esempio `codice-amministrazione-digitale-docs`): da decidere se nasconderla in quei casi.
- **Manca**:
  - la sincronizzazione da GitHub reale con la GitHub App: `GitHubForge` non è stato provato con un'App, e la modalità di accesso a GitHub della produzione va verificata in **Stato dei collegamenti**;
  - la **lista completa degli URL del sito attuale** (fotografia, 2.1, punto 4). `url-compat.ts` oggi prova solo la radice di ogni documento e di ogni versione, non le pagine, le immagini e le ancore;
  - le versioni archiviate, nel server e nel sito;
  - i redirect: tabella, regole e redirect personalizzati di Read the Docs (decisione 5).
- **Trovato preparando questa sezione**: **25 documenti** (6 di INGV, molte linee guida AgID, `lg-io-docs`, `lg-pagopa-docs`…) hanno oggi un URL canonico nella forma `/docs/<documento>/<lingua>/<versione>/`, senza publisher e progetto. Read the Docs lo usa per i documenti che non stanno in un progetto di `projects_settings.yml`. Il sito nuovo non ha questa route. `url-compat.ts` divide il percorso come se fosse `/<publisher>/<progetto>/<documento>/` e conta questi URL come "non importati" invece che come errori, quindi il risultato "245 URL su 245" va ricontrollato.

### 0.3 Task

Le sigle servono a citare i task da commit, issue e dashboard. Fra parentesi le dipendenze.

**A. Decisioni e accessi (bloccanti, da chiedere subito)**

- [x] **A1** Dove gira l'istanza (decisione 4): **AKS `developers-italia-prod`**, con i due ambienti di test e produzione (vedi sopra). Restano da scrivere chi la gestisce e i backup (C4).
- [ ] **A2** Accessi: chi gestisce il DNS di `docs.italia.it` e con quali tempi, la proprietà del dominio in Google Search Console, gli amministratori delle organizzazioni GitHub per installare la GitHub App. **Per ora `italia` e `teamdigitale`**, su cui abbiamo i permessi; AgID, INGV, icdp-digital-library e pagopa dopo.
- [ ] **A3** Redirect personalizzati di Read the Docs (decisione 5): chiederli a chi gestisce l'istanza attuale, con un dump o un export per progetto. Anche le impostazioni di dominio e di versione che l'API non espone.
- [ ] **A4** Statistiche: verificare quale strumento usa oggi il sito (ad esempio Web Analytics Italia) e riportarlo sul nuovo, per poter confrontare il traffico prima e dopo il passaggio.
- [ ] **A5** Testi di privacy, cookie e note legali (oggi sono segnaposto) e dichiarazione di accessibilità: chi li fornisce.
- [ ] **A6** Commenti del forum (decisione 2): per il passaggio basta una scelta provvisoria, ad esempio un link alla discussione.
- [ ] **A7** Servizio SMTP per i magic link della dashboard (decisione 8).

**B. Fotografia e lista degli URL** (fase 0, ora bloccante per la verifica: se il lavoro su cloud non è pronto, la lista degli URL si fa qui perché è leggera)

- [x] **B1** Lista completa degli URL pubblici di `docs.italia.it`: per ogni URL lo stato, la `Location` dei redirect attuali e il tipo (pagina, immagine, download, statico, altro). **Fatto** (14 dicembre 2026): `data/url-attuali.tsv`, generato da `apps/site/scripts/url-attuali.ts`. Il sito non ha una sitemap (`/sitemap.xml` risponde 404, anche per progetto), ma ogni versione costruita con Sphinx pubblica `searchindex.js` con l'elenco di tutte le sue pagine (`docnames`) e i titoli, pagine orfane comprese. Risultato: 11.187 URL, di cui 8.820 pagine di 198 versioni (8.771 rispondono 200; le 49 che danno 404 sono tutte di `daf-docs`, nell'indice ma non pubblicate), più radici, pagine `/projects/`, download e i 611 file sotto `/media/` a cui i download rimandano. 7 versioni dell'inventario non hanno più `searchindex.js` (404, elencate dallo script). `genindex.html` risponde 404 ovunque. Mancano immagini e ancore, che vengono dal crawl delle pagine (B2).
- [ ] **B2** Ancore: dal crawl, gli `id` presenti in ogni pagina delle versioni predefinite. Salvate in `inventario/ancore-attuali.jsonl`.
- [ ] **B3** Download di PDF, EPUB e HTML compresso di tutte le 205 versioni (2.1, punto 2).
- [ ] **B4** Copia dell'HTML delle versioni che non si ricostruiscono, o che non conviene ricostruire, per le versioni archiviate (2.1, punto 3).
- [ ] **B5** Ordine della home e progetti in evidenza (2.1, punto 5).
- [ ] **B6** URL più visitati e più linkati, da Search Console o dai log: servono a scegliere le pagine per il controllo a mano e per il confronto visivo.
- [ ] **B7** Nuova istantanea dell'inventario dell'API a ridosso del passaggio, per le versioni pubblicate nel frattempo. Aggiornare le 4 versioni che non esistono più.

**C. Istanza online (di prova)** (A1)

- [x] **C1** Istanza di produzione: **chart Helm su AKS** (`deploy/helm/docs-italia`): sito, server con dashboard, worker, Job delle migrazioni, volume ReadWriteMany per i file, ingress con TLS (cert-manager); PostgreSQL esterno. `deploy/compose` resta per le installazioni piccole (8).
- [x] **C2** Immagine del toolkit (server, worker e sito) e chart costruiti dalla CI e pubblicati su `ghcr.io`: `sha-<commit>` da `main`, `X.Y.Z` dai tag.
- [x] **C3** Istanza fuori dai motori di ricerca: `NOINDEX=1` mette `Disallow: /` in `robots.txt` e `X-Robots-Tag: noindex, nofollow` su ogni risposta di sito, API e dashboard. Nel chart `config.noindex: "1"` per default; si mette a `"0"` solo in G4. Arriva sul test con il deploy da `main`, sulla produzione con il prossimo tag.
- [ ] **C4** Backup di PostgreSQL e dell'object storage, con una prova di ripristino.
- [ ] **C5** Monitoraggio: disponibilità, errori del server e del worker, e un **registro dei 404** con URL e referrer, consultabile dalla dashboard. Servirà soprattutto dopo il passaggio (G5).
- [ ] **C6** Cache davanti al sito (proxy o CDN) e prova di carico sulle pagine più visitate (B6): il sito è renderizzato dal server a ogni richiesta.

**D. Popolamento completo** (C1, A2)

- [ ] **D1** GitHub App installata **su `italia` e `teamdigitale`** e prova di `GitHubForge` (13, passo 2); le altre quattro organizzazioni dopo. Webhook attivi, così l'istanza resta allineata ai repository fino al passaggio.
- [ ] **D2** Sincronizzazione dei publisher: **per ora `italia` e `teamdigitale`** (fatta in produzione); gli altri 4 dopo. `organizzazione-quattro-gatti/docs-content2` è un documento di prova, senza publisher: non si importa (D5).
- [ ] **D3** Le versioni dall'inventario, con l'obiettivo del 100% delle versioni predefinite ricostruite. **Per ora tutti i documenti attivi di `italia` e `teamdigitale`, con un seed ridotto**: basta mostrare che si può cambiare versione, quindi per ogni documento la bozza, la versione attuale e **le due precedenti**. Sono 65 documenti e 92 versioni (invece di 157): 26 bozze, che esistono già, e 66 versioni nuove; 19 documenti avranno più di una versione oltre alla bozza. Il documento che perde di più è `codice-amministrazione-digitale-docs` (da 35 a 3). Esclusi `publiccodeyml`, `publiccodeyml-en` e `writing-toolkit`, le cui versioni non esistono più su GitHub (B7). Il file è `data/seed-italia-teamdigitale.json`:

  ```sh
  curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H 'content-type: application/json' \
    --data @data/seed-italia-teamdigitale.json https://docs-italia.developers.italia.it/api/admin/seed
  ```

  Il seed accoda solo le versioni non ancora pubblicate. Le altre versioni dell'inventario si aggiungono dopo, rilanciando il seed con l'inventario completo filtrato per organizzazione.
- [ ] **D4** Elenco dei documenti che mancano (105 nell'inventario, 86 nel banco esteso, 93 nella demo), con la causa di ciascuno.
- [ ] **D5** I 25 documenti con URL `/docs/<documento>/…`: decidere l'URL nuovo (sotto publisher e progetto, se sono in `italia-conf`, oppure la stessa forma di oggi) e servire quello vecchio con un 301 o direttamente. Correggere `url-compat.ts`, che li conta come non importati. **Proposta già in `data/redirects.json`**: 301 verso publisher e progetto dell'inventario (per esempio `/docs/lg-pagopa-docs/…` → `/italia/pagopa/lg-pagopa-docs/…`).
  **Deciso** (14 dicembre 2026): i documenti senza publisher **non si pubblicano**. Non sono in nessun italia-conf perché sono prove o lavori abbandonati, e i loro vecchi URL restano 404 (nessun redirect). Nell'inventario sono `cie-id-overview` (org `italia`, documento iniziato e mai portato avanti) e `docs-content2` (org `organizzazione-quattro-gatti`, contenuto di prova), entrambi senza versioni attive. In futuro la dashboard permetterà di assegnarli a un progetto e pubblicarli, scrivendo in `italia-conf` con l'API di GitHub (6.6, "Documenti senza publisher").
- [ ] **D6** Versioni archiviate nel server e nel sito (2.3, 13, passi 8 e 9): HTML della fotografia servito agli stessi URL con la cornice del nuovo sito. Ci vanno le versioni che non si costruiscono e le 4 non più scaricabili (B4).
- [ ] **D7** Errori del controllo nelle versioni predefinite: distinguere quelli della conversione, da correggere prima del passaggio, da quelli dei sorgenti, rotti anche oggi, che si segnalano agli editori (13, passi 12 e 13).

**E. URL, redirect e indicizzazione** (B1, B2, D3)

- [ ] **E1** Test di compatibilità su **tutti gli URL di B1**, non solo sulle radici: pagine, sottocartelle, `index.html`, `pagina-singola.html`, `_images/`, download. Per ogni URL il risultato atteso (200, 301 verso X, 410) e quello ottenuto. Rapporto in `inventario/compat-url.md`. Gira contro l'istanza di prova, in CI o di notte.
- [ ] **E2** Tabella dei redirect nel server (PostgreSQL), applicata prima del 404, gestibile dalla dashboard e importabile da file. Tipi: URL esatto, prefisso (documento spostato), versione non più pubblicata verso la stessa pagina della predefinita.
- [ ] **E3** Regole per i percorsi propri di Sphinx e di Read the Docs che compaiono in B1: `_static/`, `_sources/*.txt`, `genindex.html`, `search.html?q=` (verso `/ricerca`), `objects.inv` (usato dall'intersphinx di altri documenti: decidere se generarlo), le pagine `/projects/<documento>/` e quelle di publisher e progetto. **Fatti** (14 dicembre 2026): i redirect che dipendono dal documento sono nel formato di `redirects` di Astro, in `data/redirects.json`, generato dall'inventario con `apps/site/scripts/redirect.ts` e caricato da `astro.config.mjs` al build. Sono `/projects/<documento>/` verso la radice del documento e `/docs/<documento>/…` (D5). Quelli che non dipendono dal documento sono route del sito: `/media/<formato>/<documento>/<versione>/<file>` verso il download, `/search/?q=&project=` e `…/search.html?q=` verso `/ricerca`. Restano `_static/`, `_sources/` e `objects.inv`.
- [ ] **E4** Redirect personalizzati di Read the Docs (A3) importati nella tabella.
- [ ] **E5** Ancore: confronto fra gli id di B2 e quelli delle pagine nuove. Dove mancano, il convertitore emette anche l'id vecchio (6.4). Rapporto con il numero di ancore perse per documento.
- [ ] **E6** Sitemap e canonici confrontati con quelli attuali. La sitemap elenca solo URL che rispondono 200.
- [ ] **E7** **Sitemap del sito**, da inviare a Search Console in G4. Oggi c'è `/sitemap.xml` scritto a mano (`apps/site/src/pages/sitemap.xml.ts`): pagine istituzionali, publisher, progetti e pagine delle versioni predefinite, letti dall'API (`/api/sitemap`). Da decidere se tenerla così o passare al plugin `@astrojs/sitemap`. Il plugin genera la sitemap al build e, con `output: 'server'`, vede solo le pagine statiche: le pagine dei documenti, che sono dinamiche, andrebbero passate a mano con `customPages`, e ogni nuova pubblicazione richiederebbe un nuovo build. Per un sito che cambia a ogni pubblicazione la sitemap generata a ogni richiesta è più adatta. In ogni caso servono: un indice di sitemap quando le pagine superano 50.000 (oggi circa 9.000), `lastmod` dalla data della build e le versioni non predefinite escluse.

**F. Verifica e qualità** (D, E)

- [ ] **F1** Crawl completo dell'istanza di prova (`apps/site/scripts/crawl.ts`), senza errori dovuti alla piattaforma. Gli errori presenti anche sul sito attuale sono elencati a parte.
- [ ] **F2** Confronto visivo automatico (screenshot) fra sito attuale e nuovo, sulla pagina iniziale di ogni versione predefinita e sulle pagine di B6.
- [ ] **F3** PDF ed EPUB di ogni versione predefinita: esistono, si aprono, numero di pagine confrontato con quello attuale. Confronto con il LaTeX sui documenti con più `only:: format_latex` (13, passo 5).
- [ ] **F4** Ricerca su tutti i documenti: alcune domande note, con il risultato atteso.
- [ ] **F5** Verifica di accessibilità WCAG 2.1 AA sulle pagine tipo e dichiarazione di accessibilità (A5).
- [ ] **F6** Revisione con alcuni editori (AgID, Dipartimento, INGV) sui loro documenti, con un modulo per segnalare i problemi.
- [ ] **F7** Rapporto di prontezza: una pagina con tutti i numeri di 0.1 (documenti, versioni, URL, ancore, download), da mostrare per la decisione sul passaggio.

**G. Passaggio** (F7 approvato)

- [ ] **G1** Piano e data, comunicati agli editori. Fino al passaggio le pubblicazioni continuano su Read the Docs e l'istanza nuova si allinea con i webhook (D1). Nessun congelamento, a meno che i webhook non bastino.
- [ ] **G2** Qualche giorno prima: TTL del DNS ridotto; certificato TLS per `docs.italia.it` pronto (verifica via DNS, oppure emissione subito dopo il cambio); B7 e un ultimo giro di E1.
- [ ] **G3** Il sito attuale resta raggiungibile su un altro nome, escluso dai motori di ricerca, per il confronto e per il ritorno indietro.
- [ ] **G4** Il giorno del passaggio: cambio del DNS, `SITE_URL` definitivo, tolta l'esclusione dai motori di ricerca, E1 contro il dominio vero, sitemap inviata a Search Console.
- [ ] **G5** Stabilizzazione (2–4 settimane): ogni giorno i 404 (C5) e Search Console; i redirect mancanti vanno nella tabella (E2); traffico confrontato con A4.
- [ ] **G6** Read the Docs: tolti i webhook dai repository dei documenti, così nei repository resta solo la piattaforma nuova. Guida "come pubblicare" aggiornata e comunicata.
- [ ] **G7** Spegnimento dell'istanza attuale dopo il periodo di stabilizzazione, con la fotografia (B) conservata.

### 0.4 Tappe

| Tappa | Task | Risultato |
|---|---|---|
| 1. Istanza di prova online | A1, A2, C1–C3, D1–D3 | URL di prova con i dati veri, aggiornato da GitHub. Fatti A1, C1, C2, C3; per ora con `italia` e `teamdigitale` |
| 2. Copertura dimostrata | B1, B2, D4–D7, E1–E6 | Rapporto: tutti i documenti, tutti gli URL, tutte le ancore |
| 3. Pronti al passaggio | A3–A7, B3–B6, C4–C6, F1–F7, G1–G3 | Rapporto di prontezza approvato |
| 4. Passaggio e stabilizzazione | G4–G7 | Dominio sul nuovo sito, 404 sotto controllo, sito attuale spento |

Percorso critico: **D3 → D1 → E1 → F7 → G4** (A1, B1, C1 e C3 fatti). Con la lista degli URL di B1 si può scrivere E1. In parallelo: B2 (ancore) e la decisione su **D5**, per cui c'è già una proposta di redirect.

---

## 1. Lo stato di partenza

### 1.1 Cosa espone il sito oggi

Il sito è attivo e l'API pubblica di Read the Docs risponde. Da lì ho estratto l'inventario completo, salvato in [inventario/docs-italia-api-snapshot.json](inventario/docs-italia-api-snapshot.json):

| | |
|---|---|
| Documenti pubblicati | 105 (100 in italiano, 5 in inglese) |
| Publisher | 6: Italia (71 documenti), AgID (21), INGV (6), Team per la Trasformazione Digitale (3), ICDP – Ministero della Cultura (1), PagoPA (1) |
| Versioni attive | 205: 130 da tag, 75 da branch; 51 documenti hanno una sola versione, il massimo è 36 |
| Versione predefinita | `bozza` (42), `stabile` (24), `versione-corrente` (14), altre (25) |

Per ogni versione l'API dà il riferimento Git esatto (il branch, oppure il commit del tag) e i link a PDF, EPUB e HTML compresso. È esattamente l'informazione che temevo esistesse solo nel database: **il dump di Read the Docs non è più indispensabile**.

Resta fuori dall'API, e va recuperato con altri mezzi:

| Informazione | Come recuperarla |
|---|---|
| Percorso della sorgente nel repository (`conf.py` in `docs/it`, `/rst`, `/src`) | Ricerca automatica nel repository (vedi 2.2); i casi ambigui sono pochi e si correggono a mano |
| Ordine dei documenti e progetti in evidenza | Lettura della home e delle pagine publisher del sito attuale |
| Vocabolario dei tag ammessi | Unione dei tag in uso, più il file `tags_vocabulary.py` del fork |
| Redirect personalizzati | Non esposti. Se esistono, servono dal database; altrimenti si accetta di perderli |
| Account utente | Non servono: l'accesso passerà da GitHub e dal nuovo sistema di autenticazione |

### 1.2 Cosa c'è su GitHub

Ho interrogato GitHub su tutti i documenti dichiarati negli `italia-conf` di Italia, AgID e Team Digitale ([inventario/github-scan-italia-agid-teamdigitale.tsv](inventario/github-scan-italia-agid-teamdigitale.tsv)):

- 102 repository esistono, 7 sono archiviati. Due voci (`comuni`, `anagrafe`) sono tag finiti per errore nell'elenco `documents` di un progetto.
- Branch predefinito: `master` 71, `main` 16, `versione-corrente` 13, altri 2. Il fork legge i metadati sempre da `master`, quindi per circa 30 repository oggi li legge dal branch sbagliato o da uno che non esiste.
- 100 su 102 hanno `document_settings.yml`; 40 hanno un `conf.py` proprio; 14 tengono la sorgente fuori dalla radice (`docs/`, `rst/`, `src/`).
- 53 repository hanno tag. 11 hanno un branch `gh-pages`, cioè già una forma di pubblicazione propria.
- Attività: 35 repository non ricevono modifiche dal 2020, 23 sono stati modificati nel 2025 o nel 2026.

Il repository di esempio `design-UX-cittadini-once-only-docs` mostra un'abitudine diffusa: branch chiamati `bozza` e `versione-corrente`, cioè i nomi delle versioni di Read the Docs riportati dentro Git.

### 1.3 Il contenuto

Sui 40 repository clonati in locale: circa 145.000 righe di RST. Le direttive più usate sono `list-table` (675), `code-block` (512), `note` (449), `include` (286), `figure` (284), `forum_italia` (257), `toctree` (219), `only` (176), `literalinclude` (171), `plantuml` (108). I ruoli più usati sono `:ref:` (2.630) e `:rfc:` (1.255). Ci sono 1.528 righe di tabelle a griglia e 346 note a piè di pagina.

`eid-wallet-it-docs` ha già il modello che vogliamo generalizzare: build HTML e PDF in GitHub Actions, anteprima per ogni pull request, versione per ogni release, indice delle versioni. È anche il caso più pesante (1 GB, tema proprio).

---

## 2. Salvataggio e ripopolamento

### 2.1 Fotografia dell'esistente (da fare per prima)

> La fotografia verrà fatta su cloud, fuori da questo lavoro.

Indipendente da tutto il resto, da fare finché il sito è attivo:

1. **Inventario**: fatto. È il file in `inventario/`.
2. **File scaricabili**: download di PDF, EPUB e HTML compresso per tutte le 205 versioni, partendo dai link dell'inventario.
3. **Copia dell'HTML pubblicato** di tutte le versioni, con un crawler limitato al dominio.
4. **Elenco di tutti gli URL pubblici**, dalla sitemap e dal crawl: servirà a verificare che il nuovo sito non rompa link.
5. **Ordine e progetti in evidenza**, letti da home e pagine publisher.
6. Facoltativo: il dump del database, se è facile ottenerlo, conservato a parte come riferimento.

Questa fotografia non è il punto di partenza del nuovo sistema. È la rete di sicurezza: alimenta le versioni archiviate (2.3) e il test di non regressione degli URL.

### 2.2 Ripopolamento dai repository

Il nuovo sistema si popola da GitHub con un importatore, e lo stesso importatore resta in funzione per la sincronizzazione continua:

1. Per ogni publisher configurato nell'istanza legge `italia-conf` dal **branch predefinito**: `publisher_settings.yml` e `projects_settings.yml`. Le regole di validazione sono le stesse del fork (`docsitalia/metadata.py`): campi obbligatori, slug, tag filtrati sul vocabolario.
2. Per ogni documento elencato legge `document_settings.yml` e individua la sorgente: formato (RST o MyST), radice dei documenti, lingue. Ordine di ricerca: campo esplicito in `document_settings.yml`; `conf.py` o `index.rst` alla radice; `docs/<lingua>/`; `docs/`, `rst/`, `src/`.
3. **Prima importazione**: le versioni da pubblicare e la versione predefinita vengono dall'inventario dell'API. Il riferimento Git è già esatto.
4. **Da lì in poi** le versioni si decidono nel repository (sezione 4.4), e l'inventario non serve più.
5. Ogni versione viene costruita con la toolchain nuova (sezione 4). Se la build fallisce, la versione viene pubblicata come archiviata e finisce in un elenco di lavoro.

### 2.3 Versioni archiviate

Molti tag risalgono al 2018–2020 e sono stati scritti per Sphinx 1.8. Pretendere che tutti si ricostruiscano con strumenti attuali è il modo più sicuro per bloccare la migrazione.

Una versione archiviata è l'HTML e i file scaricabili presi dalla fotografia, serviti agli stessi URL, con una cornice del nuovo sito (intestazione, selettore di versione, avviso "versione archiviata"). Non ha AST, quindi non entra nella ricerca a livello di sezione e non è modificabile, ma resta consultabile e scaricabile.

Regola pratica: la versione predefinita di ogni documento deve essere ricostruita con la toolchain nuova; le versioni storiche possono restare archiviate.

---

## 3. Formato dei documenti

### 3.1 Due formati, un AST

| | Formato RST (attuale) | Formato MyST (nuovo) |
|---|---|---|
| File | `.rst`, `conf.py` facoltativo | `.md` |
| Alberatura | `toctree` dentro i file | `toc.json` |
| Lettura | Sphinx, in Python | `myst-parser`, in TypeScript |
| AST | doctree Sphinx convertito in AST MyST | AST MyST nativo |
| Editor visuale | No: sorgente con anteprima | Sì |

Il formato si dichiara in `document_settings.yml`. Se manca, vale RST: i repository esistenti continuano a funzionare senza modifiche.

### 3.2 Perché MyST e non Markdown semplice (decisione presa)

Markdown semplice (CommonMark, anche con le estensioni GFM) non ha avvisi, figure con didascalia, riferimenti incrociati numerati, glossario, inclusione di file. Il corpus li usa migliaia di volte. Aggiungerli significa inventare una sintassi propria, scrivere un parser e mantenerlo.

MyST (Markedly Structured Text) risolve già questo problema:

- È CommonMark più direttive (```` ```{note} ```` o `:::{note}`) e ruoli (`` {ref}`etichetta` ``) con gli stessi nomi di Sphinx. Chi conosce l'RST di Docs Italia trova gli stessi concetti.
- Ha un parser TypeScript (`myst-parser`) che produce un AST basato su mdast, con una specifica pubblica (`myst-spec`).
- Ha un serializzatore (`myst-to-md`) che riscrive l'AST in Markdown: è quello che serve all'editor visuale.
- Sphinx lo legge con `myst_parser`, quindi un repository RST può aggiungere capitoli MyST, e la migrazione può essere graduale.
- `eid-wallet-it-docs` e `dati-semantic-guida-ndc-docs` lo usano già, tramite `myst_parser`.

Prendiamo da MyST il linguaggio, il parser, l'AST e il serializzatore. Non usiamo il suo generatore di siti: il sito è Astro.

### 3.3 Corrispondenza dei costrutti più usati

| RST oggi | MyST | Note |
|---|---|---|
| `toctree` | `toc.json` | L'alberatura esce dai file |
| `:ref:`, `:numref:`, `:doc:`, `:term:` | `{ref}`, `{numref}`, `{doc}`, `{term}` o link `[testo](#etichetta)` | Etichette con `(etichetta)=` prima del titolo |
| `note`, `warning`, `important`, `tip`, `admonition`, `seealso` | Stesse direttive | |
| `list-table` | `{list-table}`, oppure tabella GFM se semplice | MyST non accetta `:widths:` (verificato nel PoC): serve una `list-table` di Docs Italia che lo accetti, o l'opzione a monte |
| Tabelle a griglia | `{list-table}` | Le celle unite vanno ripensate: è il caso più costoso nella conversione |
| `figure`, `image` | Stesse direttive, o `![]()` | |
| `code-block`, `literalinclude`, `include` | Blocco recintato con linguaggio, `{literalinclude}`, `{include}` | |
| `glossary` | `{glossary}` | |
| Note a piè di pagina | `[^1]` | |
| `mermaid` | `{mermaid}` | |
| `plantuml` | Direttiva `{plantuml}` di Docs Italia | Resa in SVG durante la build |
| `forum_italia`, `discourse` | Direttiva `{forum}` di Docs Italia | Da decidere se mantenerla |
| `:rfc:`, ruoli HTTP, `:xml:`, `:mimetype:` | Ruoli di Docs Italia | Definiti una volta nel toolkit; `{rfc}` già scritto nel PoC |
| `highlights`, `epigraph` | `{highlights}` di Docs Italia, `{epigraph}` di MyST | `highlights` non esiste in MyST: scritta nel PoC come prima direttiva Docs Italia |
| `only:: format_html` / `format_latex` | Direttiva `{only}` con valori `web` e `stampa` | |
| `raw:: latex` | Non supportato | 8 occorrenze in tutto il corpus |

### 3.4 `toc.json`

Stessa forma della `toc` di MyST, così gli strumenti esistenti la capiscono:

```json
{
  "$schema": "https://docs.italia.it/schema/toc/1.json",
  "root": "index.md",
  "numbered": true,
  "chapters": [
    { "file": "introduzione.md" },
    {
      "file": "architettura/index.md",
      "children": [
        { "file": "architettura/componenti.md" },
        { "file": "architettura/sicurezza.md", "title": "Sicurezza" }
      ]
    },
    { "title": "Allegati", "children": [{ "file": "allegati/a.md" }] }
  ]
}
```

Regole, per non avere due fonti di verità:

- `toc.json` elenca **file** e il loro ordine. I titoli e le sezioni dentro un file vengono dai titoli del Markdown; `title` serve solo a sovrascrivere.
- Ogni file è una pagina nella vista a capitoli. La vista a pagina singola concatena i file nell'ordine della `toc`.
- La build segnala come errore un file `.md` non elencato e una voce che punta a un file inesistente.
- `numfig: true` mostra il numero nelle didascalie ("Figura 2.1"); senza, figure e tabelle sono numerate solo per `{numref}`. Una voce con `numbered: false` (ad esempio gli allegati) resta senza numero anche in un indice numerato. Entrambi aggiunti nel monorepo (12.7).
- `redirects`: indirizzi di pagine rinominate o tolte, da slug vecchio a slug nuovo senza `.md` (`"capitoli/vecchio": "capitoli/nuovo"`). Il sito risponde al vecchio indirizzo con un 301; il sito statico della build ci mette una pagina di rimando. Lo studio li scrive da solo quando si rinomina una pagina (3.7), senza catene. **Fatto** (11 dicembre 2026).

### 3.5 `document_settings.yml` esteso

Tutti i campi nuovi sono facoltativi. Un file attuale resta valido così com'è.

```yaml
document:
  name: Linee guida esempio
  description: Breve descrizione
  tags: [linee guida, interoperabilità]
  # campi nuovi
  format: myst            # rst (predefinito) | myst
  source: docs            # radice della sorgente, predefinito: ricerca automatica
  languages: [it, en]     # sottocartelle source/<lingua>; predefinito: [it]
  versions:
    draft: main           # branch pubblicato come "bozza"; predefinito: branch predefinito
    releases: tags        # tags | github-releases | none
    default: latest-release  # draft | latest-release | <nome versione>
  downloads: [pdf, epub, html]
  # informazioni che oggi stanno solo nel database (aggiunte nel PoC)
  publisher: Italia
  project: Designers Italia
  repository: https://github.com/italia/<repository>
```

Nel PoC lo schema esteso accetta tutti i 41 `document_settings.yml` dei repository locali, senza modifiche. I JSON Schema di `document_settings.yml` e `toc.json` sono generati dagli stessi schemi usati dal toolkit.

### 3.6 Fattibilità

Fattibile, con tre condizioni:

1. **Il convertitore da doctree Sphinx ad AST MyST è il componente più difficile del progetto.** Il doctree ha tipi di nodo diversi da mdast, e ogni estensione Sphinx ne aggiunge altri. Per i nodi non ancora mappati, il convertitore inserisce un nodo `html` con l'HTML prodotto da Sphinx: così la resa è completa dal primo giorno e i nodi si mappano uno alla volta, nell'ordine dato dalle statistiche del corpus.
2. **Le estensioni di Docs Italia** (`forum`, `plantuml`, ruoli RFC e HTTP, `only`) vanno scritte due volte: come plugin Sphinx per l'RST e come plugin `myst-parser` per il MyST. Sono poche e piccole.
3. **La conversione da RST a MyST è facoltativa e per documento.** Si fa dall'AST e si verifica che il MyST risultante, riletto, dia lo stesso AST. Va proposta ai documenti attivi, non imposta a tutti. **Il PoC ha mostrato che `myst-to-md` da solo non basta**: perde le opzioni delle direttive (`:alt:`, `:align:`, `:class:`) e riscrive le recinzioni; solo 1 file su 8 torna identico. Serve un serializzatore proprio per le direttive.
4. **Il convertitore deve gestire i casi trovati nel PoC** e produrre un rapporto per documento da far rivedere a chi lo cura: file iniettati dalla piattaforma (`banner.rst`, `glossario.rst`), link tra capitoli scritti come URL HTML, classi del tema attuale nel contenuto (`admonition-example display-page`), formattazione al posto della semantica (didascalie in `*…*`).

### 3.7 Frontmatter delle pagine (decisione presa, fatto)

Ogni pagina può cominciare con un blocco YAML (il frontmatter di MyST). Lo studio lo scrive e lo tiene aggiornato; chi lavora a mano lo trova in cima al file.

```yaml
---
title: Presentare la richiesta
description: Come si presenta la richiesta e quali documenti servono.
slug: presentare-la-richiesta
previous_slugs: [richiesta, domanda]
---
```

- `title`: titolo per i motori di ricerca (`<title>`). Lo studio lo tiene uguale al titolo `#`, che resta obbligatorio ed è quello dell'indice.
- `description`: meta description della pagina. Prima tutte le pagine di un documento avevano quella del documento; ora vale quella della pagina, se c'è.
- `slug`: ultima parte dell'indirizzo, generata dal titolo con `slugify`. Deve coincidere con il nome del file, che resta la fonte di verità: il controllo segnala la differenza.
- `previous_slugs`: tutti gli slug usati in passato, dal più recente. Il sito li reindirizza alla pagina insieme ai `redirects` di `toc.json`: anche dopo più rinomine (a → b → c) ogni indirizzo vecchio porta alla pagina, senza catene, e la storia resta nel file anche se `toc.json` venisse riscritto.

Nel codice: `packages/myst/src/frontmatter.ts` (lettura e scrittura che conserva commenti e campi sconosciuti), redirect risolti in `resolveProject`, rinomina in `packages/toolkit/src/pages.ts`, specifica in `spec/capitoli/myst.md` e `spec/capitoli/indice.md`. Il frontmatter non è contenuto: non compare nel sito, nel PDF, nell'EPUB e nei blocchi dell'editor visuale.

---

## 4. Build e anteprima nel repository

### 4.1 Il toolkit

Un solo strumento, distribuito come pacchetto sul registro npm (si esegue con Bun) e come immagine Docker:

```
docs-italia init        crea document_settings.yml, toc.json, compose.yml, workflow CI
docs-italia check       valida metadati, toc, link interni, immagini, etichette
docs-italia dev         anteprima locale con ricaricamento automatico
docs-italia build       produce il pacchetto (4.2)
docs-italia studio      avvia l'editor locale (sezione 5)
docs-italia publish     invia il pacchetto a un'istanza Docs Italia
docs-italia mcp         server MCP locale sul repository (sezione 7.4)
```

L'immagine Docker contiene Bun, Python con Sphinx e le estensioni ammesse, Chromium per il PDF, Java per PlantUML ed `epubcheck`. Chi lavora solo in MyST può usare il pacchetto con Bun, senza Python.

Il sito di anteprima di `docs-italia dev` usa lo stesso renderer del sito pubblico: quello che si vede in locale è quello che verrà pubblicato.

### 4.2 Il pacchetto

È il contratto tra repository e piattaforma, versionato e descritto con JSON Schema:

```
bundle/
  manifest.json        documento, versione, lingua, commit, formato, versione del toolkit, hash dei file
  metadata.json        document_settings.yml validato
  toc.json             alberatura risolta, con numerazione
  pages/<pagina>.json  AST MyST di ogni pagina, riferimenti già risolti
  inventory.json       etichette e ancore → pagina#ancora
  search.jsonl         un record per sezione: titolo, testo, ancora
  chunks.jsonl         frammenti per l'indicizzazione vettoriale (sezione 7.2), senza embedding
  assets/              immagini, SVG dei diagrammi, file scaricabili
  downloads/           documento.pdf, documento.epub, documento-html.zip
```

Ogni nodo dell'AST conserva file e righe di origine. Al sito non servono, all'editor sì.

Il pacchetto contiene un AST e non HTML: la piattaforma decide come renderlo. Questo è ciò che permette di accettare pacchetti costruiti altrove (4.3). Gli unici nodi con HTML grezzo sono quelli di ripiego della 3.6, e la piattaforma li sanifica.

### 4.3 Il flusso di pubblicazione

```
repository                          GitHub Actions                      istanza Docs Italia
──────────                          ──────────────                      ───────────────────
push su branch bozza      ──▶  build + anteprima                ──▶  pubblica "bozza"
pull request              ──▶  build + anteprima della PR       ──▶  URL di anteprima temporaneo, commentato nella PR
release / tag             ──▶  build, pacchetto allegato        ──▶  verifica e pubblica la versione
                                 alla release
```

- L'Action si autentica verso l'istanza con il **token OIDC di GitHub Actions**: l'istanza verifica da quale repository e da quale ref arriva il pacchetto, senza segreti da distribuire.
- Prima di pubblicare, l'istanza controlla che il repository sia elencato nell'`italia-conf` del publisher, valida il pacchetto contro lo schema e sanifica i nodi HTML.
- Per i repository senza Action (la maggior parte, nella prima fase) l'istanza costruisce il pacchetto da sola, con la stessa immagine, su webhook della GitHub App. Il risultato è identico.
- L'anteprima delle pull request vive sull'istanza (un URL per PR, cancellato alla chiusura) e non su GitHub Pages: niente branch `gh-pages` da gestire nei repository.

La GitHub Action è riusabile: un repository la aggiunge con un file di poche righe, che `docs-italia init` crea.

### 4.4 Versioni

| Versione | Da dove viene | URL |
|---|---|---|
| `bozza` (`draft` in inglese) | Branch indicato in `versions.draft`, altrimenti il predefinito | `/…/it/bozza/` |
| Versioni numerate | Tag o GitHub Release, secondo `versions.releases` | `/…/it/1.2.0/` |
| `stabile` (`stable`) | Alias della versione indicata da `versions.default` | `/…/it/stabile/` |
| Archiviate | Fotografia del sito attuale | Stesso URL di oggi |

Per i repository che oggi hanno branch chiamati `versione-corrente`, `versione-attuale` o simili, l'importazione mantiene lo slug attuale come alias, così gli URL non cambiano.

**Da discutere: redirect e versioni.** I redirect delle pagine rinominate (3.7) stanno nel pacchetto di ogni versione e valgono dentro quella versione: se una pagina cambia nome nella 2.0, `/…/2.0/vecchio.html` porta alla pagina nuova, e anche `/…/stabile/vecchio.html` quando `stabile` punta alla 2.0, mentre la 1.0 resta com'era. Restano da decidere: cosa fa il sito quando una pagina esiste in una versione e non in un'altra (cambio di versione dal menu, link dalla versione ritirata), se la dashboard deve mostrare e gestire i redirect, e come si combinano con la tabella dei redirect dell'istanza (task E2).

### 4.5 PDF ed EPUB

- **PDF**: pagina singola + CSS per la stampa + Chromium headless (Paged.js per numerazione, indice, intestazioni). Una sola catena di resa per entrambi i formati, aspetto coerente col sito.
- **EPUB**: generato dall'AST.
- **HTML compresso**: le pagine del sito esportate staticamente.

Le 108 direttive `only` con `format_latex` / `latex` indicano che alcuni editori curano il PDF separatamente. Prima di scartare LaTeX va fatta una prova di confronto sui tre documenti che le usano di più.

**Risultati del PoC** (Chrome headless, senza Paged.js): PDF *tagged* e accessibile, segnalibri, copertina, capitoli su pagine nuove, intestazione delle tabelle ripetuta, indirizzi dei link stampati; circa 1–2 secondi per un documento di 8 pagine. Mancano i numeri di pagina nell'indice e la possibilità di togliere il numero dalla copertina, e nei segnalibri si perde lo spazio dove il titolo va a capo: per questo serve Paged.js. L'EPUB è XML ben formato con struttura corretta, ma non è ancora stato validato con `epubcheck`, che va messo nella CI.

**Nel monorepo** (12.7) il PDF usa **Paged.js** come motore predefinito: indice con i numeri di pagina, piè di pagina con titolo e "pagina N di M", titolo del capitolo in testa, copertina senza numero, in circa un secondo. Paged.js 0.4 non regge i selettori di Tailwind (`:is()`, `:where()`), quindi il CSS del sito è escluso dalla sua analisi (`data-pagedjs-ignore`) e le regole di impaginazione stanno in un foglio a parte. Resta un difetto: nei segnalibri del PDF i titoli dei capitoli perdono il numero. Chrome da solo resta disponibile con `--pdf-engine chrome`. `epubcheck` è nella build quando è installato e nell'immagine del toolkit.

### 4.6 Ciclo di pubblicazione

Pubblicare un documento **non modifica il repository della piattaforma** (`docs-italia-platform`), che contiene solo il codice. I contenuti restano nei repository dei documenti; ciò che l'istanza pubblica finisce nel suo database e nel suo object storage, non in Git. La piattaforma non scrive mai nei repository dei documenti, tranne quando un utente salva dall'editor ospitato (5.6).

Esempio: pubblicazione della versione `2026.2` di un documento.

1. **Repository del documento**: chi lo cura crea il tag o la release `2026.2`.
2. **Costruzione del pacchetto**, in uno dei due modi:
   - la GitHub Action del repository lo costruisce con il toolkit e lo invia all'istanza, autenticandosi con il token OIDC di GitHub Actions;
   - se il repository non ha l'Action, la GitHub App avvisa l'istanza con un webhook e il worker costruisce il pacchetto con la stessa immagine del toolkit.
3. **Verifica**: il server controlla che il repository sia elencato nel `projects_settings.yml` del publisher in `italia-conf`, valida il pacchetto contro lo schema e sanifica gli eventuali nodi HTML.
4. **Archiviazione**: il pacchetto viene salvato nell'object storage sotto un percorso immutabile (ad esempio `…/2026.2/<id-build>/`).
5. **Registrazione in PostgreSQL**: righe della build e della versione; se è la versione predefinita, il puntatore `stabile` passa alla nuova versione. Pubblicare è spostare il puntatore; tornare indietro è rimetterlo dov'era.
6. **Effetti**:
   - cache del sito invalidata;
   - indice di ricerca aggiornato;
   - calcolo degli embedding accodato, solo per i frammenti con un hash nuovo (7.3).
7. **Sito**: la nuova versione è servita al suo URL, ad esempio `/italia/designers-italia/<documento>/it/2026.2/`.

| Evento nel repository del documento | Cosa fa l'istanza |
|---|---|
| Tag o release | Pubblica una nuova versione numerata; sposta `stabile` se è la predefinita |
| Push sul branch della bozza | Aggiorna la versione `bozza` |
| Pull request aperta o aggiornata | Costruisce un'anteprima a un URL temporaneo e lo segnala nella PR; la cancella alla chiusura |
| Push su `italia-conf` del publisher | Rilegge publisher e progetti; importa i documenti nuovi, disattiva quelli tolti |

Una versione ritirata o promossa dalla dashboard (6.6) resta così anche se nel repository arrivano nuovi eventi, finché un amministratore non annulla l'intervento.

Aggiungere un documento richiede una sola modifica in Git, fuori da questo repository: una riga in `projects_settings.yml` di `italia-conf`.

---

## 5. Editor nel repository

### 5.1 Avvio

`docs-italia init` aggiunge al repository un `compose.yml`:

```yaml
services:
  studio:
    image: ghcr.io/<org>/docs-italia-toolkit:1
    command: docs-italia studio
    ports: ["4321:4321"]
    volumes:
      - .:/workspace            # il repository
      - studio-data:/data       # SQLite e cache
volumes:
  studio-data:
```

`docker compose up` e si apre il browser. Senza Docker: `bunx docs-italia studio`.

### 5.2 Componenti

- **Server locale TypeScript**: legge e scrive i file del repository, esegue le operazioni Git, costruisce l'anteprima in modo incrementale.
- **Interfaccia Vite + React**: albero del documento da `toc.json` (o dai `toctree`), editor, anteprima affiancata, pannello dei problemi segnalati da `check`.
- **SQLite** per lo stato che non appartiene a Git: sessioni di modifica e bozze non ancora salvate, cache della build e degli indici, controllo dei link esterni, indice delle immagini, note di revisione locali.

Il contenuto vive **solo** nei file del repository. SQLite è una cache: cancellandolo non si perde nulla di già salvato.

### 5.3 Livelli di modifica

1. **Sorgente con anteprima**, per RST e MyST: editor di codice (CodeMirror) con evidenziazione, completamento di etichette e direttive, anteprima sincronizzata con lo scorrimento. Questo livello arriva per primo e copre il 100% dei documenti.
2. **Struttura**: riordino dei capitoli trascinando, creazione, rinomina e cancellazione di file (con aggiornamento di `toc.json` e dei riferimenti), caricamento di immagini, modulo per `document_settings.yml`.
3. **Editor visuale per MyST**: ProseMirror o Tiptap, con lo schema derivato dall'AST MyST. Le direttive note hanno un'interfaccia dedicata (avvisi, figure, tabelle, riferimenti con ricerca tra le etichette); quelle non note restano blocchi di sorgente modificabili come testo.

Per il livello 3, al salvataggio vengono riscritti **solo i blocchi modificati**, usando le posizioni di origine dell'AST. Il resto del file resta identico byte per byte, e il diff mostra solo le modifiche reali. Questa è la condizione perché l'editor sia accettato da chi lavora anche a mano in Git.

Il PoC ha confermato che non c'è alternativa. Rigenerando un capitolo semplice dall'AST, `myst-to-md` cambia 12 righe su 18, perde il testo alternativo delle immagini e riscrive gli apostrofi, che il parser converte in tipografici. Serve un serializzatore delle direttive che conservi le opzioni, misurato con `scripts/roundtrip.ts` del PoC.

**Fatto nel monorepo** (`packages/myst/src/serialize.ts`, 12.7): su 495 blocchi tra il documento di esempio, quello del PoC e i Markdown di `eid-wallet-it-docs`, l'AST resta identico nel 100% dei casi e il testo nel 96,8%. Per arrivarci:

- la tipografia automatica del parser è disattivata (il testo resta come è scritto);
- direttive e ruoli conservano la forma originale (`origin`);
- le posizioni delle note a piè di pagina, che `myst-parser` sbaglia, si ricavano dal sorgente;
- un blocco con posizioni sovrapposte non si può riscrivere.

**Editor visuale, prima versione** (`apps/editor/src/visual/`, `applyEdits` in `packages/myst/src/serialize.ts`): nello studio, accanto a "Sorgente", la vista "Visuale" mostra la pagina come blocchi resi come nel sito. Un clic apre il blocco nell'editor adatto: testo (paragrafi, titoli, elenchi, citazioni) con Tiptap, avvisi (tipo, titolo, testo), figure (immagine con i percorsi relativi alla pagina, testo alternativo, didascalia, etichetta), tabelle Markdown e `list-table` (griglia, righe e colonne), codice, etichette; tutto il resto si modifica come sorgente del solo blocco. Riferimenti con ricerca tra le etichette (`{ref}`, `{numref}` per figure e tabelle), link a pagine del documento. Ruoli, riferimenti e note dentro il testo sono pastiglie che tornano identiche. Inserimento, spostamento (con il testo originale), eliminazione, annullamento; le modifiche passano dalle bozze e dall'anteprima come quelle nel sorgente. Fedeltà: i blocchi non aperti restano byte per byte; un blocco di testo aperto e chiuso senza modifiche torna identico nel 99,5% dei 36.004 blocchi di testo dei 98 documenti locali convertiti. Le differenze rimaste, esaminate per categoria, sono forme equivalenti (una "\\" protetta, il rientro delle righe di continuazione, asterischi letterali protetti, due link adiacenti allo stesso indirizzo fusi in uno): nessuna perdita di contenuto nei casi esaminati. Misurando sono emerse e sono state corrette: nel serializzatore, le serie di trattini bassi (i campi da compilare dei moduli diventavano corsivo), i grassetti adiacenti, gli URL con lettere accentate e il `spread` degli elenchi nei blocchi; nel convertitore, le etichette oltre i 100 caratteri (MyST le leggeva come testo) e le righe vuote `|` usate per spaziare (diventavano una "\\" visibile). Provato con Playwright sul documento di esempio e su `lg-io-docs` convertito (16 pagine, 419 blocchi).

Per l'RST non è previsto un editor visuale: il costo di una serializzazione RST affidabile non è giustificato quando esiste la strada della conversione a MyST.

**Direzione decisa l'11 dicembre 2026.** La prima versione è a metà strada: si apre sul sorgente, lavora a blocchi da cliccare uno per uno, e per figure e tabelle chiede ancora conoscenze che il pubblico dell'editor non ha. Con Sphinx e l'RST il problema non era il formato ma il fatto che l'interfaccia di scrittura fosse il formato. Quindi:

- **MyST resta il formato di salvataggio e sparisce dalla vista.** Conserva revisione con diff e pull request, conversione dei documenti RST, un solo AST per sito, PDF, EPUB e RAG, e chi è tecnico continua a lavorare a mano. Salvare il JSON di ProseMirror o HTML romperebbe tutto questo.
- **L'editor visuale è l'interfaccia principale**: si apre in visuale, il sorgente è un'opzione "avanzata".
- **Un capitolo alla volta**, con l'indice a lato (come le schede di un documento). Una vista con tutto il documento modificabile in una sola pagina per ora non serve.
- **Un unico documento Tiptap per capitolo**, non più blocchi da aprire: ogni nodo ricorda il testo MyST da cui viene, al salvataggio si riscrivono solo i blocchi modificati (`applyEdits`), e ciò che l'editor non sa gestire (direttive rare, tabelle con celle unite) diventa un'isola non modificabile con anteprima e "modifica avanzata".
- **Strumenti di inserimento** dalla barra e dal menu `/`: tabella (griglia, intestazione, didascalia; Markdown o `list-table` scelto dall'editor), figura (trascinata dal computer, copiata in `images/`, testo alternativo obbligatorio, didascalia), avvisi, note a piè di pagina, rimandi e termini del glossario scelti da un elenco.
- **Rimandi solo con etichette** (`{ref}`, `{numref}`), mai con percorsi di file: spostare e rinominare non rompe nulla.
- **Struttura gestita dall'editor**: nuovo capitolo, spostamento nell'indice, "dividi il capitolo da qui", "sposta la sezione in un altro capitolo", rinomina (scheda "Pagina", fatta).
- **Incolla da Word e Google Docs** convertito pulito, poi importazione di `.docx`.
- **Problemi segnalati dove si scrive** (immagine senza testo alternativo sottolineata), non solo nella scheda "Problemi".
- **Parole da redazione**: "salva una versione", "proponi le modifiche", "pubblica" al posto di commit, branch e pull request.
- **Tiptap resta** (ProseMirror si adatta all'AST di MyST; tabelle, trascinamento, menu `/` e collaborazione con Yjs per l'editor ospitato). Lexical non darebbe un vantaggio chiaro.
- **Prove con 3–5 redattori veri** (AgID, Dipartimento, INGV) su compiti precisi, prima di considerare l'editor pronto.

Ordine proposto: (1) visuale come modo predefinito e parole da redazione; (2) editor continuo con isole; (3) strumenti di inserimento; (4) incolla da Word e Google Docs, poi `.docx`; (5) prove con i redattori. Va contro la sezione 0, che mette l'editor in attesa: si decide quanto anticipare.

**Scheda "Pagina" (fatto, 11 dicembre 2026).** Nella colonna di destra dello studio, sulla pagina aperta: titolo (riga `#` e frontmatter insieme), descrizione per i motori di ricerca, indirizzo della pagina con "Genera dal titolo". Cambiare l'indirizzo rinomina il file nella stessa cartella, aggiorna `toc.json`, riscrive i link al vecchio file nelle altre pagine e nelle bozze, aggiunge lo slug vecchio a `previous_slugs` e il redirect in `toc.json` (3.7). La pagina iniziale non si rinomina; con modifiche non salvate la scheda è bloccata. "Nuovo capitolo" e il modello di documento scrivono già il frontmatter.

### 5.4 Git

Le operazioni Git sono attive solo se la cartella del documento è la radice del proprio repository. Nel PoC il documento si trovava dentro un repository più grande (la home dell'utente): senza questo controllo lo studio avrebbe fatto branch e commit su quel repository.

Dallo studio si fa tutto il necessario senza conoscere Git: creare un branch di lavoro, salvare (commit), inviare (push), aprire una pull request, vedere l'anteprima della PR. Non si fa mai commit direttamente sul branch pubblicato.

### 5.5 Integrazione con l'istanza Docs Italia

Lo studio può collegarsi a un'istanza (accesso con *device flow*: si conferma un codice nel browser). Da collegato:

- vede lo stato di pubblicazione del documento e delle sue versioni;
- usa il vocabolario dei tag dell'istanza;
- inserisce riferimenti ad altri documenti pubblicati, con ricerca tra le loro etichette;
- chiede la pubblicazione di una versione (crea tag e release);
- parte da modelli di documento forniti dall'istanza.

### 5.6 Editor ospitato

In una fase successiva la stessa applicazione React gira anche dentro l'istanza, per chi non può o non vuole usare Docker. Cambia solo il backend: al posto di file system, Git locale e SQLite, usa la GitHub App, il server dell'istanza e PostgreSQL. Il codice dell'interfaccia è lo stesso, quindi va progettato da subito con un'interfaccia di backend separata.

### 5.7 Studio desktop

Un'app desktop (`apps/desktop`, [Electrobun](https://electrobun.dev) con runtime Bun) con lo stesso editor dello studio, ma su **più documenti**: ognuno è la cartella del proprio repository Git. Serve a chi non ha dimestichezza con Docker, e non aggiunge niente nelle cartelle dei documenti: niente `compose.yml`, niente `.docs-italia/`.

- **Documenti**: si aggiunge una cartella già clonata (selettore del sistema) oppure si clona da un indirizzo `https://`. Elenco, impostazioni e bozze (un SQLite per documento) stanno nella cartella dei dati dell'app. Togliendo un documento la cartella resta; riaggiungendola tornano le bozze.
- **Git di sistema**, con un controllo all'avvio e le istruzioni per installarlo se manca. Nome ed email dei commit si impostano una volta nell'app (`git -c user.name=… -c user.email=…`), così fa commit anche chi non ha mai configurato Git.
- **Un solo codice**: il server è `startWorkspace` del toolkit, che serve ogni documento con `createStudio` sotto `/d/<id>`; gira anche nel browser con `docs-italia workspace`. Il guscio aggiunge solo selettore delle cartelle, link nel browser di sistema, menu e cartella dei dati.
- **Sicurezza**: solo `127.0.0.1`, intestazione `X-Docs-Italia` sulle richieste che modificano, controllo dell'intestazione `Host` contro il DNS rebinding, clone solo da `https://` senza credenziali nell'URL, finestra in `sandbox`.

**Prima versione fatta** (11 dicembre 2026, prima del passaggio della sezione 0 perché richiesta a parte): elenco, aggiunta, clone di repository pubblici, editor completo, branch e commit. Provata come build di sviluppo su macOS arm64 (102 MB) e con 10 test (`packages/toolkit/test/workspace.test.ts`).

**Nuovo documento dal modello** (fatto): titolo, descrizione e nome della cartella; l'app crea la cartella, ci scrive il modello, fa `git init` e un primo commit, e apre il documento. Il modello (`packages/toolkit/src/template.ts`) sta nel codice, perché il bundle dell'app non contiene `examples/`: pagina iniziale, tre capitoli e un sottocapitolo, con elenchi, citazioni, avvisi, testo suggerito, glossario, note, codice, tabelle, una figura e riferimenti incrociati, ognuno spiegato nel testo. Supera `check` senza problemi e si genera in sito, PDF ed EPUB. Lo stesso modello da terminale: `docs-italia init --modello --titolo "…"`.

Restano:

1. Accesso a GitHub con *device flow* (come in 5.5) per i repository privati, il push del branch e l'apertura della pull request.
2. Generazione del sito, del PDF e dell'EPUB dentro l'app pacchettizzata: oggi richiede Tailwind e Paged.js dai `node_modules`, che il bundle non contiene. Nell'app la scheda "Genera" lo spiega e rimanda a `docs-italia build` o alla CI.
3. Prova su Windows e Linux; icona, firma e notarizzazione macOS, installer; aggiornamenti automatici (`Updater` di Electrobun).
4. Valutare un Git integrato (isomorphic-git o MinGit nell'installer) se il controllo all'avvio non basta agli utenti meno tecnici.
5. Documenti RST: oggi l'app li elenca ma non li apre (lo studio modifica solo MyST). Si potrebbe offrire la conversione (`docs-italia convert`) dall'elenco.

---

## 6. La piattaforma

### 6.1 Componenti

```
                 GitHub (organizzazioni, italia-conf, repository)
                     │ webhook GitHub App          ▲ token OIDC delle Actions
                     ▼                              │
┌─────────────────────────────────────────────────────────────────┐
│ Server TypeScript                                               │
│ API · autenticazione · autorizzazione · importazione            │
│ ricezione pacchetti · coda delle build · indicizzazione         │
└───────┬───────────────────┬──────────────────────┬──────────────┘
        │                   │ job                  │
        ▼                   ▼                      ▼
┌──────────────┐   ┌──────────────────┐   ┌────────────────────────┐
│ PostgreSQL   │   │ Worker di build  │   │ Object storage (S3)    │
│ pubblicazioni│   │ immagine toolkit │──▶│ pacchetti, file da     │
│ utenti, coda │   │ in container     │   │ scaricare, archiviate  │
│ ricerca      │   └──────────────────┘   └───────────┬────────────┘
└──────┬───────┘                                      │
       └──────────────┬───────────────────────────────┘
                      ▼
       ┌──────────────────────┐ ┌──────────────────────┐ ┌──────────────────────┐
       │ Sito Astro (SSR)     │ │ Server MCP           │ │ Editor ospitato      │
       │ Italia Tailwind UI   │ │ assistenti e agenti  │ │ Vite + React         │
       └──────────────────────┘ └──────────┬───────────┘ └──────────────────────┘
                                           │ embedding delle domande
                                ┌──────────▼───────────┐
                                │ Servizio embedding   │
                                │ (modello locale o    │
                                │  fornitore esterno)  │
                                └──────────────────────┘
```

| Componente | Scelta | Note |
|---|---|---|
| Server | Bun, TypeScript, Hono | Leggero, tipizzato, adatto ad API e webhook; Bun è runtime, gestore di pacchetti e test runner di tutto il monorepo |
| Database | PostgreSQL con pgvector | Anche coda dei job (tabella con `FOR UPDATE SKIP LOCKED`, al posto di pg-boss: più semplice e senza dipendenze), ricerca testuale e vettoriale: niente Redis, Elasticsearch o database vettoriale separato |
| Embedding | Servizio dedicato, modello configurabile | Vedi 7.3 |
| Server MCP | TypeScript, SDK MCP ufficiale, trasporto Streamable HTTP | Vedi 7.4 |
| File | Object storage S3-compatibile; SeaweedFS (Apache-2.0) per le installazioni autonome: MinIO dal 2025 non distribuisce più immagini della versione comunitaria | Pacchetti immutabili: ogni build ha il suo prefisso, pubblicare è spostare un puntatore |
| Build | Container effimeri con l'immagine del toolkit (Docker in compose, Job in Kubernetes) | Senza rete dopo il clone, con limiti di CPU, memoria e tempo |
| Sito | Astro con adapter Node, rendering lato server | Una build statica di 205 versioni a ogni pubblicazione non è sostenibile; con SSR si mette in cache ogni pagina per pacchetto, e la cache si invalida alla pubblicazione |
| Editor | Vite + React | Stesso codice dello studio locale |
| Dashboard | Vite + React + Italia Tailwind UI (tema `italia-original`), servita dal server in `/dashboard/` (stessa origine dell'API); un indirizzo separato si può dare con il proxy davanti | Amministrazione dell'istanza; accesso con magic link per le sole email autorizzate (6.6) |
| Interfaccia | [Italia Tailwind UI](https://github.com/italia/italia-tailwind-ui): `@italia-tailwind/css` e `@italia-tailwind/recipes`, su Tailwind CSS 4 e daisyUI 5, licenza BSD-3-Clause | Solo CSS: niente Bootstrap né web component. Le stesse classi `ita-*` valgono per sito, anteprima, studio, editor e PDF. Per ora si usa **solo il tema predefinito `italia-original`** (decisione in 11); i temi si cambiano con `data-theme`, utile per il riuso (sezione 8) |

### 6.2 Responsabilità del server

- **Importazione e sincronizzazione** da `italia-conf` e dai repository (sezione 2.2).
- **Build** per i repository senza Action, **ricezione** dei pacchetti per quelli con Action.
- **Pubblicazione**: spostamento dei puntatori di versione, invalidazione della cache del sito, aggiornamento della ricerca, accodamento dell'indicizzazione vettoriale.
- **Autenticazione**: OIDC generico. GitHub come primo fornitore; per il riuso, qualsiasi fornitore OIDC (ad esempio Keycloak, o un proxy SPID/CIE).
- **Autorizzazione**, con quattro ruoli: amministratore dell'istanza, amministratore di un publisher, redattore di un documento, revisore. I ruoli si possono derivare dai permessi su GitHub (organizzazione, team, repository) o assegnare a mano.
- **API** per il sito, lo studio e l'editor ospitato.
- **API di amministrazione** per la dashboard, separate dalle altre: accesso con magic link, ogni azione registrata (6.6).

### 6.3 Modello dati, in breve

`publisher` → `project` → `document` → `version` → `build`; più `document_language` (traduzioni), `tag`, `redirect`, `search_section`, `chunk` e `embedding` (sezione 7), `user`, `role_assignment`, `api_client` (accessi al server MCP), `preview` (anteprime delle PR), `instance_settings`; per la dashboard `magic_link` (token monouso, salvati come hash), `admin_session`, `version_override` (ritiri e promozioni che prevalgono sul repository) e `audit_log` (registro delle azioni di amministrazione).

Stessa gerarchia di oggi. Lo schema si scrive da zero: non c'è migrazione di tabelle da Read the Docs, perché il ripopolamento parte da GitHub e dall'inventario.

### 6.4 Sito Astro

- Pagine: home, amministrazioni, publisher, progetto, documento (indice laterale, selettore di versione e lingua, precedente/successivo, vista a pagina singola o a capitoli, "modifica su GitHub", download), ricerca, pagine istituzionali.
- **URL identici a oggi**: `/{publisher}/{progetto}/{documento}/{lingua}/{versione}/{pagina}.html`, alias `bozza`/`stabile`/`draft`/`stable`, download su `/projects/{documento}/downloads/{pdf|epub|htmlzip}/{versione}/`. Test automatico su tutti gli URL della fotografia.
- Le ancore generate dal Sphinx attuale e da Sphinx 1.8 possono differire: dove succede, il convertitore emette anche l'identificativo vecchio.
- Ricerca: full-text di PostgreSQL in configurazione `italian` per le sezioni, `pg_trgm` per il completamento rapido su documenti, progetti e amministrazioni, filtri per tag e publisher.
- Accessibilità WCAG 2.1 AA, sitemap, URL canonici.

**Interfaccia con Italia Tailwind UI**:

- Il foglio di stile del sito importa `tailwindcss` e una versione di Italia Tailwind UI con il solo tema `italia-original`. Il punto di ingresso principale di `@italia-tailwind/css` carica tutti i 39 temi daisyUI: dalla 0.3 la libreria ha il punto di ingresso `@italia-tailwind/css/original.css` con il solo `italia-original`, che `italia.css` importa (fino alla 0.2 il file era generato estraendo il tema da `themes.css`). Il tema si indica con `data-theme` sull'elemento `html`.
- Header, footer, navigazione, briciole di pane, selettori di versione e lingua, card dei documenti e pagine di ricerca si scrivono come HTML con classi `ita-*`. Le *recipes* si usano solo per i componenti semplici (briciole di pane, indice di pagina, chip, icone): nel PoC `header()` e `footer()` inseriscono contenuto dimostrativo quando un argomento manca e non producono XHTML valido, e `callout()` genera id diversi a ogni build.
- Il preflight di Tailwind azzera margini ed elenchi e la libreria definisce solo i titoli: la tipografia dei documenti è un foglio di stile di Docs Italia (`prose.css` nel PoC), da proporre alla libreria.
- Anche con un solo tema il CSS pesa 341 KB (36 KB con gzip), perché i componenti `ita-*` finiscono tutti nel foglio. Da chiedere alla libreria: esportare `components.css` e i singoli componenti.
- Il renderer AST → HTML usa le stesse classi per i nodi del documento: gli avvisi MyST (`note`, `warning`, `tip`…) diventano avvisi `ita-*`, e così tabelle, figure e blocchi di codice. Così il contenuto dei documenti e l'interfaccia del sito hanno lo stesso aspetto.
- **Le recipes non fanno escape dei loro argomenti.** Il renderer deve fare escape di tutto il testo che arriva dai documenti prima di passarlo a una recipe. Va coperto da test, perché è la difesa principale contro l'HTML iniettato nei contenuti.
- Le icone si prendono dallo sprite SVG di `@italia-tailwind/recipes`.
- I componenti specifici di Docs Italia che la libreria non ha (indice laterale del documento, selettore di versione, banner "versione archiviata") si scrivono nello stesso stile, con le classi della libreria e i token del tema. Dove sono di uso generale, si propongono alla libreria a monte.

### 6.5 Organizzazione del codice

Un monorepo TypeScript con i workspace di Bun (installazione isolata: ogni pacchetto vede solo le dipendenze che dichiara). È questo repository, **`docs-italia-platform`**: l'ossatura c'è, con un README per ogni pacchetto.

Il nome distingue il software riusabile dall'istanza nazionale Docs Italia (`docs.italia.it`) e dagli strumenti `docs-italia-*` della piattaforma attuale. I pacchetti restano nello scope `@docs-italia/*` e la CLI si chiama `docs-italia`.

```
packages/
  schema/        JSON Schema e tipi: YAML, toc.json, pacchetto, AST con estensioni
  myst/          lettura MyST e plugin Docs Italia
  sphinx/        estensione Sphinx: builder del pacchetto, conversione doctree → AST (Python)
  render/        AST → HTML con le classi di Italia Tailwind UI, condiviso da sito, anteprima, PDF ed editor
  export/        PDF, EPUB, HTML compresso
  toolkit/       CLI docs-italia, server dello studio
  forge/         accesso a GitHub; in seguito GitLab
  retrieval/     frammentazione, embedding, ricerca ibrida: condiviso da server, sito e MCP
apps/
  server/        API, importazione, build, autenticazione, job di indicizzazione
  mcp/           server MCP
  site/          Astro
  editor/        Vite + React (studio locale ed editor ospitato)
  dashboard/     Vite + React + Italia Tailwind UI: amministrazione dell'istanza
deploy/
  compose/       istanza completa con Docker Compose
  helm/          istanza su Kubernetes
  toolkit/       Dockerfile dell'immagine del toolkit
spec/            specifica del formato e del pacchetto, scritta in MyST
```

**Accesso a GitHub: Octokit.** Il pacchetto `forge` definisce un'interfaccia comune (leggere file, elencare branch e tag, verificare webhook, creare commit, aprire pull request). Per GitHub la implementa Octokit; per GitLab, previsto per il riuso (8), una libreria equivalente con la stessa interfaccia. Il resto del codice non sa con quale fornitore sta parlando.

| Dove | Con Octokit |
|---|---|
| Server dell'istanza | Autenticazione come GitHub App (`@octokit/app`), ricezione e verifica dei webhook (`@octokit/webhooks`), lettura di `italia-conf`, branch, tag e release, stato delle build sui commit, commento con il link all'anteprima nelle pull request |
| Editor ospitato | Salvataggio senza un clone locale: commit di più file in una volta con la mutation GraphQL `createCommitOnBranch` (commit firmati dalla GitHub App), creazione del branch, apertura della pull request |
| Toolkit (`publish`) | Creazione del tag o della release dalla CLI |

Octokit chiama l'API di GitHub, non esegue Git. Quindi non si usa:

- nello **studio locale**, che lavora su un clone: stato, diff, branch e commit restano affidati al comando `git`;
- per scaricare la sorgente nel **worker di build**: un clone superficiale (`git clone --depth 1 --branch <ref>`) è più efficiente che leggere i file uno alla volta, e l'archivio di un ref scaricabile via API non contiene i submodule (`publiccode.yml-docs` ne usa uno).

**Due modalità di accesso a GitHub**, scelte con le variabili d'ambiente dell'istanza:

| | GitHub App (consigliata) | Token |
|---|---|---|
| Configurazione | `GITHUB_APP_ID`, la chiave privata (`GITHUB_APP_PRIVATE_KEY`, o `GITHUB_APP_PRIVATE_KEY_FILE` con il percorso di un file di segreti), `GITHUB_WEBHOOK_SECRET`; l'App si installa su ogni organizzazione | `GITHUB_TOKEN` (token *fine-grained* con accesso in lettura ai repository delle organizzazioni), `GITHUB_WEBHOOK_SECRET` |
| Permessi | Dichiarati dall'App e accettati da ogni organizzazione all'installazione | Quelli della persona che ha creato il token |
| Webhook | Uno solo, configurato nell'App, per tutte le organizzazioni | Da configurare a mano su ogni organizzazione o repository |
| Limiti dell'API | Per installazione, crescono con il numero di repository | 5.000 richieste l'ora per il titolare del token |
| Commit dall'editor ospitato | Firmati dall'App, a nome dell'utente | A nome del titolare del token: adatto solo alla lettura |
| Scadenza | Token di installazione rinnovati da soli ogni ora | Scadenza fissata alla creazione: va rinnovato a mano |
| Quando usarla | Istanza nazionale, più organizzazioni | Prove, installazioni piccole, prime fasi del riuso |

Con il token l'editor ospitato è disattivato: si può solo leggere e pubblicare.

Per restare nei limiti di frequenza dell'API: webhook invece di interrogazioni periodiche, richieste condizionali (ETag) e, dove possibile, GitHub App invece del token.

---

### 6.6 Dashboard di amministrazione

Un'applicazione per chi gestisce l'istanza, in **Vite + React + Italia Tailwind UI** (solo tema `italia-original`, come il resto della piattaforma). Dà una visione completa di organizzazioni, progetti e documenti. Il suo compito principale è **risolvere i problemi** e **ritirare o promuovere le versioni pubblicate** senza dover intervenire nei repository.

> **Stato** (prima versione, `apps/dashboard` e `apps/server/src/admin.ts`): panoramica, organizzazioni, documenti, build con problemi e log, coda, webhook, registro, stato dei collegamenti (database, archivio, coda e worker, conversione RST, GitHub con App/token/anonimo e limiti, `italia-conf`, webhook) e gli interventi ritira/ripristina e promuovi/torna alla regola del repository, con motivazione obbligatoria. La regola della versione predefinita è una funzione SQL (`default_version_id`) che tiene conto delle promozioni. **Accesso con magic link** fatto (`apps/server/src/auth.ts`, migrazione `004_accesso.sql`): come descritto sotto; in più la pagina del link chiede di premere "Accedi", così i filtri della posta che aprono i link non consumano il token, e senza `SMTP_URL`, solo su indirizzo locale, i link finiscono nel log del server (demo: `ACCESSO=email ./avvia.sh`). Restano `ADMIN_TOKEN` per gli script e `DASHBOARD_OPEN=1` in locale. **Aggiunta delle organizzazioni** fatta: verifica (accesso con App o token, `italia-conf`, documenti trovati) e prima sincronizzazione, nel registro; guida al collegamento in `docs/collegare-organizzazioni.md`. Mancano: controlli periodici (oggi su richiesta, con un minuto di cache), archiviazione delle versioni, ricostruzione dell'indice di ricerca, consegne dei webhook lette da GitHub, email di prova dallo stato dei collegamenti (oggi si verificano connessione e autenticazione SMTP), disattivazione di un'organizzazione (oggi un push su `italia-conf` la riattiverebbe).

**Accesso**

- Possono entrare solo le email elencate in una variabile d'ambiente. Il confronto ignora maiuscole e spazi; un'email tolta dall'elenco perde l'accesso alla richiesta successiva, anche con una sessione aperta.
- Si accede con un **magic link**:
  1. si inserisce l'email;
  2. se è autorizzata, arriva un link che vale **una volta sola** e per **15 minuti**;
  3. il link apre una sessione in un cookie `HttpOnly`, `Secure`, `SameSite=Strict`, che scade dopo 8 ore.
- La risposta alla richiesta del link è la stessa per email autorizzate e non: non si può scoprire chi ha accesso.
- I token sono salvati solo come hash. Le richieste di link hanno un limite di frequenza per email e per indirizzo IP.
- La dashboard è separata dal sistema di ruoli basato su GitHub (6.2): serve agli amministratori dell'istanza, non ai redattori.

```sh
DASHBOARD_ADMIN_EMAILS=nome.cognome@agid.gov.it,altra.persona@example.gov.it
DASHBOARD_URL=https://admin.docs.italia.it
SMTP_URL=smtps://utente:password@smtp.example.gov.it:465
SMTP_FROM="Docs Italia <noreply@docs.italia.it>"
MAGIC_LINK_TTL_MINUTES=15
ADMIN_SESSION_TTL_HOURS=8

# accesso a GitHub: GitHub App (consigliata) oppure token (6.5)
GITHUB_APP_ID=123456
GITHUB_APP_PRIVATE_KEY_FILE=/run/secrets/github-app.pem
GITHUB_WEBHOOK_SECRET=…
# GITHUB_TOKEN=github_pat_…   in alternativa all'App
```

**Visione d'insieme**

- Organizzazioni, progetti e documenti, con lo stato di sincronizzazione di ogni `italia-conf`.
- Per ogni documento: versioni pubblicate, versione predefinita, ultima build, problemi dei controlli, anteprime aperte.
- Elenchi filtrabili di ciò che richiede attenzione: build fallite, documenti con errori, versioni archiviate, documenti elencati in `italia-conf` ma non importati, repository archiviati su GitHub.

**Risolvere i problemi**

- Log delle build e dei webhook ricevuti, con la possibilità di rilanciare una build o una sincronizzazione.
- Problemi dei controlli (`docs-italia check`) con file, riga e link al file su GitHub.
- Ricostruzione dell'indice di ricerca e degli embedding di un documento.

**Documenti senza publisher** (futuro; deciso il 14 dicembre 2026, D5)

Un repository di documentazione che nessun `italia-conf` elenca non si pubblica: oggi sono prove o lavori abbandonati (`cie-id-overview`, `docs-content2`). In futuro però ne compariranno di nuovi: un'amministrazione crea il repository prima di chiedere di aggiungerlo, oppure un progetto nuovo non è ancora stato censito. La dashboard dovrà:

- elencarli, trovandoli nelle organizzazioni collegate: repository con `document_settings.yml`, `conf.py` o `toc.json`, non elencati in `projects_settings.yml`;
- permettere di **assegnarli** a un progetto esistente del publisher dell'organizzazione, o a un progetto nuovo, e così pubblicarli;
- scrivere l'assegnazione in `italia-conf` con l'API di GitHub, perché la configurazione resti nel repository e la sincronizzazione la ritrovi. Due modi: una pull request su `italia-conf`, consigliata, che lascia la revisione all'organizzazione, oppure un commit diretto. La GitHub App oggi chiede solo la lettura dei contenuti: per scrivere serve `contents: write`, più `pull_requests: write` per la pull request, limitato al repository `italia-conf` (6.5). Con il token serve lo stesso permesso;
- dopo il merge, la sincronizzazione (webhook su `italia-conf`) importa il documento e accoda la bozza; ogni azione finisce nel registro di audit.

**Stato dei collegamenti**

Una pagina mostra se l'istanza riesce a parlare con tutto ciò da cui dipende. I controlli girano a intervalli regolari e su richiesta, con il pulsante "Verifica ora"; un controllo che fallisce compare in cima alla home della dashboard.

| Collegamento | Cosa si verifica |
|---|---|
| GitHub: modalità di accesso | Quale modalità è attiva (GitHub App o token, 6.5) e se la configurazione è completa |
| GitHub App | La chiave privata produce un JWT valido; elenco delle installazioni, una per organizzazione; organizzazioni configurate in Docs Italia senza l'App installata; permessi concessi rispetto a quelli richiesti; permessi nuovi in attesa di approvazione |
| Token GitHub | Il token è valido; a chi appartiene; permessi e repository raggiungibili; data di scadenza, con avviso 30 e 7 giorni prima |
| Limiti dell'API GitHub | Richieste rimaste e ora del prossimo azzeramento |
| Webhook | Ultima consegna ricevuta per ogni organizzazione; consegne fallite (per la GitHub App si leggono dall'API delle consegne e si possono rinviare); firma con `GITHUB_WEBHOOK_SECRET` corretta |
| `italia-conf` | Ogni repository di configurazione è leggibile e i suoi file sono validi |
| PostgreSQL | Connessione, versione, estensione `pgvector`, coda dei job (lavori in attesa e falliti) |
| Object storage | Lettura e scrittura di un file di prova |
| Worker di build | Ultimo contatto, versione dell'immagine del toolkit, Chromium disponibile |
| Email (SMTP) | Connessione e autenticazione; invio di un'email di prova a chi è collegato alla dashboard |
| Servizio di embedding | Risponde, e il modello caricato è quello configurato |
| Server MCP | Risponde a una ricerca di prova |

La dashboard non mostra mai i segreti: della chiave dell'App e del token si vedono solo l'impronta (ultimi caratteri) e la scadenza.

**Ritirare e promuovere versioni**

| Azione | Effetto |
|---|---|
| Ritira | La versione scompare dal sito, dalla ricerca e dal server MCP; il suo URL risponde con una pagina "versione ritirata" e il link alla versione predefinita |
| Ripristina | Annulla un ritiro |
| Promuovi a predefinita | Il puntatore `stabile` passa a questa versione, anche contro `versions.default` di `document_settings.yml` |
| Torna alla regola del repository | Annulla una promozione: vale di nuovo `document_settings.yml` |
| Archivia | La versione resta consultabile come versione archiviata (2.3), fuori dalla ricerca |

Ogni intervento:

- è un'operazione sul database (spostamento di puntatori, `version_override`), mai una scrittura nei repository;
- prevale sugli eventi successivi del repository finché non viene annullato (4.6);
- è visibile nella dashboard come forzato, con chi l'ha fatto, quando e perché;
- richiede una motivazione e finisce in `audit_log`.

## 7. Ricerca semantica, RAG e server MCP

### 7.1 Obiettivo e perimetro

Permettere ad assistenti e agenti (di chi lavora nelle PA, di fornitori, di sviluppatori, di cittadini) di trovare e citare i passaggi esatti di linee guida e documenti tecnici, sempre con il link alla versione da cui provengono.

Il server MCP **recupera e restituisce frammenti con le loro fonti; non genera risposte**. La risposta la scrive l'assistente che lo interroga. Docs Italia resta così responsabile solo di ciò che pubblica, non di come un modello lo riassume.

Restano due ricerche distinte, sugli stessi dati:

| | Ricerca del sito | Ricerca semantica (RAG) |
|---|---|---|
| Chi la usa | Persone, sul sito Astro | Assistenti e agenti, via MCP o API |
| Come trova | Parole (full-text italiano, completamento a trigrammi) | Significato (embedding) combinato con le parole |
| Restituisce | Pagine e sezioni da aprire | Frammenti di testo pronti da citare, con URL e versione |

Il sito può comunque usare la ricerca ibrida come miglioramento della propria ricerca (7.6).

### 7.2 Frammentazione dall'AST

I frammenti si ricavano dall'AST, non dall'HTML: la struttura del documento è già nota e non va indovinata.

- **Unità di base: la sezione**, cioè un titolo e il contenuto fino al titolo successivo. Un frammento non attraversa mai un titolo di primo o secondo livello.
- **Dimensione indicativa: 300–800 token.** Le sezioni lunghe si dividono tra un blocco e l'altro, ripetendo l'ultimo blocco nel frammento successivo. Le sezioni molto brevi si uniscono alla sezione che le contiene.
- **Blocchi indivisibili**: tabelle, blocchi di codice, liste, avvisi. Le tabelle diventano tabelle Markdown; le immagini diventano didascalia e testo alternativo; le note a piè di pagina vengono riportate in fondo al frammento.
- **Contesto in testa a ogni frammento**, incluso nel testo da vettorizzare: `AgID › PDND › Linee guida PDND (v1.2) › 3. Architettura › 3.2 Sicurezza`. Senza questo, frasi come "il soggetto deve…" perdono ogni riferimento. Il percorso comprende i titoli delle pagine madri nell'indice, non solo i titoli della pagina: misurato nell'esempio di `examples/rag`, recall@5 da 83% a 89%.
- **Metadati di ogni frammento**: publisher, progetto, documento, versione, lingua, tag, URL canonico con ancora, etichette MyST, ordine nel documento, hash del contenuto.

- **Normalizzazione del testo** prima di ricerca ed embedding: il parser MyST converte gli apostrofi in tipografici (`dell'Interno` → `dell’Interno`), e chi cerca scrive quasi sempre quelli dritti.

La frammentazione la fa il toolkit e finisce nel pacchetto (`chunks.jsonl`). Nel PoC è già fatta: 12 frammenti da 74 a 414 token per il documento di prova, con il percorso dei titoli in testa e le tabelle in formato Markdown. Il conteggio dei token è ancora una stima (4 caratteri per token) e va fatto con il tokenizer del modello scelto. È deterministica e si può controllare in locale con `docs-italia build`. Gli embedding invece li calcola l'istanza, perché il modello è una scelta dell'istanza.

### 7.3 Embedding e indice

- **Archiviazione**: PostgreSQL con pgvector, indice HNSW, distanza coseno. Un solo database da gestire, da salvare e da installare per chi riusa.
- **Un embedding per contenuto, non per versione.** La tabella `embedding` è indicizzata per hash del frammento e modello; `chunk` collega la versione all'hash. Le versioni di uno stesso documento condividono gran parte del testo, quindi a ogni nuova versione si calcolano solo i frammenti cambiati.
- **Cambio di modello senza interruzioni**: i nuovi embedding si calcolano in background accanto ai vecchi, e il passaggio avviene in un colpo solo quando sono completi.
- **Ricerca ibrida**: risultati vettoriali e full-text (configurazione `italian`) fusi con *Reciprocal Rank Fusion*. La parte testuale è indispensabile per sigle, numeri di articolo, nomi di campi e codici (`PDND`, `art. 64-bis`, `client_assertion`), che gli embedding trovano male. Un riordinatore (*cross-encoder*) si aggiunge solo se le misure lo giustificano.
- **Filtri**: per impostazione predefinita solo la versione predefinita di ogni documento, così un assistente non cita una versione superata. Filtri espliciti per publisher, progetto, documento, versione, lingua, tag, "solo versioni stabili".
- **Cosa non si indicizza**: anteprime delle pull request e bozze non pubblicate. Le versioni archiviate (2.3) solo se non esiste una versione ricostruita, e con un segnale di qualità più bassa, perché il testo viene estratto dall'HTML.
- **Volume stimato**: alcune decine di migliaia di frammenti per le versioni predefinite. È una stima da verificare con il banco di prova della fase 1. pgvector regge questi volumi senza difficoltà.

**Modello di embedding.** Requisiti: buona qualità in italiano e in inglese, testi lunghi, licenza aperta, installabile in locale. L'installazione in locale conta per due motivi. Le domande degli utenti possono contenere dati personali, e così non escono dall'infrastruttura. E chi riusa la piattaforma non deve dipendere da un fornitore esterno. Il modello si sceglie con la valutazione della 7.5, confrontando due o tre modelli multilingue aperti con almeno un servizio esterno come riferimento.

Il calcolo avviene in un **servizio di embedding** separato, in container, dietro un'interfaccia HTTP comune. Così l'istanza può usare un modello locale o un fornitore esterno cambiando solo la configurazione. Per l'aggiornamento incrementale basta la CPU; per la prima indicizzazione completa conviene una GPU.

### 7.4 Server MCP

Server remoto in TypeScript con l'SDK ufficiale MCP, trasporto Streamable HTTP, su un indirizzo dell'istanza (ad esempio `https://docs.italia.it/mcp`). È un livello sottile sopra il pacchetto `retrieval`, lo stesso usato dall'API REST.

**Strumenti**, tutti in sola lettura. I nomi sono in inglese per interoperabilità; le descrizioni sono in italiano e in inglese.

| Strumento | Cosa fa |
|---|---|
| `search_docs` | Ricerca ibrida con filtri. Restituisce frammenti con testo, percorso dei titoli, documento, versione, URL con ancora, punteggio |
| `get_section` | Testo completo di una sezione in Markdown, partendo da un URL o da un identificativo; facoltativamente con le sottosezioni |
| `get_toc` | Indice di un documento in una versione |
| `list_documents` | Catalogo: publisher, progetti, documenti, con filtri per tag e testo |
| `list_versions` | Versioni di un documento, con date, tipo e versione predefinita |
| `compare_versions` | Differenze di una sezione tra due versioni (fase successiva: utile per seguire gli aggiornamenti delle linee guida) |

**Risorse**: ogni pagina pubblicata è una risorsa MCP, con modello di indirizzo `docsitalia://{publisher}/{progetto}/{documento}/{lingua}/{versione}/{pagina}`, che restituisce la pagina in Markdown.

**Regole sui risultati**:

- ogni frammento porta sempre URL canonico, nome del documento e versione, perché l'assistente possa citare la fonte;
- il testo restituito è Markdown ricavato dall'AST, non HTML;
- quando la versione richiesta non è la predefinita, il risultato lo dice esplicitamente.

**Accesso**:

- lettura pubblica senza registrazione, perché i contenuti sono pubblici, con limiti di frequenza per indirizzo;
- chiavi o autorizzazione OAuth secondo la specifica MCP per quote più alte, e per le istanze che pubblicano documenti ad accesso riservato;
- registro delle domande ridotto al minimo, con conservazione limitata e informativa privacy, perché le domande possono contenere dati personali.

**Stato (21 dicembre 2026)**: prima fase fatta, **senza vettori**, in `apps/mcp`, montata dal server su `/mcp` (Ingress del chart compreso). Tutti gli strumenti tranne `compare_versions`, e le risorse `docsitalia://` (l'elenco comprende le pagine delle versioni predefinite). Trasporto Streamable HTTP senza sessioni, con risposte JSON: ogni POST ha il suo server, quindi niente affinità tra repliche. `search_docs` usa il full-text del sito in modalità "almeno una parola" (`match: 'any'` in `packages/retrieval/src/search.ts`), ordinato con `ts_rank` normalizzato sulla lunghezza: con "tutte le parole" le domande scritte per esteso trovavano solo le poche sezioni enormi che le contengono tutte. Su 229 versioni della demo i risultati per domande come "quali obblighi ha la PA sulla dichiarazione di accessibilità del sito" sono pertinenti; le domande in inglese su documenti italiani non funzionano senza vettori, e le istruzioni del server chiedono di cercare in italiano. `get_section` restituisce Markdown MyST dall'AST con link, immagini e rimandi resi assoluti sul sito, e le sole note citate. Accesso: pubblico, con un limite per indirizzo (`MCP_RATE_LIMIT`, 60 richieste al minuto, in memoria per replica); dietro ingress-nginx serve `TRUST_PROXY=1` (`config.trustProxy`), altrimenti il limite vale per tutta l'istanza. Nessun registro delle domande. Controllo "Server MCP" nella dashboard con una ricerca di prova. Restano: vettori e ricerca ibrida dietro lo stesso `search_docs`, chiavi o OAuth per quote più alte (decisione 7), `compare_versions`, `docs-italia mcp` locale.

**MCP locale nel toolkit**: `docs-italia mcp` avvia un server MCP locale (trasporto stdio) sul repository in lavorazione. Un assistente nell'IDE o nello studio può così interrogare il documento che si sta scrivendo e, se collegato, i documenti pubblicati sull'istanza: ad esempio per controllare che una definizione sia coerente con quella di un'altra linea guida.

### 7.5 Valutazione

- **Insieme di prova**: 150–200 domande reali, scritte con gli editori, ciascuna con le sezioni che dovrebbero essere trovate. Coprono definizioni, obblighi, riferimenti normativi, campi tecnici, domande in inglese su documenti italiani.
- **Misure**: quante volte la sezione giusta è tra i primi 5 risultati (*recall@5*) e quanto in alto compare (*MRR*).
- Le misure si rilanciano in CI a ogni modifica di frammentazione, ricerca o modello. Una modifica che peggiora i risultati non passa.
- In produzione si tengono d'occhio le domande senza risultati utili.

### 7.6 Ricadute sul sito

- La ricerca del sito può usare la ricerca ibrida: trova pagine anche quando l'utente non usa le parole esatte del documento. È un'opzione dello stesso pacchetto, da attivare dopo averla misurata.
- Una funzione "chiedi ai documenti", con risposte generate sul sito, **non fa parte di questo piano**. Su contenuti normativi richiede decisioni su responsabilità, accuratezza e costi che vanno prese a parte. L'architettura la permette senza modifiche, se verrà decisa.

### 7.7 Task: ricerca semantica con pgvector

Dall'esempio (`examples/rag`, 12.7) al server: frammenti nel database, embedding calcolati dall'istanza, ricerca ibrida dietro `search_docs`. Si parte da ciò che c'è già: `chunks.jsonl` in ogni pacchetto (7.2), la ricerca per parole in `packages/retrieval/src/search.ts`, il server MCP su `/mcp` (7.4). Fra parentesi le dipendenze.

**Prerequisiti e decisioni**

- [ ] **R1** **pgvector nel database di produzione e di test.** È un Azure Flexible Server: l'estensione va aggiunta al parametro `azure.extensions` (accanto a `PG_TRGM`) da chi amministra il database. Noi non abbiamo accesso: va chiesto subito. Verifica in dashboard, **Stato dei collegamenti** → "Estensione pgvector": deve risultare "disponibile". Blocca il deploy della ricerca semantica, non lo sviluppo.
- [ ] **R2** **Insieme di prova** (7.5): da 36 a 150–200 domande, ciascuna con le sezioni che dovrebbero essere trovate, sui documenti di `italia` e `teamdigitale` (quelli in produzione) più le linee guida AgID dell'esempio. Comprende definizioni, obblighi, articoli (`art. 64-bis`), sigle e campi tecnici, e domande in inglese su documenti italiani. Meglio se scritte con gli editori. Serve a R3 e a R11.
- [ ] **R3** **Modello di embedding** (decisione 6). Si parte da `multilingual-e5-small` (384 dimensioni, CPU; recall@5 89% sulle 36 domande dell'esempio; `e5-base` non migliorava). Con R2 si confronta con uno o due modelli multilingue aperti, ad esempio `bge-m3` o `multilingual-e5-large-instruct`, e con un servizio esterno come riferimento (R2).
- [ ] **R4** **Dove si calcolano gli embedding.** Proposta: un'interfaccia `Embedder` in `retrieval` con due implementazioni. Una in processo (transformers.js, come nell'esempio) per lo sviluppo, i test e le istanze piccole. Una HTTP verso un servizio di embedding (`apps/embed`, 7.3) per la produzione, con il modello già nell'immagine: con la NetworkPolicy non si scarica nulla da Hugging Face all'avvio.

**Database e indicizzazione**

- [ ] **R5** **Migrazione dei frammenti.** Tabella `chunk` (build, versione, documento, ordine, id, hash, pagina, ancora, percorso dei titoli, testo, token, `tsvector` italiano) e tabella `embedding` (hash, modello, vettore), un vettore per contenuto e non per versione (7.3). La migrazione **non deve fallire dove pgvector manca**: il Job di migrate gira prima dell'upgrade con `--atomic`, e un errore bloccherebbe il deploy di tutto. Quindi `chunk` sempre, mentre l'estensione e `embedding` solo se `pg_available_extensions` ha `vector`; altrimenti si creano più tardi, quando R1 è fatto.
- [ ] **R6** **Frammenti alla pubblicazione** (R5): `publishBundle` legge `chunks.jsonl` e riempie `chunk` nella stessa transazione di `search_section`, poi accoda un lavoro `embed` per la versione.
- [ ] **R7** **Versioni già pubblicate** (R5): comando `bun src/main.ts index` che rilegge `chunks.jsonl` dallo storage per ogni build pubblicata e accoda gli embedding. Serve una volta in test e in produzione, e dopo ogni cambio di frammentazione.
- [ ] **R8** **Lavoro `embed` nel worker** (R4, R6): calcola solo gli hash che non hanno ancora un vettore per il modello attivo, a lotti, e riprende da dove era arrivato se viene interrotto. Una nuova versione di un documento ricalcola solo i frammenti cambiati.
- [ ] **R9** **Indice HNSW per modello** (R5): indice parziale con distanza coseno su `vec::vector(<dimensioni>)` per il modello, come nell'esempio, creato quando il modello viene attivato. Pulizia periodica dei vettori i cui hash nessuna versione usa più.
- [ ] **R10** **Token veri**: conteggio con il tokenizer del modello al posto della stima (4 caratteri per token, 7.2). I modelli E5 leggono al massimo 512 token: misurare quanti frammenti vengono troncati e ritarare la dimensione in `packages/retrieval/src/text.ts`. Cambia `chunks.jsonl`, quindi poi va rifatto R7.

**Ricerca**

- [ ] **R11** **Ricerca ibrida in `retrieval`** (R8, R2): fusione con Reciprocal Rank Fusion dei vettori e del full-text "almeno una parola" sui frammenti. Stessi filtri della ricerca di oggi: versione predefinita, ritirate e archiviate escluse, publisher, documento, versione. Peso del testo da misurare con R2 (nell'esempio 0,2). Se il servizio di embedding non risponde, o una versione non è ancora vettorizzata del tutto, si usa solo il testo e il risultato non va perso.
- [ ] **R12** **`search_docs` sull'ibrida** (R11): restituisce frammenti invece di sezioni, con gli stessi URL; `get_section` non cambia. Aggiornare le istruzioni del server (oggi chiedono di cercare in italiano) e la guida `docs/server-mcp.md`. La ricerca del sito resta per parole finché non si misura (7.6).
- [ ] **R13** **Cambio di modello senza interruzioni** (7.3, R8): in `instance_settings` il modello attivo e quello in preparazione; i nuovi vettori si calcolano in background e il passaggio avviene quando coprono tutte le versioni indicizzate. Poi si tolgono i vettori del modello vecchio.

**Installazione e controllo**

- [ ] **R14** **Chart e compose** (R4): Deployment del servizio di embedding (CPU, memoria, filesystem in sola lettura, modello nell'immagine), Service e NetworkPolicy (server e worker verso il servizio). Variabili `EMBEDDING_URL` ed `EMBEDDING_MODEL`, e `RAG=0` per spegnere la ricerca semantica. Valori predefiniti nel chart, come per `trustProxy`, così il deploy della CI basta senza toccare `k8s-configuration`.
- [ ] **R15** **CI con pgvector**: il PostgreSQL dei test passa da `postgres:16-alpine` a un'immagine con pgvector (`pgvector/pgvector`, come nel compose). Nei test un embedder finto e deterministico, per non scaricare modelli in CI.
- [ ] **R16** **Dashboard**: il controllo "Servizio di embedding" (oggi segnaposto "fase 6") verifica che il servizio risponda con il modello configurato. Copertura degli embedding per versione e pulsante per rilanciare l'indicizzazione di una versione.
- [ ] **R17** **Valutazione in CI** (7.5, R2): recall@5 e MRR sull'insieme di prova a ogni modifica di frammentazione, ricerca o modello. Una modifica che peggiora i risultati non passa.
- [ ] **R18** **Privacy**: con il modello locale le domande non escono dall'infrastruttura; con un fornitore esterno sì, e serve un'informativa. Come oggi, nessun registro delle domande.

**Da dove partire**: R1 subito, perché dipende da altri. Intanto R5, R6, R7 e R8 con l'embedder in processo (R4) e R15, tutto provabile in locale, dove pgvector c'è già. Poi R11 e R12. R2 e R3 possono andare in parallelo e servono a fissare peso e modello prima del rilascio in produzione.

---

## 8. Riuso da parte di altre PA

Va previsto dall'inizio, non aggiunto alla fine:

- **Nessun valore cablato**. Un file `instance.yml` definisce nome, dominio, logo, tema grafico (uno dei temi di Italia Tailwind UI o un tema daisyUI proprio, senza toccare il codice), pagine istituzionali (scritte come documenti MyST), elenco dei publisher, nome del repository di configurazione (`italia-conf` come predefinito), vocabolario dei tag, fornitori di autenticazione.
- **RAG e MCP facoltativi**: un'istanza può disattivarli, o scegliere in `instance.yml` il modello di embedding (locale o esterno) e le regole di accesso al server MCP.
- **Fornitori Git intercambiabili**: GitHub per primo; GitLab come secondo fornitore, perché molte PA lo usano in casa. Il pacchetto `forge` isola le differenze.
- **Due modalità di installazione**: Docker Compose (server, sito, server MCP, PostgreSQL con pgvector, SeaweedFS, worker, servizio di embedding) per un'amministrazione piccola, Helm per un cluster.
- **Specifica separata dal codice**: formato del documento, `toc.json`, pacchetto, estensioni di `document_settings.yml`, tutto versionato con JSON Schema in un repository proprio, come per `publiccode.yml`. Così il toolkit può essere usato anche senza un'istanza, e altri possono scrivere strumenti compatibili.
- **Requisiti delle Linee guida sul riuso**: licenza aperta, `publiccode.yml` in ogni repository, pubblicazione nel catalogo di Developers Italia, documentazione di installazione scritta nel formato stesso.

---

## 9. Fasi

| Fase | Contenuto |
|---|---|
| 0. Fotografia | Download dei file, copia dell'HTML, elenco URL, ordine e progetti in evidenza (2.1). Su cloud, fuori da questo lavoro |
| 1. Specifica e AST | Schema di `toc.json`, pacchetto, `document_settings.yml` esteso; lettura MyST con plugin Docs Italia; estensione Sphinx con conversione doctree → AST; **banco di prova** che costruisce tutte le 205 versioni e produce un rapporto di compatibilità |
| 2. Toolkit | CLI (`check`, `build`, `dev`), renderer, PDF ed EPUB, frammentazione (`chunks.jsonl`), immagine Docker, GitHub Action riusabile. **Nel monorepo** (12.7): toolkit MyST, conversione RST, Paged.js ed `epubcheck` fatti; immagine Docker e GitHub Action scritte, da provare |
| 3. Server | Modello dati, importazione, GitHub App, coda delle build, ricezione dei pacchetti con OIDC, autenticazione e ruoli, anteprime delle PR |
| 4. Sito | Astro, URL compatibili, versioni archiviate, ricerca, download, pagine istituzionali; dashboard di amministrazione con magic link (6.6), necessaria già al passaggio per gestire le versioni |
| 5. Passaggio | Ripopolamento completo, revisione con alcuni editori, confronto visivo con il sito attuale, cambio del DNS, guida "come pubblicare" aggiornata |
| 6. RAG e MCP | Insieme di prova e scelta del modello di embedding, servizio di embedding, indicizzazione incrementale, ricerca ibrida, server MCP con strumenti e risorse, limiti di accesso, MCP locale nel toolkit |
| 7. Studio locale | `compose.yml`, server locale, SQLite, editor di sorgente con anteprima, struttura, operazioni Git, collegamento all'istanza. **Prima bozza nel PoC** (sezione 12); mancano `compose.yml` e collegamento all'istanza |
| 8. Editor visuale e riuso | Editor visuale MyST, conversione RST → MyST, editor ospitato, `compare_versions`, pacchetto per GitLab, Helm, documentazione di installazione |

Le fasi 2, 3 e 4 si sovrappongono in parte una volta fissata la specifica della fase 1. La fase 6 può partire durante la fase 4, perché le servono solo i pacchetti e il database: l'insieme di prova e la scelta del modello si possono preparare anche prima.

La fase 0 non dipende da nessuna decisione e conviene avviarla subito.

**Dall'11 dicembre 2026 la fase 5 (passaggio) è la priorità**: i task e le tappe sono nella sezione 0. Delle fasi 0, 3 e 4 si fa prima solo quello che serve al passaggio. Le fasi 6, 7 e 8 aspettano.

---

## 10. Rischi

| Rischio | Effetto | Contromisura |
|---|---|---|
| Il sito si ferma prima della fotografia | Perse le versioni non ricostruibili e i file scaricabili | Fase 0 subito; l'inventario è già salvato |
| Conversione doctree → AST incompleta | Pagine rese male | Nodo HTML di ripiego; mappatura guidata dalle statistiche; banco di prova come test di regressione |
| Versioni storiche che non si costruiscono | Documenti mancanti | Versioni archiviate |
| `conf.py` con logica propria | Resa diversa da oggi | Il `conf.py` non viene eseguito; si leggono solo valori noti; censimento dei 40 `conf.py` in fase 1 |
| Ancore e URL diversi | Link rotti da siti istituzionali e atti | Test su tutti gli URL della fotografia; doppio identificativo |
| Pacchetti costruiti fuori dalla piattaforma | Contenuto non controllato pubblicato | Token OIDC, verifica su `italia-conf`, schema, sanificazione; l'HTML lo produce sempre la piattaforma |
| PDF meno curato del LaTeX attuale | Contestazioni degli editori | Prova comparativa in fase 2 |
| MyST cambia in modo incompatibile | Toolkit da adattare | Versioni dei pacchetti MyST bloccate nel toolkit; AST di Docs Italia versionato |
| Gli editori non adottano build nei repository | Il modello resta centralizzato | Non serve che la adottino: l'istanza costruisce da sola. La build nel repository è un vantaggio, non un obbligo |
| `eid-wallet-it-docs` (1 GB, tema e pipeline propri) | Non rientra nel modello comune | Primo candidato per la ricezione di pacchetti dalla sua CI; da concordare con i maintainer |
| Italia Tailwind UI non ha un componente che serve, o cambia le classi tra una versione e l'altra | Lavoro in più sull'interfaccia, regressioni grafiche | Versione della libreria bloccata; componenti mancanti scritti con i token del tema e proposti a monte; confronto visivo automatico prima di ogni aggiornamento |
| Le recipes di Italia Tailwind UI usate con testo dei documenti | HTML iniettato nelle pagine | Escape di tutto il testo prima di qualsiasi recipe, coperto da test; recipes solo per i componenti semplici |
| Salvataggi dell'editor che alterano parti non toccate | Perdita del testo alternativo, diff illeggibili, rifiuto da parte di chi lavora in Git | Riscrittura a blocchi; serializzatore delle direttive misurato con la prova di andata e ritorno |
| Assistenti che citano versioni superate | Indicazioni sbagliate su obblighi normativi | Filtro predefinito sulla versione predefinita; versione e URL sempre presenti in ogni risultato |
| Qualità del recupero insufficiente in italiano o su sigle e codici | Frammenti sbagliati, risposte sbagliate | Ricerca ibrida; insieme di prova misurato in CI; scelta del modello basata sulle misure |
| Testo malevolo nei contenuti indicizzati (*prompt injection*) | Un assistente esegue istruzioni nascoste in un documento | Si indicizzano solo versioni pubblicate da repository verificati, mai anteprime di pull request; i risultati MCP sono marcati come contenuto del documento |
| Domande degli utenti con dati personali | Problemi di protezione dei dati | Modello di embedding locale; registro minimo con conservazione limitata; informativa |
| Costo di calcolo degli embedding | Infrastruttura più costosa per chi riusa | Embedding per contenuto e non per versione; CPU per l'incrementale; RAG disattivabile |
| Abuso del server MCP pubblico | Carico eccessivo sul database | Limiti di frequenza; cache delle ricerche; quote più alte solo con chiave |
| Token GitHub scaduto o App disinstallata da un'organizzazione | Sincronizzazioni e build ferme senza che nessuno se ne accorga | Controlli periodici dei collegamenti nella dashboard, avvisi prima della scadenza del token, segnalazione in cima alla home |
| Magic link intercettato o casella email compromessa | Accesso non autorizzato alla dashboard | Link monouso valido 15 minuti, sessioni brevi, elenco di email ristretto, registro di ogni azione, motivazione obbligatoria; in seguito un secondo fattore |
| Interventi dalla dashboard in contrasto con il repository | Il sito non riflette quello che chi cura il documento si aspetta | Interventi visibili come forzati, con motivazione; annullabili; segnalati a chi cura il documento (commento sulla release o issue, da decidere) |

---

## 11. Decisioni

Prese:

- **MyST** è il formato Markdown di Docs Italia (16 novembre 2026).
- **RAG e server MCP** fanno parte del progetto (16 novembre 2026).
- **Interfaccia: solo il tema predefinito `italia-original`** di Italia Tailwind UI, per ora (16 novembre 2026).
- **Editor: MyST solo come formato di salvataggio**, editor visuale come interfaccia principale, un capitolo alla volta (5.3, 11 dicembre 2026).
- **Frontmatter delle pagine** con `title`, `description`, `slug` e `previous_slugs`, e `redirects` in `toc.json` (3.4, 3.7, 11 dicembre 2026).

Da prendere:

1. **Licenza** del codice e della specifica (ad esempio AGPL-3.0 o EUPL-1.2).
2. **Commenti del forum** (`forum_italia`, `discourse`, 270 occorrenze): mantenere, sostituire con un link, o rimuovere.
3. **PDF**: Paged.js è il motore predefinito nel monorepo e risolve i limiti di Chrome (4.5). Resta da decidere se basta, confrontandolo con il LaTeX attuale sui documenti con più `only:: format_latex`.
4. **Dove gira l'istanza** di Docs Italia e chi gestisce la GitHub App sulle organizzazioni. **Decisa per l'istanza** (14 dicembre 2026): AKS `developers-italia-prod`, con il chart di `deploy/helm` (0, sezione 0.3, A1). Resta aperto chi gestisce la GitHub App.
5. **Redirect personalizzati**: verificare se ne esistono nel database attuale.
6. **Modello di embedding e dove calcolarlo**: modello aperto su infrastruttura propria (raccomandato) o fornitore esterno. Si decide con le misure della 7.5, ma va deciso subito se è disponibile una GPU.
7. **Accesso al server MCP**: completamente pubblico con limiti, o con registrazione obbligatoria. Per ora pubblico con un limite per indirizzo (7.4); chiavi o OAuth si aggiungono se servono quote più alte o documenti riservati.
8. **Invio delle email della dashboard**: quale servizio SMTP usare, e se avvisare chi cura un documento quando una sua versione viene ritirata o promossa.

## 12. Sperimentazioni: PoC del toolkit

Cartella [../italia/_poc/](../italia/_poc/), fuori da questo repository, con istruzioni in [README.md](../italia/_poc/README.md) e risultati completi in [CRITICITA.md](../italia/_poc/CRITICITA.md). Il PoC copre la fase 2 per il solo formato MyST e una prima bozza della fase 7. I test sono stati fatti solo in locale: i repository su GitHub non sono stati toccati.

### 12.1 Cosa è stato costruito

- **Documento di prova**: *Raccomandazioni UX per il once only* ([`design-UX-cittadini-once-only-docs`](https://github.com/italia/design-UX-cittadini-once-only-docs)), convertito a mano da RST a MyST con `toc.json` e `document_settings.yml` esteso.
- **Monorepo TypeScript** eseguito direttamente da Node 24+, senza compilazione (il monorepo definitivo usa invece Bun):
  - `schema`: validazione di `document_settings.yml` e `toc.json` con messaggi in italiano, JSON Schema generati, tipi del pacchetto;
  - `render`: AST → HTML con Italia Tailwind UI (solo tema `italia-original`), in cinque modalità: sito a capitoli, pagina singola, stampa, EPUB, anteprima;
  - `toolkit`: CLI `docs-italia` con `init`, `check`, `build`, `dev` e `studio`.
- **Build**: sito HTML a capitoli e a pagina singola, PDF (Chrome headless), EPUB 3, HTML compresso, pacchetto con `manifest.json` (hash dei file), AST per pagina con le posizioni di origine, `inventory.json`, `search.jsonl`, `chunks.jsonl`.
- **Controlli**: metadati, indice, link e ancore, riferimenti incrociati, immagini, testo alternativo, salti nei livelli dei titoli, file fuori indice, direttive sconosciute, schemi di link non ammessi. Ogni problema ha file e riga.
- **Anteprima** (`dev`): ricostruzione a ogni modifica, ricaricamento del browser, problemi mostrati sopra la pagina.
- **Studio** (Vite + React + CodeMirror, SQLite):
  - indice con riordino e creazione di capitoli;
  - bozze automatiche e conflitto segnalato se il file cambia sul disco;
  - anteprima con lo stesso renderer del sito;
  - schede Problemi, Git (solo locale, senza push), Metadati (conserva i commenti dello YAML) e Genera.
- **Estensioni MyST di Docs Italia**: direttiva `{highlights}` e ruolo `{rfc}`, il modello per le altre (3.3).
- **Test**: 22 test automatici, più la prova di andata e ritorno MyST → AST → MyST.

### 12.2 Misure

Documento di 8 pagine e 7 immagini, su Mac.

| Operazione | Tempo |
|---|---|
| Parsing e risoluzione dell'intero documento | 7–20 ms |
| Ricostruzione in anteprima dopo una modifica | ~40 ms |
| CSS (Tailwind 4) | ~300 ms |
| PDF | 1–2,4 s |
| Build completa | 1,5–2,9 s |

CSS del sito: 341 KB minificato, 36 KB con gzip. JavaScript dello studio: 846 KB.

### 12.3 Cosa conferma il piano

- La strada MyST in solo TypeScript funziona: un unico strumento, nessun Python, per sito, PDF, EPUB, pacchetto, anteprima ed editor.
- Il parsing è abbastanza veloce da aggiornare l'anteprima dell'editor a ogni pausa di battitura.
- L'AST conserva le posizioni di origine: è la base della riscrittura a blocchi (5.3).
- Lo schema esteso di `document_settings.yml` è retrocompatibile con tutti i 41 file locali.
- La frammentazione dall'AST produce frammenti con il contesto in testa, come previsto in 7.2.
- Il pacchetto contiene un AST e non HTML, quindi l'istanza resta l'unica a produrre l'HTML (4.2).

### 12.4 Cosa cambia nel piano

Già riportato nelle sezioni indicate:

| Risultato | Sezione |
|---|---|
| `myst-to-md` perde le opzioni delle direttive: riscrittura a blocchi obbligatoria e serializzatore proprio | 3.6, 5.3, 10 |
| `:widths:` non supportato da MyST; `highlights` da aggiungere come direttiva Docs Italia | 3.3 |
| Publisher, progetto e repository vanno in `document_settings.yml` | 3.5 |
| Casi da gestire nella conversione: file iniettati, link come URL HTML, classi del tema | 3.6 |
| PDF da Chrome buono ma senza numeri di pagina nell'indice: serve Paged.js | 4.5, 11 |
| Git attivo solo se il documento è la radice del proprio repository | 5.4 |
| Italia Tailwind UI: solo tema predefinito, recipes limitate ai componenti semplici, tipografia propria | 6.1, 6.4, 10, 11 |
| Apostrofi da normalizzare prima di ricerca ed embedding; token da contare con il tokenizer del modello | 7.2 |

### 12.5 Da segnalare a Italia Tailwind UI

**Risolte tutte nella 0.3.0** (17 novembre 2026), adottata: verificato di nuovo il 14 dicembre 2026 sul pacchetto installato (nessun contenuto dimostrativo, escape, XHTML, id stabili, `core.css`/`original.css`/`components/*` esportati, `ita-prose`). Storia delle segnalazioni in `docs/segnalazioni/italia-tailwind-ui.md`.

1. `header()` e `footer()` inseriscono contenuto dimostrativo quando un argomento manca, e il link del marchio è fisso a `#`.
2. Le recipes non fanno escape degli argomenti e non producono XHTML (`<input>`, `<br>`, SVG senza namespace).
3. `callout()` genera id con un contatore globale, diversi da una build all'altra.
4. Nessuna opzione per scegliere i temi; `components.css` e i singoli componenti non sono esportati.
5. Manca un componente per la tipografia dei contenuti lunghi.

### 12.6 Cosa resta fuori dal PoC

- Formato RST e conversione doctree → AST (fase 1).
- Immagine Docker del toolkit, `compose.yml` dello studio, GitHub Action, invio del pacchetto a un'istanza.
- Paged.js per il PDF; validazione EPUB con `epubcheck`.
- Editor visuale (fase 8); più lingue e più versioni nello stesso repository.

### 12.7 Avanzamento nel monorepo

Dopo il PoC il codice è passato nei pacchetti di `docs-italia-platform` e gira con Bun. Lo stato, passo per passo:

| Passo | Stato | Dove |
|---|---|---|
| Codice del PoC nei pacchetti | Fatto. I tipi dell'AST sono in `schema`; `myst`, `render`, `export`, `retrieval`, `forge`, `toolkit` ed `editor` dipendono solo da ciò che dichiarano (installazione isolata di Bun). 47 test | `packages/*`, `apps/editor` |
| Documento di esempio | Fatto, con contenuto proprio: il repository originale del documento del PoC non dichiara una licenza | `examples/esempio-myst` |
| Serializzatore a blocchi | Fatto (5.3) | `packages/myst/src/serialize.ts`, `bun run fidelity` |
| Paged.js per il PDF | Fatto, motore predefinito (4.5) | `packages/export`, `packages/render/src/paged.css` |
| RST con Sphinx e conversione in MyST | Prima versione: builder `docsitalia-ast` ed estensione `docs_italia_sphinx`, comando `docs-italia convert`. Su `agid/lg-accessibilita-docs`: 11 pagine, nessun nodo perso, controllo senza problemi, 96,6% delle parole dell'uscita testuale di Sphinx (la differenza sono i numeri delle sezioni) | `packages/sphinx`, `packages/toolkit/src/convert.ts` |
| Immagine Docker, compose, GitHub Action | Immagine del toolkit **provata** (build con PDF ed EPUB validato da `epubcheck`); compose dell'istanza **provato** con `teamdigitale` sincronizzato da GitHub e pacchetti su SeaweedFS; l'Action va ancora provata su un repository vero | `deploy/toolkit/Dockerfile`, `examples/esempio-myst/compose.yml`, `.github/workflows/documento.yml`, `deploy/github/` |
| Specifica | Bozza 0, scritta in MyST e costruita con il toolkit | `spec/` |
| Segnalazioni a Italia Tailwind UI | Fatto: le modifiche sono uscite nella 0.3.0, adottata | `docs/segnalazioni/italia-tailwind-ui.md` |
| Banco di prova della conversione | Prima versione sui 41 repository presenti in locale (branch attuale): 40 convertiti, 994 pagine, tutte le build HTML riuscite, **26 senza errori al controllo**. Errori scesi da 1.163 a 275, quasi tutti in `eid-wallet-it-docs` e nelle pagine orfane, ora controllate anche loro | `packages/toolkit/scripts/banco.ts`, `inventario/banco-di-prova.md` |
| Banco di prova esteso | Fatto: tutte le 205 versioni attive dell'inventario dell'API, ognuna dal suo commit (SHA dei tag, nome dei branch): **201 convertite e costruite (98%)**, 122 senza errori al controllo; delle 77 versioni predefinite raggiunte, 47 senza errori. 86 documenti, 8.621 pagine. Le 4 mancanti non si scaricano più: `publiccodeyml` (commit del tag 0.2.1 e branch `master` spariti), `publiccodeyml-en` (`master`), `writing-toolkit` (branch `release`). Corretti nel convertitore: liste di campi (`:Fonte: Istat`, 61), descrizioni di oggetti dei domini Sphinx (`.. class::`, 20), argomenti e opzioni delle direttive su più righe (errori MyST), glossari con i termini come etichette per `{term}` (riferimenti rotti da 147 a 58) | `packages/toolkit/scripts/banco-esteso.ts`, `inventario/banco-esteso.md` |
| Guide per chi pubblica | Fatto: `docs/nuovo-documento-myst.md` (dal repository vuoto alla prima release) e `docs/convertire-documento-rst.md` (conversione, rapporto, sostituzione dei sorgenti, ritorno indietro), linkate da "Come pubblicare" sul sito; provate su un documento nuovo e su una copia di `lg-io-docs`. Scrivendole: `versions.default` di `document_settings.yml` ora vale davvero (prima la sincronizzazione lo ignorava), e il worker legge il formato dal commit che costruisce (dopo il passaggio a MyST i tag vecchi restano RST). `versions.releases: github-releases` non è ancora supportato | `docs/` |
| Pagine orfane | Fatto: `hidden` in `toc.json` (pagine costruite, fuori da indice, numerazione, pagina singola e PDF; nell'EPUB non lineari, solo se un link le raggiunge). La conversione ci mette le pagine fuori da ogni `toctree` e scarta i frammenti di `.. include::`. Spariti i 78 avvisi `not-in-toc` e i link rotti a `istruzioni_consultazione.html` | `packages/sphinx`, `packages/myst/src/project.ts`, `packages/render/src/layout.ts`, `packages/export/src/epub.ts` |
| EPUB del banco di prova | Validati con `epubcheck` tutti i 40: **39 validi** (prima 13), errori da 737 a 24, tutti in un'immagine SVG di `eid-wallet-it-docs`. Corretti: celle di tabella con più blocchi (XHTML malformato), nomi dei capitoli con spazi o accenti, URL delle immagini con spazi, link relativi non risolti, id delle etichette su elenchi e altri blocchi (anche nel sito), id delle note citate più volte, id con spazi (`:name: logo cie`), ruolo `doc-endnote` deprecato. Allegati linkati dal PDF e dall'EPUB: al sito con `filesUrl` (`--files-url`; il worker lo ricava da `SITE_URL`), altrimenti testo | `packages/export/src/epub.ts`, `packages/render/src/content.ts` |
| Segnalibri del PDF con Paged.js | Corretto: in stampa il numero dei titoli è testo semplice | `packages/render/src/content.ts` |
| Sito (fase 4) | Prima versione in Astro 7 sopra le API del server: home con ricerca, amministrazioni, publisher, progetto, pagina del documento (indice, versioni, pagina singola, download, sorgente), ricerca, pagine istituzionali (quelle legali sono segnaposto). **URL compatibili**: tutti i 77 URL dell'inventario dei documenti importati rispondono, zero errori; anche i vecchi URL dei download | `apps/site`, `apps/site/scripts/url-compat.ts` |
| Dashboard (6.6) | Prima versione senza autenticazione (`DASHBOARD_OPEN=1`, solo su indirizzo locale) o con `ADMIN_TOKEN`: visione d'insieme, stato dei collegamenti, ritiro e promozione delle versioni con registro. Provata nel browser sui dati locali | `apps/dashboard`, `apps/server/src/admin.ts`, `checks.ts` |
| RAG e MCP (fase 6), esempio | Prova su sei linee guida di AgID (562 frammenti): embedding locali (`multilingual-e5-small` con transformers.js, CPU), pgvector con un vettore per hash e modello e indice HNSW parziale per modello, ricerca ibrida con RRF, valutazione su 36 domande, server MCP stdio (`search_docs`, `get_section`, `list_documents`). Solo vettori: recall@5 89%, MRR 0,82; ibrida con peso del testo 0,2: recall@5 89%, MRR 0,76. A pari peso l'ibrida peggiorava i vettori; il vantaggio sui codici si è visto solo con `e5-base` (`OID 2.5.4.97`: 7° posto con i vettori, 1° con l'ibrida), con `e5-small` i codici provati sono già primi con i soli vettori. `multilingual-e5-base` non migliora. Corretto nei frammenti: il percorso dei titoli ora comprende le pagine madri dell'indice (`pageAncestors`; recall@5 da 83% a 89%) | `examples/rag`, `packages/retrieval/src/text.ts` |
| Server MCP, prima fase (7.4) | Fatto senza vettori: `search_docs`, `get_section`, `get_toc`, `list_documents`, `list_versions` e una risorsa per pagina, su `/mcp` del server (Streamable HTTP senza sessioni). Ricerca spostata da `apps/server` a `packages/retrieval`, con la modalità "almeno una parola" per le domande per esteso. Limite di frequenza per indirizzo. 10 test unitari e 9 di integrazione con un client MCP vero | `apps/mcp`, `packages/retrieval/src/search.ts`, `apps/server/src/api.ts` |
| Server (fase 3) | Prima versione: modello dati, sincronizzazione da `italia-conf` (regole del fork), versioni dall'inventario, coda in PostgreSQL, worker con conversione RST, pubblicazione con verifica del manifest, ricezione dei pacchetti con OIDC, webhook firmati, API e ricerca in italiano. Forge comune con `LocalForge` (clone locali) e `GitHubForge` (Octokit). Su dati reali: 3 publisher, 33 bozze e 98 versioni dell'inventario pubblicate (le altre versioni sono di repository non clonati in locale). 10 test di integrazione su PostgreSQL | `apps/server`, `packages/forge` |

Criticità emerse dopo il PoC:

- `myst-parser` imposta `spread` degli elenchi sempre allo stesso modo: elenchi compatti e distanziati si distinguono solo dal sorgente (righe vuote tra le voci).
- `myst-parser` assegna alle definizioni delle note la posizione del paragrafo che le cita.
- `{numref}` senza numerazione delle figure mostrava la didascalia al posto di "Figura 2.1": ora figure e tabelle sono sempre numerate per capitolo, e `numfig` decide se il numero compare.
- Nell'RST convertito il testo conserva gli a capo del sorgente: il serializzatore protegge l'inizio di ogni riga, non solo della prima.
- Sphinx rappresenta `:download:` con una sottoclasse di `reference`: va riconosciuto prima dei link.
- Paged.js 0.4 applica le regole a frammenti del documento senza `body`: i selettori di `paged.css` non devono partire da `body` o da sue classi.
- Con Bun, `italia.css` deve passare dal collegamento locale del pacchetto (`node_modules/@italia-tailwind/css`), perché il percorso reale contiene un hash che cambia a ogni versione.

Dal banco di prova:

- **Le etichette vanno risolte con l'indice di Sphinx** (`std.labels`), che comprende quelle generate da `autosectionlabel`: il builder raccoglie i riferimenti di tutte le pagine prima di scrivere e mette le etichette sull'elemento giusto (sezione, paragrafo, figura). Il `conf.py` si legge come testo solo per sapere se il documento usa `autosectionlabel`.
- **Non tutte le etichette RST sono etichette MyST**: `(§4.4)=` è testo. Le etichette si convertono in una forma sicura, e i riferimenti con la stessa regola.
- **Il risolutore confronta le etichette normalizzate** come fa MyST (minuscole, spazi compattati); le pagine stanno in uno spazio di nomi separato dalle etichette.
- **Le direttive sconosciute non vanno perse**: senza le estensioni del `conf.py` (mermaid, plantuml…) docutils le sostituisce con un errore. Il convertitore le ricostruisce come direttive MyST e il controllo le segnala.
- **Link scritti come URL HTML** verso altre pagine (`../pagina.html`, `../pagina`) diventano link ai file `.md`; URN e altri schemi non ammessi (`urn:oasis:…`, `about:blank`) diventano testo.
- La stessa pagina in più `toctree` (uno nascosto e uno visibile) compare una sola volta in `toc.json`.
- Con Paged.js, Chrome perde nei segnalibri del PDF un numero di titolo scritto in un `<span>` separato.
- Nell'istanza in container: gli id della stampa devono essere validi anche come selettori CSS (Paged.js li usa con `querySelector`: `#00_premessa` non lo è); il nome dei file scaricabili va passato dal worker (la cartella di lavoro non è il repository); il servizio che crea il bucket deve tollerare il riavvio.
- Restano da capire i riferimenti di `eid-wallet-it-docs` nella forma `pagina:slug-del-titolo` (188): non sono etichette di `autosectionlabel` e potrebbero dipendere da estensioni del suo `conf.py` o essere rotti anche nell'originale.

## 13. Prossimi passi

> Dall'11 dicembre 2026 l'ordine dei lavori è quello della sezione 0.3. I passi qui sotto restano validi: quelli che servono al passaggio sono ripresi nei task di 0.3 (passo 2 → D1; passi 5, 8 e 9 → D6, E, F3; passi 12 e 13 → D7), gli altri aspettano.

1. Provare la GitHub Action su un repository di prova, con l'invio del pacchetto all'istanza (token OIDC).
2. Provare `GitHubForge` con una GitHub App installata su un'organizzazione di prova.
3. ~~Banco di prova esteso.~~ **Fatto** (12.7, `inventario/banco-esteso.md`): 201 versioni su 205. Gli errori rimasti sono quasi tutti nei sorgenti, rotti anche sul sito attuale: ancore di Word (`_bookmark…`, `_Toc…`, 58 solo in `gl-acquisition-and-reuse-software-for-pa-docs`), immagini assenti dal repository (`design-comuni-docs`, 13 per versione; `dati-semantic-guida-ndc-docs`, 12), link a pagine rimosse. Tabelle con celle unite: 43 nel corpus completo (passo 4). Da aggiornare nell'inventario le 4 versioni che non esistono più. Demo ripopolata con tutti i repository dell'inventario (229 versioni su 93 documenti, tutti i 245 URL dell'inventario rispondono); ne sono uscite due correzioni: nomi di file con ".." (`…culturale..rst`) rifiutati come percorsi non validi, e la lingua dei documenti in inglese, che la piattaforma attuale teneva in Read the Docs e non nel repository (ora viene dall'inventario e la sincronizzazione la conserva).
4. Chiarire i riferimenti rimasti in `eid-wallet-it-docs` e le celle unite delle tabelle (11 tabelle, unione persa nella conversione).
5. Confronto del PDF di Paged.js con il LaTeX attuale sui documenti con più `only:: format_latex` (51 blocchi scartati nella conversione).
6. ~~Editor visuale (fase 8).~~ **Prima versione fatta** (5.3, 12.7); **direzione decisa** l'11 dicembre 2026 (5.3: visuale come interfaccia principale, editor continuo con isole, strumenti di inserimento, incolla da Word). Fatte la scheda "Pagina" e la rinomina con redirect (3.7). Restano: caricamento delle immagini dalla figura, rinomina di un'etichetta con aggiornamento dei riferimenti, editor dedicati per note a piè di pagina, liste di definizioni, glossario e `forum_italia` (oggi sorgente), trascinamento dei blocchi, editor ospitato (5.6).
7. ~~Aprire le segnalazioni a Italia Tailwind UI.~~ **Fatto**: le modifiche (`docs/proposte-docs-italia-platform.md` nel repository della libreria) sono uscite nella 0.3.0, adottata: `italia.css` importa `original.css` (niente più file generato), le recipes ricevono il testo senza escape (lo fanno loro). Da valutare: `ita-prose` della libreria al posto di `packages/render/src/prose.css`, e le icone delle recipes negli EPUB, ora XHTML valido.
8. Server (fase 3), da completare: anteprime delle pull request, versioni archiviate, prova di `GitHubForge` su GitHub e di una GitHub Action vera che invia il pacchetto, istanza completa in `deploy/compose`.
9. Sito (fase 4), da completare: versioni archiviate (dipendono dalla fotografia, fase 0), pagine istituzionali come documenti MyST dell'istanza, confronto visivo con il sito attuale, verifica di accessibilità. **Fatti**: sitemap (`/sitemap.xml`, pagine della versione predefinita con il nome vero della versione; 839 URL sui dati della demo) e `robots.txt`; URL canonici con `SITE_URL` (l'alias `stabile` punta alla versione vera); pagina "versione ritirata" con stato 410, `noindex` e link alla stessa pagina della versione predefinita se esiste (anche i download rispondono 410).
10. Dashboard (6.6): ~~accesso con magic link ed elenco di email~~ (fatto), ~~pagina "versione ritirata" sul sito~~ (fatto, passo 9), controlli periodici, archiviazione delle versioni. Poi server MCP e RAG (fase 6): **esempio fatto** (`examples/rag`, 12.7); ~~`search.ts` in `retrieval`, `apps/mcp` con Streamable HTTP~~ (**fatto senza vettori**, 7.4); il resto (tabelle dei frammenti e degli embedding, indicizzazione di `chunks.jsonl`, servizio di embedding, ricerca ibrida, peso del full-text e modello) è nei task R1–R18 (7.7).
11. Segnalare ad AgID che la descrizione nel suo `publisher_settings.yml` è quella di Developers Italia ("GitHub Italia è l'organizzazione…").
12. ~~Pagine orfane.~~ **Fatto** (12.7): `hidden` in `toc.json`. Le pagine orfane ora passano dal controllo e mostrano problemi che hanno anche sul sito attuale: residui di vecchie strutture in `lg-spid-attribute-authority-docs` (26 link a ancore `_Toc…` di Word), `allegati/02/01_introduzione` in `lg-documenti-informatici-docs`, pagine rimosse in `manuale-operativo-design-docs`, `doc/iso-iec-part-3` senza titolo in `lg-sicurezza-interoperabilita-docs`. Da valutare con gli editori se vanno pubblicate o tolte dai repository.
14. ~~Errori EPUB.~~ **Fatto** (12.7): 39 EPUB validi su 40. Resta `images/svg/status-update-as.svg` di `eid-wallet-it-docs`, esportato da draw.io con HTML dentro `foreignObject` (elementi `font`): da segnalare (si risolve esportando con "testo come SVG"); il controllo potrebbe avvisare.
13. Link rotti nei sorgenti, da segnalare ai proprietari (rotti anche sul sito attuale; elenco completo con `bun scripts/crawl.ts` in `apps/site`): pagine rimosse in `manuale-operativo-design-docs` (`sviluppo-web`, `seo`, `stile`, `accessibilita`), indirizzi senza `https://` (`www.normattiva.it/…` in `lg-competenze-digitali-*` e `pianotriennale-ict-doc`), link a etichette scritti come URL in `spid-cie-oidc-docs` (`<Entity_Configuration>`, `<MetadataOP>`), percorso `docs/premesse/…` in `dati-semantic-guida-ndc-docs`. Il controllo potrebbe segnalare gli indirizzi senza schema che iniziano con `www.`. Inoltre direttive senza spazio dopo `::` (`.. code-block::java`), che per RST sono commenti e quindi non vengono pubblicate, né oggi né dopo la conversione (che ora le conta tra il contenuto scartato): `cie-eid-sdk-docs` (5 blocchi di codice), `lg-qtsp-pec-statistiche-docs` (13), `lg-spid-firma-docs` (2), `lg-spid-uso-professionale-docs`, `lg-conservazione-cessazione-docs`.
