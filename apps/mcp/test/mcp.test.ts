/**
 * Parti del server MCP che non richiedono il database: sezioni e Markdown
 * dall'AST, indirizzi delle pagine. Gli strumenti si provano sul server vero
 * in apps/server/test/server.test.ts.
 */
import { describe, expect, test } from 'bun:test';
import type { GenericNode } from '@docs-italia/schema';
import { pageUrl, parseLocation, resourceUri, versionBase } from '../src/catalog.ts';
import { sliceSection, toMarkdown, type LinkContext } from '../src/markdown.ts';

const t = (value: string): GenericNode => ({ type: 'text', value });
const h = (depth: number, anchor: string, title: string): GenericNode => ({ type: 'heading', depth, anchor, children: [t(title)] });
const p = (...children: GenericNode[]): GenericNode => ({ type: 'paragraph', children });

// come capitoli/costrutti.json dell'esempio: etichette "(nome)=" prima dei titoli
const tree: GenericNode = {
  type: 'root',
  children: [
    { type: 'mystTarget', label: 'costrutti' },
    h(1, 'avvisi-e-figure', 'Avvisi e figure'),
    p(t('Introduzione al capitolo.')),
    h(2, 'avvisi', 'Avvisi'),
    p(t('Vedi '), { type: 'link', url: 'introduzione.md#come-si-legge', internal: { page: 'capitoli/introduzione', anchor: 'come-si-legge' }, children: [t('come si legge')] }, t('.')),
    p(t('Con una nota.'), { type: 'footnoteReference', identifier: 'n1', label: 'n1' }),
    { type: 'mystTarget', label: 'figura-schema' },
    h(2, 'figure', 'Figure'),
    { type: 'image', url: '../images/schema.svg', alt: 'Schema', asset: 'images/schema.svg' },
    p(t('La '), { type: 'crossReference', kind: 'numref', label: 'fig-schema', resolved: { page: 'capitoli/costrutti', anchor: 'fig-schema', text: 'Figura 2.1' } }, t(' mostra il flusso.')),
    h(3, 'dettagli', 'Dettagli'),
    p(t('Più in fondo.')),
    h(2, 'altro', 'Altro'),
    p(t('Fine.')),
  ],
};
const footnotes: GenericNode[] = [
  { type: 'footnoteDefinition', identifier: 'n1', label: 'n1', children: [p(t('Testo della nota.'))] },
  { type: 'footnoteDefinition', identifier: 'n2', label: 'n2', children: [p(t('Nota di un\'altra sezione.'))] },
];

const base = 'https://docs.example.test/esempio/prova/documento/it/1.0/';
const ctx: LinkContext = { hrefFor: (page, anchor) => pageUrl(base, 'index', page, anchor), assetHref: (path) => `${base}_assets/${path}` };
const titles = (blocks: GenericNode[]) => blocks.filter((b) => b.type === 'heading').map((b) => b.anchor);

describe('sezioni', () => {
  test('dal titolo fino al titolo successivo dello stesso livello, con le sottosezioni', () => {
    const s = sliceSection(tree, 'figure', { subsections: true, pageTitle: 'Avvisi e figure' })!;
    expect(s.title).toBe('Figure');
    expect(titles(s.blocks)).toEqual(['figure', 'dettagli']);
  });

  test('senza sottosezioni si ferma al primo titolo', () => {
    expect(titles(sliceSection(tree, 'figure', { subsections: false, pageTitle: '' })!.blocks)).toEqual(['figure']);
  });

  test('l\'etichetta finale appartiene alla sezione successiva', () => {
    const s = sliceSection(tree, 'avvisi', { subsections: true, pageTitle: '' })!;
    expect(s.blocks.some((b) => b.type === 'mystTarget')).toBe(false);
  });

  test('etichetta "(nome)=" prima di un titolo, o di un blocco dentro la sezione', () => {
    expect(sliceSection(tree, 'figura-schema', { subsections: true, pageTitle: '' })!.anchor).toBe('figure');
    expect(sliceSection(tree, 'costrutti', { subsections: false, pageTitle: '' })!.anchor).toBe('avvisi-e-figure');
  });

  test('senza ancora tutta la pagina; ancora inesistente: null', () => {
    expect(sliceSection(tree, undefined, { pageTitle: 'Pagina' })!.blocks.length).toBe(tree.children!.length);
    expect(sliceSection(tree, 'non-esiste', { pageTitle: '' })).toBeNull();
  });
});

describe('Markdown', () => {
  test('link interni, immagini e rimandi diventano URL del sito', () => {
    const md = toMarkdown(sliceSection(tree, 'avvisi-e-figure', { subsections: true, pageTitle: '' })!.blocks, footnotes, ctx);
    expect(md).toContain(`[come si legge](${base}capitoli/introduzione.html#come-si-legge)`);
    expect(md).toContain(`![Schema](${base}_assets/images/schema.svg)`);
    expect(md).toContain(`[Figura 2.1](${base}capitoli/costrutti.html#fig-schema)`);
    expect(md).not.toContain('(figura-schema)=');
    expect(md).not.toContain('.md');
  });

  test('in fondo solo le note citate nella sezione', () => {
    const md = toMarkdown(sliceSection(tree, 'avvisi', { subsections: true, pageTitle: '' })!.blocks, footnotes, ctx);
    expect(md).toContain('Testo della nota.');
    expect(md).not.toContain('Nota di un\'altra sezione.');
  });
});

describe('indirizzi', () => {
  test('URL del sito: pagina, radice, ancora, alias; l\'host non conta', () => {
    expect(parseLocation('https://docs.italia.it/agid/prog/doc/it/2.0/capitoli/uno.html#sezione')).toEqual({
      publisher: 'agid', project: 'prog', document: 'doc', language: 'it', version: '2.0', page: 'capitoli/uno.html', anchor: 'sezione',
    });
    expect(parseLocation('http://altro.host/agid/prog/doc/it/stabile/')).toMatchObject({ version: 'stabile', page: '' });
    expect(parseLocation('/agid/prog/doc/it/bozza/pagina.html')).toMatchObject({ page: 'pagina.html', anchor: undefined });
    expect(parseLocation('https://docs.italia.it/agid/prog/')).toBeNull();
  });

  test('docsitalia:// e ritorno', () => {
    const doc = { publisher: 'agid', project: 'prog', document: 'doc', language: 'it' };
    const uri = resourceUri(doc, '1.0', 'capitoli/uno');
    expect(uri).toBe('docsitalia://agid/prog/doc/it/1.0/capitoli/uno');
    expect(parseLocation(uri)).toMatchObject({ ...doc, version: '1.0', page: 'capitoli/uno' });
  });

  test('URL come sul sito: la prima pagina è la radice', () => {
    const b = versionBase('https://docs.example.test/', { publisher: 'agid', project: 'prog', document: 'doc', language: 'it' }, 'v 1');
    expect(b).toBe('https://docs.example.test/agid/prog/doc/it/v%201/');
    expect(pageUrl(b, 'index', 'index')).toBe(b);
    expect(pageUrl(b, 'index', 'capitoli/uno', 'a')).toBe(`${b}capitoli/uno.html#a`);
  });
});
