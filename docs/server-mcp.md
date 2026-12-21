# Usare il server MCP

Guida per chi collega un assistente o un agente ai documenti di Docs Italia, e per chi amministra l'istanza e deve metterlo in produzione e provarlo.

Il server MCP (Model Context Protocol) permette a un assistente (Claude, Copilot in VS Code, Cursor, un agente scritto in proprio) di **cercare e leggere i documenti pubblicati**, citando sempre il passaggio e l'URL da cui proviene. Non genera risposte: restituisce testo dei documenti, e la risposta la scrive l'assistente.

## In breve

| Istanza | Indirizzo del server MCP |
|---|---|
| Produzione | `https://docs-italia.developers.italia.it/mcp` |
| Test | `https://docs-italia-test.developers.italia.it/mcp` |
| Locale | `http://127.0.0.1:8080/mcp` |

- Trasporto **Streamable HTTP**, senza registrazione né chiavi.
- L'indirizzo è **senza barra finale**: `…/mcp/` finisce sul sito e risponde 404.
- Lettura pubblica con un limite di richieste per indirizzo (60 al minuto, predefinito).

## Collegare un assistente

### Claude Code

```sh
claude mcp add --transport http docs-italia https://docs-italia.developers.italia.it/mcp
```

Poi, in una sessione, `/mcp` mostra il server e i suoi strumenti. Per toglierlo: `claude mcp remove docs-italia`.

### Claude (app desktop e claude.ai)

Nelle impostazioni, sezione dei connettori, aggiungere un connettore personalizzato (*Add custom connector*): nome `Docs Italia`, URL `https://docs-italia.developers.italia.it/mcp`, nessuna autenticazione. I connettori personalizzati dipendono dal piano dell'account. Serve un indirizzo pubblico in HTTPS: l'istanza locale non si collega da qui.

