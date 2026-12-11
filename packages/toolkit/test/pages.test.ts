/**
 * Scheda "Pagina": titolo, descrizione e rinomina con redirect, indice e link
 * aggiornati. Lavora su una copia del modello di documento.
 */
import { afterAll, describe, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { check, readFrontmatter } from '@docs-italia/myst';
import { build } from '../src/build.ts';
import { PageError, pageMeta, rewriteLinks, updatePage, type PageDrafts } from '../src/pages.ts';
import { writeTemplate } from '../src/template.ts';

const tmp = mkdtempSync(join(tmpdir(), 'docs-italia-pagine-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
const dir = join(tmp, 'doc');
writeTemplate(dir, { name: 'Documento di prova' });
const read = (f: string) => readFileSync(join(dir, f), 'utf8');
const toc = () => JSON.parse(read('toc.json'));
const disk = (f: string) => readFileSync(join(dir, f), 'utf8');

describe('link al file rinominato', () => {
  test('relativi, con ancora, senza .md, definizioni; il resto resta', () => {
    const src = [
      '[a](tabelle.md) [b](tabelle.md#figure) [c](./tabelle) [d](<tabelle.md>)',
      '[e](altro.md) [f](https://x.it/tabelle.md) [g](#tabelle)',
      '[rif]: tabelle.md#sezione',
    ].join('\n');
    expect(rewriteLinks(src, 'capitoli/x.md', 'capitoli/tabelle.md', 'capitoli/nuovo.md')).toBe(
      ['[a](nuovo.md) [b](nuovo.md#figure) [c](nuovo) [d](<nuovo.md>)', '[e](altro.md) [f](https://x.it/tabelle.md) [g](#tabelle)', '[rif]: nuovo.md#sezione'].join('\n'),
    );
    expect(rewriteLinks('[x](capitoli/tabelle.md#a)', 'index.md', 'capitoli/tabelle.md', 'capitoli/nuovo.md')).toBe('[x](capitoli/nuovo.md#a)');
  });
});

describe('scheda Pagina', () => {
  test('dati della pagina', () => {
    const m = pageMeta(dir, 'capitoli/tabelle-e-figure.md', read);
    expect(m).toMatchObject({ slug: 'capitoli/tabelle-e-figure', dir: 'capitoli/', base: 'tabelle-e-figure', isRoot: false, title: 'Tabelle e figure', previousSlugs: [], redirectsHere: [] });
    expect(m.description.length).toBeGreaterThan(0);
  });

  test('titolo e descrizione: riga # e frontmatter', () => {
    const r = updatePage(dir, { path: 'capitoli/introduzione.md', title: 'Premessa', description: '  Perché esiste   questo documento. ' });
    expect(r).toMatchObject({ path: 'capitoli/introduzione.md', renamed: false });
    const src = disk('capitoli/introduzione.md');
    expect(src).toContain('\n# Premessa\n');
    expect(readFrontmatter(src).data).toMatchObject({ title: 'Premessa', description: 'Perché esiste questo documento.', slug: 'introduzione' });
    expect(src).toContain('(introduzione)=\n# Premessa');
  });

  test('rinomina: file, indice, slug precedenti, redirect, link nelle altre pagine e nelle bozze', () => {
    const drafts = new Map([['capitoli/scrivere-il-testo.md', 'Bozza con [link](tabelle-e-figure.md#figure).\n']]);
    const store: PageDrafts = { has: (f) => drafts.has(f), list: () => [...drafts].map(([path, content]) => ({ path, content })), update: (f, c) => void drafts.set(f, c) };
    const r = updatePage(dir, { path: 'capitoli/tabelle-e-figure.md', slug: 'tabelle' }, store);
    expect(r).toMatchObject({ path: 'capitoli/tabelle.md', slug: 'capitoli/tabelle', renamed: true, linksUpdated: ['capitoli/scrivere-il-testo.md'] });
    expect(existsSync(join(dir, 'capitoli/tabelle-e-figure.md'))).toBe(false);
    expect(readFrontmatter(disk('capitoli/tabelle.md')).data).toMatchObject({ slug: 'tabelle', previous_slugs: ['tabelle-e-figure'] });
    expect(toc().chapters[2].file).toBe('capitoli/tabelle.md');
    expect(toc().redirects).toEqual({ 'capitoli/tabelle-e-figure': 'capitoli/tabelle' });
    expect(disk('capitoli/scrivere-il-testo.md')).toContain('[Tabelle e figure](tabelle.md)');
    expect(drafts.get('capitoli/scrivere-il-testo.md')).toBe('Bozza con [link](tabelle.md#figure).\n');
    expect(check(dir).filter((p) => p.level === 'errore')).toEqual([]);
  });

  test('seconda rinomina: niente catene, tutti gli indirizzi vecchi portano alla pagina', () => {
    updatePage(dir, { path: 'capitoli/tabelle.md', slug: 'tabelle-figure-e-rimandi' });
    expect(toc().redirects).toEqual({ 'capitoli/tabelle': 'capitoli/tabelle-figure-e-rimandi', 'capitoli/tabelle-e-figure': 'capitoli/tabelle-figure-e-rimandi' });
    expect(readFrontmatter(disk('capitoli/tabelle-figure-e-rimandi.md')).data.previous_slugs).toEqual(['tabelle', 'tabelle-e-figure']);
    const m = pageMeta(dir, 'capitoli/tabelle-figure-e-rimandi.md', read);
    expect(m.redirectsHere.sort()).toEqual(['capitoli/tabelle', 'capitoli/tabelle-e-figure']);
  });

  test('tornare a un nome usato: il suo redirect sparisce', () => {
    updatePage(dir, { path: 'capitoli/tabelle-figure-e-rimandi.md', slug: 'tabelle-e-figure' });
    expect(toc().redirects).toEqual({ 'capitoli/tabelle': 'capitoli/tabelle-e-figure', 'capitoli/tabelle-figure-e-rimandi': 'capitoli/tabelle-e-figure' });
    expect(readFrontmatter(disk('capitoli/tabelle-e-figure.md')).data.previous_slugs).toEqual(['tabelle-figure-e-rimandi', 'tabelle']);
    expect(check(dir)).toEqual([]);
  });

  test('rifiuti', () => {
    const err = (fn: () => unknown) => {
      try {
        fn();
      } catch (e) {
        return e as PageError;
      }
      throw new Error('nessun errore');
    };
    expect(err(() => updatePage(dir, { path: 'index.md', slug: 'home' })).message).toContain('pagina iniziale');
    expect(err(() => updatePage(dir, { path: 'capitoli/introduzione.md', slug: 'Con Spazi' })).status).toBe(400);
    expect(err(() => updatePage(dir, { path: 'capitoli/introduzione.md', slug: 'pagina-singola' })).message).toContain('riservato');
    expect(err(() => updatePage(dir, { path: 'capitoli/introduzione.md', slug: 'avvisi-e-riquadri' })).status).toBe(409);
    const withDraft: PageDrafts = { has: () => true, list: () => [], update: () => {} };
    expect(err(() => updatePage(dir, { path: 'capitoli/introduzione.md', title: 'X' }, withDraft)).status).toBe(409);
    expect(err(() => updatePage(dir, { path: 'capitoli/introduzione.md', title: '  ' })).status).toBe(400);
  });

  test('build: descrizione per pagina, redirect nel pacchetto e nel sito statico', async () => {
    const r = await build(dir, { html: true, bundle: true, pdf: false, epub: false, zip: false });
    const html = readFileSync(join(dir, 'dist/html/capitoli/introduzione.html'), 'utf8');
    expect(html).toContain('<meta name="description" content="Perché esiste questo documento." />');
    expect(html).toContain('<title>Premessa — Documento di prova</title>');
    const stub = readFileSync(join(dir, 'dist/html/capitoli/tabelle.html'), 'utf8');
    expect(stub).toContain('url=tabelle-e-figure.html');
    const bundleToc = JSON.parse(readFileSync(join(r.outputs.bundle!, 'toc.json'), 'utf8'));
    expect(bundleToc.redirects).toEqual({ 'capitoli/tabelle': 'capitoli/tabelle-e-figure', 'capitoli/tabelle-figure-e-rimandi': 'capitoli/tabelle-e-figure' });
    expect(bundleToc.pages.find((p: { slug: string }) => p.slug === 'capitoli/introduzione').description).toBe('Perché esiste questo documento.');
  });
});
