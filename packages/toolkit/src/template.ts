/**
 * Modello di documento: un documento MyST completo da cui partire, con indice,
 * capitoli, un sottocapitolo, avvisi, citazioni, elenchi, tabelle, una figura,
 * note, glossario e riferimenti incrociati. Ogni pagina spiega i costrutti che
 * usa, così il modello fa anche da guida, e ha il suo frontmatter (titolo,
 * descrizione, slug).
 *
 * I file sono nel codice e non in una cartella: l'app desktop è un bundle e
 * non contiene `examples/`. Lo usano lo studio desktop ("Nuovo documento") e
 * `docs-italia init --modello`.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export interface TemplateOptions {
  /** titolo del documento */
  name: string;
  /** descrizione breve, per l'elenco dei documenti e i motori di ricerca */
  description?: string;
}

/** Racchiude un valore YAML tra virgolette doppie. */
const yamlString = (s: string) => JSON.stringify(s.replace(/\s+/g, ' ').trim());

/** Frontmatter di una pagina: titolo e descrizione per i motori di ricerca, slug (= nome del file). */
const fm = (title: string, description: string, slug?: string) =>
  `---\ntitle: ${yamlString(title)}\ndescription: ${yamlString(description)}\n${slug ? `slug: ${slug}\n` : ''}---\n\n`;