In questo caso le richieste partono dai server di Anthropic, non dal computer di chi usa Claude: vedi [Limiti noti](#limiti-noti).

### VS Code (Copilot)

In `.vscode/mcp.json` del progetto, o nella configurazione utente:

```json
{
  "servers": {
    "docs-italia": { "type": "http", "url": "https://docs-italia.developers.italia.it/mcp" }
  }
}
```

### Cursor

In `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "docs-italia": { "url": "https://docs-italia.developers.italia.it/mcp" }
  }
}
```

### MCP Inspector (per provare a mano)

```sh
npx @modelcontextprotocol/inspector
```

Nell'interfaccia: trasporto **Streamable HTTP**, URL del server, **Connect**. Le schede **Tools** e **Resources** permettono di chiamare ogni strumento e leggere le pagine.

## Cosa può fare l'assistente

| Strumento | A cosa serve | Esempio di argomenti |
|---|---|---|
| `search_docs` | Trovare i passaggi pertinenti a una domanda | `{"query": "domicilio digitale delle persone fisiche"}` |
| `get_section` | Leggere per intero una sezione o una pagina, in Markdown | `{"url": "<URL restituito da search_docs>"}` |
| `get_toc` | Indice di un documento, con gli URL delle pagine | `{"document": "codice-amministrazione-digitale-docs", "sections": true}` |
| `list_documents` | Catalogo, con filtri per testo, tag e publisher | `{"publisher": "italia"}` |
| `list_versions` | Versioni pubblicate di un documento e quale è la predefinita | `{"document": "design-linee-guida-docs"}` |

Ogni pagina pubblicata è anche una **risorsa** `docsitalia://{publisher}/{progetto}/{documento}/{lingua}/{versione}/{pagina}`, da allegare alla conversazione nei client che lo permettono.

Cosa aspettarsi dai risultati:

- ogni passaggio porta **documento, versione e URL** (`Fonte: …`), con il numero vero della versione e non l'alias `stabile`, perché la citazione resti valida;
- di norma si cerca nella **versione predefinita** di ogni documento; un'altra versione si chiede con `document` e `version`, e il risultato dice che non è la predefinita;
- il testo di `get_section` è Markdown, con link, immagini e rimandi che puntano al sito;
- le versioni ritirate dalla dashboard non si leggono.

Domande di esempio, da fare all'assistente una volta collegato:

- "Secondo Docs Italia, cosa dice il CAD sull'indice dei domicili digitali delle persone fisiche? Cita le fonti."
- "Quali contenuti minimi deve avere il sito di una pubblica amministrazione, secondo le linee guida di design?"
- "Elenca i documenti pubblicati da teamdigitale su Docs Italia."
- "Mostrami l'indice del Piano triennale e riassumi il capitolo sui servizi."

**La ricerca è per parole, in italiano.** Funziona con domande scritte per esteso, ma non con domande in inglese su documenti italiani: le istruzioni del server chiedono all'assistente di cercare con termini italiani, e di solito lo fa. La ricerca semantica arriverà in seguito, dietro lo stesso `search_docs`.

## Mettere in produzione

Il server MCP fa parte del server dell'istanza: non c'è un servizio in più da installare. Il chart manda `/mcp` al server.

1. **Test**: il push su `main` pubblica immagine e chart e aggiorna `docs-italia-test`. Fare lì le [prove](#provarlo-dopo-il-deploy) prima della produzione.
2. **Produzione**: un tag `vX.Y.Z` (dopo `v0.2.0`) aggiorna `docs-italia` e crea la release GitHub.
3. **Indirizzo del client** (`config.trustProxy`): dal chart 0.3.1 è `"1"` di serie e arriva con il deploy della CI, che riparte dai valori predefiniti del chart (`--reset-then-reuse-values`). Il server prende l'ultima voce di `X-Forwarded-For`, quella aggiunta da ingress-nginx: le voci precedenti le sceglie il client e non contano. Senza, il server vede solo l'indirizzo dell'ingress e il limite di 60 richieste al minuto vale **per tutti i client insieme**. Fa eccezione un `trustProxy: ""` scritto nei values dell'ambiente in `teamdigitale/k8s-configuration`, che prevale: se dopo il deploy il 429 colpisce tutti insieme, la causa è quella.
4. **Facoltativo**, nella stessa mappa `config.env`:

   | Variabile | Effetto |
   |---|---|
   | `MCP_RATE_LIMIT: "300"` | Richieste al minuto per indirizzo (predefinito 60). Il limite è in memoria, per replica del server |
   | `MCP: "0"` | Spegne il server MCP: `/mcp` risponde 404 |

## Provarlo dopo il deploy

Con l'URL dell'istanza in una variabile:

```sh
MCP=https://docs-italia.developers.italia.it/mcp
```

**1. Dashboard.** In **Stato dei collegamenti**, gruppo **Server MCP**, il controllo "Ricerca di prova" deve essere verde, con "…/mcp risponde; ricerca di "documento": 3 risultati". Il controllo chiama il server dall'interno: se è verde ma i passi seguenti falliscono, il problema è nell'ingress.

**2. Il server risponde dall'esterno.**

```sh
curl -s "$MCP" \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl","version":"0"}}}'
```

Atteso: JSON con `"serverInfo":{"name":"docs-italia",…}` e le istruzioni del server.

**3. Ricerca.**

```sh
curl -s "$MCP" \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"search_docs","arguments":{"query":"domicilio digitale delle persone fisiche","limit":3}}}'
```

Atteso: tre passaggi, ciascuno con `Documento: …`, `versione: …` e `Fonte: https://docs-italia.developers.italia.it/…`. **Controllare che gli URL siano quelli della produzione** e che aprendoli si arrivi alla sezione giusta (vengono da `SITE_URL`).

**4. Lettura di una sezione.** Copiare un URL `Fonte` dal passo 3 e chiamare `get_section`:

```sh
curl -s "$MCP" \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"get_section","arguments":{"url":"<URL>"}}}'
```

Atteso: titolo, documento, versione, fonte e il testo in Markdown; i link nel testo iniziano con l'indirizzo del sito. Questo passo legge i file dei pacchetti dall'archivio: se la ricerca funziona e questo no, guardare il log del server.

**5. Con un assistente vero.** Collegare Claude Code (o l'Inspector) come sopra e fare due o tre delle domande di esempio. Da verificare: l'assistente usa gli strumenti da solo, cita le fonti, gli URL si aprono.

**6. Errori attesi.**

| Prova | Risposta attesa |
|---|---|
| `curl -s -o /dev/null -w '%{http_code}' "$MCP"` (GET) | `405` |
| POST senza `accept: application/json, text/event-stream` | `406` |
| Più di 60 richieste in un minuto dallo stesso indirizzo | `429` con `Retry-After: 60` |
| `get_toc` con `{"document": "non-esiste"}` | Risultato con `isError: true` e "Documento non trovato" |

Con `trustProxy` attivo, il 429 deve colpire solo l'indirizzo che ha superato il limite: da un'altra rete le richieste passano.

## Limiti noti

- **Connettori di claude.ai e dell'app Claude**: le richieste arrivano dai server di Anthropic, quindi molti utenti condividono pochi indirizzi e possono raggiungere insieme il limite per indirizzo. Se nelle prove compaiono 429 da Claude, alzare `MCP_RATE_LIMIT`. Claude Code, VS Code e Cursor chiamano invece dal computer di chi li usa.
- **Limite per replica**: il contatore è in memoria; con più repliche del server il limite effettivo si moltiplica.
- **Solo ricerca per parole**: niente sinonimi né domande in altre lingue finché non arriva la ricerca semantica.
- **Elenco delle risorse**: comprende le pagine delle versioni predefinite di tutti i documenti (qualche migliaio di voci) e si tiene in cache per cinque minuti; alcuni client lo caricano lentamente. Gli strumenti non ne dipendono.
- **Nessun registro delle domande**: il server non salva cosa viene cercato. Per capire come viene usato, per ora, ci sono solo i log dell'ingress.

## Problemi frequenti

| Sintomo | Causa probabile |
|---|---|
| 404 su `/mcp` | Chart senza la regola dell'Ingress per `/mcp` (versione precedente), oppure `MCP=0` |
| 404 su `/mcp/` | Barra finale: l'indirizzo è `/mcp` |
| 406 | Il client non manda `Accept: application/json, text/event-stream` |
| 429 a tutti i client insieme | `trustProxy` non attivo: ogni richiesta sembra venire dall'ingress |
| Ricerca vuota per domande in inglese | Ricerca per parole in italiano: riformulare in italiano |
| URL nei risultati con l'indirizzo sbagliato | `SITE_URL`/`PUBLIC_URL` del server (nel chart viene da `publicUrl` o dall'host dell'Ingress) |
| `get_section` dice "Pagina non disponibile" | File del pacchetto assente dall'archivio: ricostruire la versione dalla scheda del documento in dashboard |

Dettagli tecnici: [`apps/mcp/README.md`](../apps/mcp/README.md) e la sezione 7.4 del piano (`todo.md`).
