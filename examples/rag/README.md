# Esempio di RAG su Docs Italia

Prova della fase 6 del piano (`todo.md`, sezione 7) su sei linee guida di AgID: frammenti dal pacchetto (`chunks.jsonl`), embedding calcolati in locale, indice in PostgreSQL con pgvector, ricerca ibrida, valutazione e server MCP.

Come previsto dal piano, il server MCP **recupera frammenti con le loro fonti e non genera risposte**: la risposta la scrive l'assistente che lo interroga (Claude Code, Claude Desktop o un altro client MCP).

## Guida all'uso

### 1. Cosa serve

- **Bun** (lo stesso del monorepo).
- **PostgreSQL con l'estensione `vector`** (pgvector). Postgres.app la include; con Homebrew: `brew install pgvector`. Per controllare:

  ```sh
  psql postgres -c "select name, default_version from pg_available_extensions where name = 'vector'"
  ```

- **Python con Sphinx**, solo per convertire i documenti RST. Si prepara una volta, dalla radice di `docs-italia-platform`:

  ```sh
  python3 -m venv packages/sphinx/.venv
  packages/sphinx/.venv/bin/pip install ./packages/sphinx
  ```

- **I clone dei repository di AgID** in una cartella (nell'esempio `../../../agid`, cioè accanto a `docs-italia-platform`): `lg-pdnd-docs`, `lg-io-docs`, `lg-accessibilita-docs`, `lg-openidconnect-spid-docs`, `lg-documenti-informatici-docs`, `lg-sicurezza-interoperabilita-docs`.

Alla prima esecuzione il modello di embedding si scarica da Hugging Face (circa 140 MB) e resta in `node_modules/@huggingface/transformers/.cache`. Da lì in poi tutto funziona senza rete.

### 2. Preparare l'indice

Da questa cartella:

```sh
./prepara.sh ../../../agid
```

Lo script installa le dipendenze, crea il database `docs_italia_rag`, converte i sei documenti in MyST, ne costruisce il pacchetto in `.lavoro/` e indicizza i frammenti. Ci vuole circa un minuto. Alla fine stampa il totale:

```
Totale: 562 frammenti, 554 embedding per Xenova/multilingual-e5-small
```

Due documenti danno errori al controllo (riferimenti rotti già presenti nei sorgenti): il pacchetto viene prodotto comunque. Rilanciare lo script è sicuro: i frammenti con lo stesso testo non vengono ricalcolati ("0 embedding nuovi").

### 3. Cercare dalla riga di comando

```sh
bun cerca.ts "come ottiene un voucher il fruitore per chiamare un e-service?"
```

Ogni risultato mostra il percorso dei titoli, il documento con la versione, la posizione nelle due classifiche prima della fusione (`vettori 3 · testo 19`), il punteggio e l'URL su docs.italia.it.

| Opzione | Effetto |
|---|---|
| `--testo` | Stampa anche il testo del frammento, cioè ciò che riceverebbe un assistente |
| `-n 10` | Numero di risultati (predefinito 5) |
| `--documento lg-pdnd-docs` | Solo in un documento (lo slug, come in `list_documents`) |
| `--modo vettori` | Solo ricerca semantica |
| `--modo testo` | Solo full-text italiano |
| `--modo ibrida` | Le due insieme (predefinito) |

Confrontare le modalità sulla stessa domanda aiuta a capire quando serve l'una o l'altra:

```sh
bun cerca.ts "come ottiene un voucher il fruitore?" --modo testo     # con tutte le parole in "o", troppo rumore
bun cerca.ts "come verifica l'erogatore il voucher ricevuto?" --modo vettori   # la sezione giusta è seconda
bun cerca.ts "come verifica l'erogatore il voucher ricevuto?"                  # con l'ibrida è la prima
bun cerca.ts "who is responsible for digital preservation?" --modo vettori     # domande in inglese
```

### 4. Usarlo da un assistente (MCP)

Il server MCP espone tre strumenti in sola lettura:

| Strumento | Cosa fa |
|---|---|
| `search_docs` | Ricerca ibrida; parametri `query`, `document` (facoltativo), `limit` (predefinito 5) |
| `get_section` | Testo completo di una sezione dall'URL restituito da `search_docs` (unisce i frammenti di una sezione lunga) |
| `list_documents` | Documenti indicizzati, con slug, versione, tag e numero di frammenti |

**Claude Code.** Da questa cartella:

```sh
claude mcp add docs-italia-rag -- bun "$PWD/mcp.ts"
```

Con `--scope project` la configurazione va in `.mcp.json` e vale per tutto il progetto; con `-e RAG_DATABASE_URL=…` si indica un altro database. Per controllare: `claude mcp list`, oppure `/mcp` dentro Claude Code. Poi si chiede in linguaggio naturale, ad esempio:

- *"Secondo le linee guida di AgID, come deve fare il logout un RP con OpenID Connect in SPID? Cita le fonti."*
- *"Quali versioni di TLS e quali cipher suite raccomanda AgID per le API? Rispondi con i link alle sezioni."*
- *"Cosa deve contenere la dichiarazione di accessibilità ed entro quando va pubblicata?"*
- *"Confronta come PDND e OpenID Connect in SPID usano la client assertion."*

L'assistente chiama `search_docs`, se serve legge la sezione intera con `get_section`, e scrive la risposta citando gli URL.

**Claude Desktop o altri client MCP.** Nella configurazione dei server MCP (per Claude Desktop, `claude_desktop_config.json`), con il percorso assoluto:

```json
{
  "mcpServers": {
    "docs-italia-rag": {
      "command": "bun",
      "args": ["/percorso/assoluto/docs-italia-platform/examples/rag/mcp.ts"],
      "env": { "RAG_DATABASE_URL": "postgres://localhost/docs_italia_rag" }
    }
  }
}
```

Se `bun` non è nel `PATH` del client, si mette il percorso completo (`which bun`).

**Provarlo senza assistente.** L'MCP Inspector mostra gli strumenti e permette di chiamarli a mano:

```sh
bunx @modelcontextprotocol/inspector bun mcp.ts
```

### 5. Valutare la ricerca

```sh
bun valuta.ts              # tabella riassuntiva
bun valuta.ts --dettaglio  # più la posizione della risposta giusta per ogni domanda e modalità
```

Per ogni domanda di `domande.json` conta la posizione del primo frammento atteso nei primi 10 risultati: recall@1 (è il primo), recall@5 (è tra i primi cinque) e MRR (media di 1/posizione). Un `–` nel dettaglio vuol dire "non trovato".

Per aggiungere una domanda:

```json
{ "q": "Chi nomina il responsabile della gestione documentale?",
  "attese": [{ "document": "lg-documenti-informatici-docs", "page": "gestione-documentale", "anchor": "responsabile" }] }
```

- `document` è obbligatorio; `page` (lo slug della pagina) e `anchor` (basta una parte dell'ancora) restringono la sezione attesa.
- Con più attese, ne basta una.
- `"lingua": "en"` mette la domanda nel gruppo delle domande in inglese.
- `valuta.ts` si ferma se un'attesa non corrisponde a nessun frammento, così una domanda scritta male non passa inosservata.

Per trovare pagina e ancora di una sezione:

```sh
psql docs_italia_rag -c "select page, anchor, path[array_length(path, 1)] as titolo from rag_chunk where document = 'lg-documenti-informatici-docs' order by ord"
```

### 6. Indicizzare altri documenti

Qualsiasi pacchetto prodotto dal toolkit va bene, MyST o RST convertito:

```sh
# un documento RST: prima la conversione
bun ../../packages/toolkit/bin/docs-italia.ts convert ../../../agid/lg-spid-firma-docs --out .lavoro/lg-spid-firma-docs
# poi il pacchetto (anche per un documento già in MyST)
bun ../../packages/toolkit/bin/docs-italia.ts build --bundle --dir .lavoro/lg-spid-firma-docs
bun indicizza.ts .lavoro/lg-spid-firma-docs/dist/bundle
```

L'URL pubblico viene dall'inventario (`inventario/docs-italia-api-snapshot.json`); se il documento non c'è, si usa `https://docs.italia.it/<slug>/`. Reindicizzare un documento ne sostituisce i frammenti.

### 7. Cambiare le impostazioni

| Variabile | Predefinito | Effetto |
|---|---|---|
| `RAG_DATABASE_URL` | `postgres://localhost/docs_italia_rag` | Database dell'indice |
| `RAG_MODEL` | `Xenova/multilingual-e5-small` | Modello di embedding; previsto anche `Xenova/multilingual-e5-base` |
| `RAG_PESO_TESTO` | `0.2` | Peso del full-text nella fusione (i vettori pesano 1) |
| `RAG_NORM` | `1` | Normalizzazione di `ts_rank_cd` per la lunghezza del frammento |

**Il modello deve essere lo stesso per indicizzazione e ricerca.** Per provarne un altro si indicizza prima con quello, poi si usa la stessa variabile in ricerca, valutazione e MCP:

```sh
RAG_MODEL=Xenova/multilingual-e5-base bun indicizza.ts .lavoro/*/dist/bundle
RAG_MODEL=Xenova/multilingual-e5-base bun valuta.ts
```

I vettori dei due modelli convivono nella stessa tabella, ognuno con il suo indice. Se si cerca con un modello che non è stato indicizzato, la parte vettoriale non trova nulla e restano solo i risultati del full-text.

Per confrontare i pesi della fusione:

```sh
for w in 0 0.2 0.5 1; do echo "peso $w"; RAG_PESO_TESTO=$w bun valuta.ts | grep ibrida; done
```

### 8. Pulizia

```sh
psql docs_italia_rag -c "delete from rag_document where slug = 'lg-io-docs'"   # togliere un documento (e i suoi frammenti)
psql docs_italia_rag -c "delete from rag_embedding e where not exists (select 1 from rag_chunk c where c.hash = e.hash)"   # vettori non più usati
dropdb docs_italia_rag && rm -rf .lavoro   # ricominciare da capo
```

### Problemi frequenti

| Sintomo | Causa e rimedio |
|---|---|
| `extension "vector" is not available` | Manca pgvector nel PostgreSQL in uso: installarlo, o puntare `RAG_DATABASE_URL` a un server che lo ha |
| `database "docs_italia_rag" does not exist` | `createdb docs_italia_rag`, oppure rilanciare `prepara.sh` |
| La conversione si ferma subito | Manca l'ambiente Python con Sphinx (punto 1) |
| Ricerca vettoriale vuota | Il modello in uso non è stato indicizzato (punto 7) |
| L'assistente non vede gli strumenti | Percorso di `mcp.ts` non assoluto, o `bun` non nel `PATH` del client; `/mcp` in Claude Code mostra l'errore |
| La prima ricerca via MCP è lenta | Il modello si carica alla prima chiamata (pochi secondi), poi resta in memoria |

## Come funziona

| Passo | Dove | Note |
|---|---|---|
| Frammenti | `docs-italia build --bundle` → `chunks.jsonl` (`packages/retrieval`) | Una sezione per frammento, percorso dei titoli in testa, hash del contenuto |
| Embedding | `src/embed.ts` | `multilingual-e5-small` (384 dimensioni, quantizzato) con transformers.js su CPU: nessuna domanda esce dalla macchina. Interfaccia `Embedder` per cambiare modello o usare un servizio esterno |
| Indice | `src/db.ts` | `rag_chunk` (testo e full-text italiano), `rag_embedding` per hash e modello: una versione nuova ricalcola solo i frammenti cambiati. Un indice HNSW parziale per modello, così un modello nuovo si affianca al vecchio |
| Ricerca | `src/search.ts` | Vettori e full-text fusi con Reciprocal Rank Fusion; il full-text pesa 0,2 (`RAG_PESO_TESTO`) |
| Valutazione | `valuta.ts`, `domande.json` | 36 domande (31 in italiano, 5 in inglese) con le sezioni attese: recall@1, recall@5, MRR |
| MCP | `mcp.ts` | `search_docs`, `get_section`, `list_documents`; stdio |

Tempi su un Mac con Apple Silicon: indicizzazione dei 562 frammenti in circa 30 secondi, ricerca in 40–60 ms, caricamento del modello in 0,4 s (4 s la prima volta).

## Misure

Sei documenti, 562 frammenti, 36 domande.

| Modalità | recall@1 | recall@5 | MRR |
|---|---|---|---|
| Solo full-text | 33% | 64% | 0,46 |
| Solo vettori | 75% | 89% | 0,82 |
| Ibrida (peso del testo 0,2) | 67% | 89% | 0,76 |

Cosa ne esce:

- **Il full-text da solo non basta** per domande in linguaggio naturale. Con le parole in "e" non trova quasi nulla; con le parole in "o" trova troppo.
- **A pari peso l'ibrida peggiora i vettori** (MRR 0,64 contro 0,79, prima della correzione dei percorsi). Con peso 0,2 si avvicina e trova qualche sezione in più tra i primi cinque, ma resta sotto al primo posto.
- **Sui codici il vantaggio dell'ibrida non è ancora dimostrato.** Con `multilingual-e5-base`, per `OID 2.5.4.97` i vettori mettevano la sezione giusta al 7° posto e l'ibrida al 1°. Con `e5-small` e i percorsi corretti, vettori e ibrida danno lo stesso primo risultato per tutti i codici provati (`OID 2.5.4.97`, `REST_JWS_2021_POP`, `TLS_AES_256_GCM_SHA384`, `client_assertion_type`, `UNI EN ISO 9999`). L'insieme di prova vero (150–200 domande, 7.5) deve avere più domande di questo tipo per decidere il peso.
- **Domande in inglese**: i vettori le gestiscono bene (recall@5 100% su 5); il full-text italiano aggiunge rumore. Una via è riconoscere la lingua della domanda e ridurre il peso del testo.
- **`multilingual-e5-base` non migliora** su questo insieme (MRR 0,71 contro 0,79 a parità di condizioni), ed è tre volte più lento. Da riprovare con l'insieme completo, insieme a `bge-m3`.
- **Il percorso dei titoli conta.** Le pagine figlie nell'indice (`10.1 Request` sotto `10. Revocation Endpoint (logout)`) perdevano il titolo della pagina madre. Corretto in `packages/retrieval` (`pageAncestors`): i vettori sono passati da recall@5 83% a 89% e MRR da 0,79 a 0,82.

## Limiti

- E5 legge al massimo 512 token: i frammenti più lunghi (tabelle intere, fino a circa 1.600 token stimati) vengono troncati nell'embedding, ma restano interi nel testo restituito e nel full-text.
- Il conteggio dei token di `chunks.jsonl` è ancora una stima (4 caratteri per token).
- Una sola versione per documento, quella predefinita dell'inventario; nessun filtro per versione o tag.
- Gli embedding dei frammenti che non esistono più restano in `rag_embedding` (vanno ripuliti periodicamente).

## Verso la piattaforma

Per portarlo nell'istanza (fase 6):

1. tabelle `chunk` ed `embedding` in una migrazione del server, collegate a `version` e `build`;
2. indicizzazione nel worker dopo la pubblicazione di un pacchetto, solo per gli hash nuovi;
3. `search.ts` in `packages/retrieval`, condiviso da API, sito e MCP;
4. `mcp.ts` in `apps/mcp` con trasporto Streamable HTTP, `get_toc` e `list_versions` dai dati del server, limiti di frequenza;
5. servizio di embedding in container dietro un'interfaccia HTTP;
6. insieme di prova scritto con gli editori e valutazione in CI.
