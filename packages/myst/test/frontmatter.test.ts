/**
 * Frontmatter delle pagine (titolo, descrizione, slug, slug precedenti) e
 * redirect del documento (toc.json "redirects" e previous_slugs).
 */
import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFrontmatter, writeFrontmatter } from '../src/frontmatter.ts';
import { loadProject } from '../src/project.ts';
import { diskReader, resolveProject } from '../src/resolve.ts';
import { applyEdits, sourceBlocks } from '../src/serialize.ts';

function project(files: Record<string, string>, chapters: string[], redirects?: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'docs-italia-fm-'));
  writeFileSync(join(dir, 'document_settings.yml'), 'document:\n  name: Prova\n  description: Documento di prova\n  tags: [prova]\n  format: myst\n');
  writeFileSync(join(dir, 'toc.json'), JSON.stringify({ root: 'index.md', chapters: chapters.map((file) => ({ file })), ...(redirects ? { redirects } : {}) }));
  for (const [f, c] of Object.entries(files)) {
    mkdirSync(join(dir, f, '..'), { recursive: true });
    writeFileSync(join(dir, f), c);
  }
  const p = loadProject(dir);
  return resolveProject(p, diskReader(p));
}

test('lettura: campi noti, righe occupate, errori con messaggio', () => {
  const r = readFrontmatter('---\ntitle: "Uno: due"\ndescription: Breve.\nslug: uno-due\nprevious_slugs: [uno]\nkeywords: [a]\n---\n\n# Uno\n');
  assert.equal(r.lines, 7);
  assert.deepEqual(r.data, { title: 'Uno: due', description: 'Breve.', slug: 'uno-due', previous_slugs: ['uno'], keywords: ['a'] });
  assert.equal(readFrontmatter('# Senza\n').lines, 0);
  assert.match(readFrontmatter('---\nslug: Con Spazi\n---\n# x\n').problems[0]!.message, /slug/);
  assert.match(readFrontmatter('---\ntitle: [non chiuso\n---\n# x\n').problems[0]!.message, /non valido/);
});

test('scrittura: crea, aggiorna conservando commenti e campi sconosciuti, toglie', () => {
  const a = writeFrontmatter('# T\n\nTesto.\n', { title: 'T', slug: 't' });
  assert.equal(a, '---\ntitle: T\nslug: t\n---\n\n# T\n\nTesto.\n');
  const b = writeFrontmatter('---\n# nota\ntitle: T\nkeywords: [a, b]\n---\n# T\n', { description: 'D' });
  assert.equal(b, '---\n# nota\ntitle: T\nkeywords: [a, b]\ndescription: D\n---\n# T\n');
  assert.equal(writeFrontmatter(a, { title: undefined, slug: '' }), '# T\n\nTesto.\n');
});

test('risoluzione: il frontmatter non è contenuto; descrizione e titolo per i motori di ricerca', () => {
  const doc = project(
    {
      'index.md': '# Doc\n',
      'a.md': '---\ntitle: Titolo SEO\ndescription: Cosa trova chi apre la pagina.\nslug: a\n---\n\n# A\n\nTesto.\n',
      'b.md': '---\nslug: altro\n---\n# B\n',
    },
    ['a.md', 'b.md'],
  );
  const a = doc.pages[1]!;
  assert.equal(a.title, 'A');
  assert.equal(a.metaTitle, 'Titolo SEO');
  assert.equal(a.description, 'Cosa trova chi apre la pagina.');
  assert.deepEqual(a.tree.children!.map((n) => n.type), ['heading', 'paragraph']);
  assert.ok(doc.problems.some((p) => p.code === 'frontmatter-slug' && p.file === 'b.md'));
  assert.ok(!doc.problems.some((p) => p.file === 'a.md'));
});

test('redirect: toc.json e slug precedenti, catene risolte, pagine che tornano', () => {
  const doc = project(
    {
      'index.md': '# Doc\n',
      'cap/nuovo.md': '---\nslug: nuovo\nprevious_slugs: [medio, vecchio]\n---\n# Nuovo\n',
      'cap/altra.md': '# Altra\n',
    },
    ['cap/nuovo.md', 'cap/altra.md'],
    { 'cap/antico': 'cap/vecchio', 'cap/altra': 'cap/nuovo', 'tolta': 'index' },
  );
  assert.deepEqual(doc.redirects, { 'cap/antico': 'cap/nuovo', 'cap/medio': 'cap/nuovo', 'cap/vecchio': 'cap/nuovo', tolta: 'index' });
  assert.ok(doc.problems.some((p) => p.code === 'redirect-shadowed'));
  assert.ok(!doc.problems.some((p) => p.level === 'errore'));
});

test('redirect: destinazione inesistente e conflitti sono errori', () => {
  const doc = project(
    { 'index.md': '# Doc\n', 'a.md': '---\nprevious_slugs: [x]\n---\n# A\n' },
    ['a.md'],
    { y: 'non-esiste', x: 'index' },
  );
  assert.ok(doc.problems.some((p) => p.code === 'redirect-target'));
  assert.ok(doc.problems.some((p) => p.code === 'redirect-conflict'));
});

test('editor visuale: il frontmatter non è un blocco e resta intatto', () => {
  const src = '---\ntitle: T\nslug: t\n---\n\n# T\n\nUno.\n';
  const blocks = sourceBlocks(src);
  assert.deepEqual(blocks.map((b) => b.text), ['# T', 'Uno.']);
  assert.equal(applyEdits(src, blocks, [{ op: 'insert', after: -1, text: 'Prima.' }]), '---\ntitle: T\nslug: t\n---\n\nPrima.\n\n# T\n\nUno.\n');
  assert.equal(applyEdits(src, blocks, [{ op: 'delete', index: 1 }]), '---\ntitle: T\nslug: t\n---\n\n# T\n');
  const only = '---\ntitle: T\n---\n';
  assert.equal(applyEdits(only, sourceBlocks(only), [{ op: 'insert', after: -1, text: '# T' }]), '---\ntitle: T\n---\n\n# T\n');
});