export function templateFiles(opts: TemplateOptions): Record<string, string> {
  const name = opts.name.trim();
  const description = opts.description?.trim() || 'Descrizione breve del documento: di che cosa tratta e a chi è rivolto.';
  return {
    'document_settings.yml': `document:
  name: ${yamlString(name)}
  description: ${yamlString(description)}
  tags:
    - linee guida
  format: myst
  source: .
  languages: [it]
  downloads: [pdf, epub, html]
`,

    'toc.json': `${JSON.stringify(
      {
        root: 'index.md',
        caption: 'Indice dei contenuti',
        numbered: true,
        numfig: true,
        chapters: [
          { file: 'capitoli/introduzione.md' },
          { file: 'capitoli/scrivere-il-testo.md', children: [{ file: 'capitoli/avvisi-e-riquadri.md' }] },
          { file: 'capitoli/tabelle-e-figure.md' },
        ],
      },
      null,
      2,
    )}\n`,

    'index.md': `${fm(name, description)}# ${name}

:::{highlights}
${description}
:::

Questa è la pagina iniziale del documento. Presenta in poche righe che cosa contiene, a chi serve e come è organizzato. Il testo che segue viene dal **modello di Docs Italia**: sostituiscilo con il tuo, capitolo per capitolo.

:::{epigraph}
*«Scrivere chiaro è un servizio a chi legge.»*
:::

## Come è organizzato

Il documento ha tre capitoli. L'indice a sinistra si costruisce da solo, a partire dal file \`toc.json\`:

1. {ref}\`introduzione\` spiega lo scopo e a chi è rivolto il documento.
2. {ref}\`scrivere-il-testo\` mostra i costrutti per il testo: titoli, elenchi, citazioni, note. Ha un sottocapitolo, {ref}\`avvisi-e-riquadri\`.
3. {ref}\`tabelle-e-figure\` mostra come si inseriscono tabelle, immagini e riferimenti.

## Come si usa il modello

- Cambia titolo e descrizione nella scheda **Metadati** dello studio.
- Aggiungi un capitolo con **Nuovo capitolo**, oppure riordina i capitoli trascinandoli nell'indice.
- Prima di pubblicare, controlla la scheda **Problemi**: elenca link rotti, immagini mancanti e riferimenti sbagliati.
`,

    'capitoli/introduzione.md': `${fm('Introduzione', 'Scopo del documento, a chi è rivolto e i termini usati.', 'introduzione')}(introduzione)=
# Introduzione

Ogni file elencato in \`toc.json\` è un capitolo. Il titolo di primo livello (\`#\`) è il titolo del capitolo; i titoli di secondo livello (\`##\`) diventano sezioni numerate.

## Scopo del documento

Descrivi qui il problema che il documento affronta e il risultato che vuole ottenere. Un buon paragrafo introduttivo risponde a tre domande: *che cosa* stabilisce il documento, *perché* è stato scritto e *da quando* si applica.

Per esempio: queste linee guida indicano come le amministrazioni pubblicano i propri documenti tecnici, perché siano facili da trovare, da leggere e da riusare.[^norma]

[^norma]: Le note a piè di pagina si scrivono con \`[^nome]\` nel testo e una riga \`[^nome]: testo\` più in basso. Nel sito compaiono in fondo alla pagina, nel PDF in fondo alla pagina stampata.

## A chi è rivolto

Il documento si rivolge a:

- responsabili dei servizi digitali delle amministrazioni;
- redattori e redattrici di contenuti;
- fornitori che sviluppano servizi per conto delle amministrazioni.

## Termini usati

:::{glossary}
Documento
: Un insieme di pagine pubblicato su Docs Italia, con un indice e una o più versioni.

Versione
: Lo stato del documento in un momento preciso. Si può pubblicare una versione nuova senza togliere le precedenti.
:::

Nel testo un termine del glossario si richiama così: {term}\`Versione\`.
`,

    'capitoli/scrivere-il-testo.md': `${fm('Scrivere il testo', 'Esempi di enfasi, codice, elenchi, citazioni e link in un documento Docs Italia.', 'scrivere-il-testo')}(scrivere-il-testo)=
# Scrivere il testo

Questo capitolo raccoglie i costrutti più comuni per il testo.

## Enfasi e codice

Si può scrivere in **grassetto**, in *corsivo* e con \`codice in linea\`. Il grassetto va usato con misura: serve a far trovare le parole chiave, non a sottolineare intere frasi.

Un blocco di codice indica il linguaggio subito dopo i tre apici:

\`\`\`yaml
document:
  name: "Titolo del documento"
  format: myst
\`\`\`

## Elenchi

Un elenco puntato:

- primo elemento;
- secondo elemento, con un sotto-elenco:
  - primo sotto-elemento;
  - secondo sotto-elemento;
- terzo elemento.

Un elenco numerato, per i passaggi da seguire in ordine:

1. Apri il documento nello studio.
2. Modifica il testo e salva.
3. Crea una versione con un commit.

## Citazioni

Una citazione si scrive con \`>\` all'inizio della riga:

> Le pubbliche amministrazioni utilizzano le tecnologie dell'informazione e della comunicazione per la realizzazione dei propri obiettivi di efficienza, efficacia, economicità, imparzialità, trasparenza, semplificazione e partecipazione.
>
> — Codice dell'amministrazione digitale, articolo 12

Per mettere in risalto una frase breve si usa la direttiva \`pull-quote\`:

:::{pull-quote}
Un documento si scrive una volta e si legge mille volte.
:::

## Link

Un link a un sito esterno: [Developers Italia](https://developers.italia.it). Un link a un altro capitolo: [Tabelle e figure](tabelle-e-figure.md). Un link a una sezione di un capitolo: [A chi è rivolto](introduzione.md#a-chi-e-rivolto).
`,

    'capitoli/avvisi-e-riquadri.md': `${fm('Avvisi e riquadri', 'Note, suggerimenti, avvisi di attenzione e riquadri con testo suggerito.', 'avvisi-e-riquadri')}(avvisi-e-riquadri)=
# Avvisi e riquadri

Questo è un sottocapitolo: in \`toc.json\` sta fra i \`children\` del capitolo precedente, e nell'indice ha il numero 2.1.

## Avvisi

Gli avvisi si scrivono con le direttive MyST. Il tipo ne decide il colore e il titolo.

:::{note}
Una **nota** aggiunge un'informazione utile, ma non indispensabile.
:::

:::{tip}
Un **suggerimento** indica un modo più semplice o più rapido di fare qualcosa.
:::

:::{important}
Un avviso **importante** segnala un obbligo o una scadenza.
:::

:::{warning}
Un avviso di **attenzione** segnala un errore frequente o un rischio.
:::

## Riquadri con un titolo

Un avviso può avere un titolo scelto da chi scrive:

:::{admonition} Da ricordare
:class: tip

Le modifiche fatte nello studio restano bozze finché non le salvi nel file.
:::

Il riquadro **testo suggerito** propone un testo da copiare, per esempio in una pagina di un servizio:

:::{admonition} Testo suggerito
:class: testo-suggerito

Per richiedere il servizio servono un documento di identità valido e il codice fiscale. La domanda si presenta online, con SPID o CIE.
:::
`,

    'capitoli/tabelle-e-figure.md': `${fm('Tabelle e figure', 'Come inserire tabelle semplici e con didascalia, immagini e riferimenti incrociati.', 'tabelle-e-figure')}(tabelle-e-figure)=
# Tabelle e figure

## Tabella semplice

Una tabella Markdown: la prima riga è l'intestazione, i due punti nella riga di separazione allineano le colonne. Qui i numeri sono allineati a destra, per confrontarli meglio.

| Canale | Richieste nell'anno | Tempo medio di risposta (giorni) |
|:---|---:|---:|
| Sportello online | 12.480 | 3 |
| Sportello fisico | 4.215 | 7 |
| Posta elettronica certificata | 1.032 | 12 |

(tabella-scadenze)=
## Tabella con didascalia

Una tabella con didascalia e numero si scrive con la direttiva \`list-table\`: ogni riga è un elenco, ogni cella un elemento.

:::{list-table} Scadenze per l'adeguamento.
:header-rows: 1
:name: tab-scadenze

* - Attività
  - Chi la svolge
  - Entro
* - Pubblicazione del piano
  - Responsabile per la transizione al digitale
  - 31 marzo
* - Verifica dell'accessibilità
  - Redazione del sito
  - 30 giugno
* - Dichiarazione di accessibilità
  - Responsabile per la transizione al digitale
  - 23 settembre
:::

La {numref}\`tab-scadenze\` riassume le scadenze dell'anno.

## Figure

Un'immagine con didascalia, testo alternativo e numero:

:::{figure} ../images/flusso.svg
:alt: Schema in tre passaggi: scrittura nello studio, revisione con un commit, pubblicazione su Docs Italia
:align: center
:name: fig-flusso

Dalla scrittura alla pubblicazione.
:::

La {numref}\`fig-flusso\` mostra i tre passaggi. Il testo alternativo (\`:alt:\`) descrive l'immagine a chi non la vede: scrivilo sempre.

## Riferimenti incrociati

Un'etichetta come \`(tabella-scadenze)=\` sopra un titolo permette di richiamare la sezione da qualunque pagina: {ref}\`tabella-scadenze\`. Il numero di una tabella o di una figura si richiama con \`{numref}\`, come nei paragrafi precedenti. Se il titolo o la numerazione cambiano, i riferimenti si aggiornano da soli.
`,

    'images/flusso.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="200" viewBox="0 0 720 200" role="img" aria-labelledby="t">
  <title id="t">Scrittura, revisione, pubblicazione</title>
  <defs>
    <marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L10 5L0 10z" fill="#5d7083"/></marker>
  </defs>
  <style>text{font-family:'Titillium Web',system-ui,sans-serif;fill:#fff;font-size:20px;font-weight:600;text-anchor:middle}.s{font-size:14px;font-weight:400}</style>
  <rect x="20" y="50" width="180" height="100" rx="10" fill="#0066cc"/>
  <text x="110" y="95">Scrittura</text><text class="s" x="110" y="120">nello studio</text>
  <rect x="270" y="50" width="180" height="100" rx="10" fill="#004d99"/>
  <text x="360" y="95">Revisione</text><text class="s" x="360" y="120">commit e pull request</text>
  <rect x="520" y="50" width="180" height="100" rx="10" fill="#008055"/>
  <text x="610" y="95">Pubblicazione</text><text class="s" x="610" y="120">su Docs Italia</text>
  <path d="M205 100H262" stroke="#5d7083" stroke-width="3" marker-end="url(#a)"/>
  <path d="M455 100H512" stroke="#5d7083" stroke-width="3" marker-end="url(#a)"/>
</svg>
`,

    'README.md': `# ${name}

${description}

Documento in formato [MyST](https://mystmd.org) per [Docs Italia](https://docs.italia.it), creato dal modello dello studio.

- \`document_settings.yml\`: titolo, descrizione, etichette, formati scaricabili.
- \`toc.json\`: l'indice, cioè l'ordine dei capitoli.
- \`index.md\` e \`capitoli/\`: il testo.
- \`images/\`: le immagini.

Si modifica con lo studio di Docs Italia (app desktop, oppure \`docs-italia studio\`). Per controllarlo e generarlo dal terminale: \`docs-italia check\` e \`docs-italia build\`.
`,

    '.gitignore': 'node_modules/\ndist/\n.docs-italia/\n',
  };
}

/**
 * Scrive il modello in `dir`. La cartella deve essere nuova o vuota: il
 * modello non sovrascrive mai un documento esistente.
 */
export function writeTemplate(dir: string, opts: TemplateOptions): string[] {
  if (!opts.name?.trim()) throw new Error('serve un titolo');
  if (existsSync(dir) && readdirSync(dir).length > 0) throw new Error(`la cartella ${dir} esiste già e non è vuota`);
  const files = templateFiles(opts);
  for (const [rel, content] of Object.entries(files)) {
    const full = join(dir, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
  return Object.keys(files);
}
