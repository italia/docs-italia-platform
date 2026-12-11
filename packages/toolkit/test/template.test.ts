/**
 * Modello di documento: supera i controlli, usa i costrutti che promette e
 * non sovrascrive mai una cartella esistente.
 */
import { afterAll, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { check, loadProject } from '@docs-italia/myst';
import { templateFiles, writeTemplate } from '../src/template.ts';

const tmp = mkdtempSync(join(tmpdir(), 'docs-italia-modello-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe('modello di documento', () => {
  test('supera i controlli, con titoli e descrizioni qualunque', () => {
    const dir = join(tmp, 'doc');
    writeTemplate(dir, { name: 'Titolo con "virgolette": e due punti', description: 'Riga uno\nriga due' });
    expect(check(dir)).toEqual([]);
    const p = loadProject(dir);
    expect(p.settings.name).toBe('Titolo con "virgolette": e due punti');
    expect(p.settings.description).toBe('Riga uno riga due');
    expect(parse(readFileSync(join(dir, 'document_settings.yml'), 'utf8')).document.format).toBe('myst');
  });

  test('contiene indice, sottocapitolo e i costrutti di esempio', () => {
    const files = templateFiles({ name: 'Prova' });
    const toc = JSON.parse(files['toc.json']);
    expect(toc.chapters).toHaveLength(3);
    expect(toc.chapters[1].children).toHaveLength(1);
    const all = Object.values(files).join('\n');
    for (const piece of ['{highlights}', '{epigraph}', '{pull-quote}', '\n> ', '{glossary}', '{note}', '{tip}', '{important}', '{warning}', 'testo-suggerito', '{list-table}', '{figure}', '{numref}', '{ref}', '{term}', '[^norma]', '|:---|', '```yaml']) {
      expect(all).toContain(piece);
    }
  });

  test('non sovrascrive una cartella con dei file', () => {
    const dir = join(tmp, 'pieno');
    mkdirSync(dir);
    writeFileSync(join(dir, 'index.md'), '# Mio\n');
    expect(() => writeTemplate(dir, { name: 'X' })).toThrow('non è vuota');
    expect(readFileSync(join(dir, 'index.md'), 'utf8')).toBe('# Mio\n');
    expect(() => writeTemplate(join(tmp, 'senza-titolo'), { name: ' ' })).toThrow('titolo');
  });
});
