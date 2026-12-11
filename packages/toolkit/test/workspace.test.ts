/**
 * Studio desktop (`startWorkspace`): più documenti sotto /d/<id>, nessun file
 * dello studio nelle cartelle dei documenti, protezioni del server locale.
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseCloneUrl } from '@docs-italia/forge';
import { check } from '@docs-italia/myst';
import { startWorkspace, type WorkspaceServer } from '../src/workspace.ts';

const example = join(import.meta.dir, '..', '..', '..', 'examples', 'esempio-myst');
const H = { 'content-type': 'application/json', 'x-docs-italia': '1' };

let tmp: string;
let doc: string;
let w: WorkspaceServer;
let id: string;

const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.org', ...args], { cwd, stdio: 'pipe' }).toString();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Res = { status: number; body: any };
const get = async (path: string): Promise<Res> => {
  const r = await fetch(w.url + path.replace(/^\//, ''));
  return { status: r.status, body: await r.json().catch(() => null) };
};
const send = async (method: string, path: string, body?: unknown, headers: Record<string, string> = H): Promise<Res> => {
  const r = await fetch(w.url + path.replace(/^\//, ''), { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null) };
};

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'docs-italia-ws-'));
  doc = join(tmp, 'documento');
  cpSync(example, doc, { recursive: true, filter: (src) => !/(node_modules|dist|\.docs-italia|\.DS_Store)$/.test(src) });
  git(doc, 'init', '-q', '-b', 'main');
  git(doc, 'add', '-A');
  git(doc, 'commit', '-qm', 'inizio');
  w = await startWorkspace({ port: 0, dataDir: join(tmp, 'dati') });
});

afterAll(async () => {
  await w?.close();
  rmSync(tmp, { recursive: true, force: true });
});

describe('studio desktop', () => {
  test('elenco vuoto e Git disponibile', async () => {
    const r = await get('/api/workspace');
    expect(r.status).toBe(200);
    expect(r.body.mode).toBe('workspace');
    expect(r.body.desktop).toBe(false);
    expect(r.body.git.available).toBe(true);
    expect(r.body.documents).toEqual([]);
  });

  test('aggiunge una cartella che è un documento', async () => {
    const r = await send('POST', '/api/workspace/documents', { path: doc });
    expect(r.status).toBe(200);
    expect(r.body.ok).toBe(true);
    expect(r.body.git).toMatchObject({ isRepo: true, branch: 'main' });
    id = r.body.id;
    expect(id).toMatch(/^[0-9a-f]{12}$/);
    // aggiungerla due volte non la duplica
    await send('POST', '/api/workspace/documents', { path: doc + '/' });
    expect((await get('/api/workspace')).body.documents).toHaveLength(1);
  });

  test('rifiuta una cartella che non è un documento', async () => {
    const r = await send('POST', '/api/workspace/documents', { path: tmp });
    expect(r.status).toBe(400);
    expect(r.body.error).toContain('document_settings.yml');
  });

  test('serve lo studio del documento sotto /d/<id>, con i file sotto lo stesso prefisso', async () => {
    const p = await get(`/d/${id}/api/project`);
    expect(p.status).toBe(200);
    expect(p.body.settings.name).toBeTruthy();
    const file = 'capitoli/costrutti.md';
    const f = await get(`/d/${id}/api/file?path=${encodeURIComponent(file)}`);
    const b = await send('POST', `/d/${id}/api/blocks`, { path: file, content: f.body.content });
    expect(b.status).toBe(200);
    const srcs = b.body.blocks.flatMap((x: { html: string }) => [...x.html.matchAll(/src="([^"]+)"/g)].map((m) => m[1]));
    expect(srcs.length).toBeGreaterThan(0);
    for (const s of srcs) expect(s.startsWith(`/d/${id}/files/`)).toBe(true);
    const img = await fetch(new URL(srcs[0], w.url));
    expect(img.status).toBe(200);
  });

  test('bozze e stato fuori dalla cartella del documento', async () => {
    const f = await get(`/d/${id}/api/file?path=index.md`);
    expect((await send('PUT', `/d/${id}/api/draft`, { path: 'index.md', content: f.body.content + '\nBozza.\n', baseHash: f.body.hash })).status).toBe(200);
    expect(existsSync(join(doc, '.docs-italia'))).toBe(false);
    expect(existsSync(join(tmp, 'dati', 'documenti', `${id}.sqlite`))).toBe(true);
    expect((await get(`/d/${id}/api/project`)).body.drafts).toEqual(['index.md']);
  });

  test('commit con l’identità impostata nello studio', async () => {
    expect((await send('PUT', '/api/workspace/settings', { name: 'Maria Rossi', email: 'nope' })).status).toBe(400);
    expect((await send('PUT', '/api/workspace/settings', { name: 'Maria Rossi', email: 'maria@example.org' })).status).toBe(200);
    const f = await get(`/d/${id}/api/file?path=index.md`);
    expect((await send('POST', `/d/${id}/api/save`, { path: 'index.md', content: f.body.content + '\nModifica.\n', baseHash: f.body.hash })).status).toBe(200);
    const c = await send('POST', `/d/${id}/api/git/commit`, { message: 'Modifica dallo studio' });
    expect(c.status).toBe(200);
    expect(git(doc, 'log', '-1', '--format=%an <%ae>|%cn').trim()).toBe('Maria Rossi <maria@example.org>|Maria Rossi');
    // nulla da salvare: messaggio leggibile
    const again = await send('POST', `/d/${id}/api/git/commit`, { message: 'Di nuovo' });
    expect(again.status).toBe(500);
    expect(again.body.error).toContain('nessuna modifica');
  });

  test('protezioni del server locale', async () => {
    expect((await send('POST', '/api/workspace/documents', { path: doc }, { 'content-type': 'application/json' })).status).toBe(403);
    const evil = await fetch(w.url + 'api/workspace', { headers: { host: `evil.example:${w.port}` } });
    expect(evil.status).toBe(421);
    expect((await get('/d/000000000000/api/project')).status).toBe(404);
    expect((await send('POST', '/api/workspace/pick')).status).toBe(501);
  });

  test('clone solo da https', async () => {
    for (const url of ['ext::sh -c touch% /tmp/x', 'file:///etc', 'git@github.com:italia/doc.git', 'https://user:pw@github.com/a/b', 'https://github.com/solo-organizzazione']) {
      expect((await send('POST', '/api/workspace/clone', { url })).status).toBe(400);
    }
    expect(parseCloneUrl('https://github.com/italia/lg-esempio-docs.git')).toEqual({ url: 'https://github.com/italia/lg-esempio-docs.git', name: 'lg-esempio-docs' });
  });

  test('togliere un documento lascia la cartella e ritrova le bozze', async () => {
    const f = await get(`/d/${id}/api/file?path=index.md`);
    await send('PUT', `/d/${id}/api/draft`, { path: 'index.md', content: f.body.content + '\nAltra bozza.\n', baseHash: f.body.hash });
    expect((await send('DELETE', `/api/workspace/documents?id=${id}`)).status).toBe(200);
    expect((await get('/api/workspace')).body.documents).toEqual([]);
    expect(existsSync(join(doc, 'index.md'))).toBe(true);
    const again = await send('POST', '/api/workspace/documents', { path: doc });
    expect(again.body.id).toBe(id);
    expect((await get(`/d/${id}/api/project`)).body.drafts).toEqual(['index.md']);
  });

  test('nuovo documento dal modello: cartella, repository, primo commit', async () => {
    const dir = join(tmp, 'documenti-nuovi');
    // mai nella cartella Documenti vera: prima si sposta la cartella dei documenti
    expect((await send('PUT', '/api/workspace/settings', { cloneDir: dir })).body.cloneDir).toBe(dir);
    const r = await send('POST', '/api/workspace/new', { name: 'Linee guida sull’accessibilità', description: 'Prova del modello.' });
    expect(r.status).toBe(200);
    expect(r.body.warning).toBeUndefined();
    expect(r.body.ok).toBe(true);
    expect(r.body.name).toBe('Linee guida sull’accessibilità');
    const path = join(dir, 'linee-guida-sull-accessibilita');
    expect(r.body.path).toBe(path);
    expect(r.body.git).toMatchObject({ isRepo: true, branch: 'main', dirty: false });
    expect(git(path, 'log', '--format=%an|%s').trim()).toBe('Maria Rossi|Nuovo documento dal modello di Docs Italia');
    expect(check(path)).toEqual([]);
    const p = await get(`/d/${r.body.id}/api/project`);
    expect(p.body.pages.map((x: { title: string }) => x.title)).toEqual(['Linee guida sull’accessibilità', 'Introduzione', 'Scrivere il testo', 'Avvisi e riquadri', 'Tabelle e figure']);
    // stessa cartella: rifiutata, senza toccare quella esistente
    expect((await send('POST', '/api/workspace/new', { name: 'Linee guida sull’accessibilità' })).status).toBe(409);
    expect((await send('POST', '/api/workspace/new', { name: 'Altro', folder: '../fuori' })).status).toBe(400);
    expect((await send('POST', '/api/workspace/new', { name: '  ' })).status).toBe(400);
  });

  test('scheda Pagina: lettura, rinomina con redirect, bozza che blocca', async () => {
    const docs = (await get('/api/workspace')).body.documents as Array<{ id: string; name: string }>;
    const nuovo = docs.find((d) => d.name === 'Linee guida sull’accessibilità')!.id;
    const m = await get(`/d/${nuovo}/api/page?path=${encodeURIComponent('capitoli/avvisi-e-riquadri.md')}`);
    expect(m.body).toMatchObject({ base: 'avvisi-e-riquadri', title: 'Avvisi e riquadri', hasDraft: false });
    const r = await send('PUT', `/d/${nuovo}/api/page`, { path: 'capitoli/avvisi-e-riquadri.md', title: 'Avvisi', description: 'Note e avvertenze.', slug: 'avvisi' });
    expect(r.body).toMatchObject({ path: 'capitoli/avvisi.md', renamed: true });
    const p = await get(`/d/${nuovo}/api/project`);
    expect(p.body.pages.map((x: { file: string }) => x.file)).toContain('capitoli/avvisi.md');
    const f = await get(`/d/${nuovo}/api/file?path=capitoli/avvisi.md`);
    await send('PUT', `/d/${nuovo}/api/draft`, { path: 'capitoli/avvisi.md', content: f.body.content + '\nBozza.\n', baseHash: f.body.hash });
    expect((await send('PUT', `/d/${nuovo}/api/page`, { path: 'capitoli/avvisi.md', title: 'Altro', description: '', slug: 'avvisi' })).status).toBe(409);
  });

  test('interfaccia servita alla radice', async () => {
    const r = await fetch(w.url);
    expect([200, 503]).toContain(r.status);
  });
});
