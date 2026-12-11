/**
 * Studio desktop: lo studio su più documenti, ognuno nella cartella del
 * proprio repository Git.
 *
 * - Nessun file dello studio finisce nelle cartelle dei documenti: l'elenco
 *   dei documenti, le impostazioni e le bozze (un SQLite per documento) stanno
 *   nella cartella dei dati dell'applicazione (`dataDir`).
 * - Ogni documento è servito da `createStudio` sotto `/d/<id>`; l'id deriva dal
 *   percorso, così togliendo e riaggiungendo un documento le bozze tornano.
 * - Un documento si aggiunge scegliendo una cartella che è già un clone,
 *   clonando un repository da un indirizzo https, oppure creandolo dal modello
 *   (`template.ts`): cartella nuova, repository Git e primo commit. Push e
 *   pull request restano fuori dalla prima versione.
 * - Git è quello di sistema: se manca, l'interfaccia spiega come installarlo.
 * - Ascolta solo su 127.0.0.1. Oltre all'intestazione X-Docs-Italia delle
 *   richieste che modificano, accetta solo l'intestazione Host del proprio
 *   indirizzo: un sito esterno non può usare lo studio con il DNS rebinding.
 *
 * Gira dentro il guscio Electrobun (`apps/desktop`) oppure da solo, nel
 * browser, con `docs-italia workspace`.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { Database } from 'bun:sqlite';
import { gitClone, gitCommit, gitConfiguredIdentity, gitInfo, gitInit, gitVersion, parseCloneUrl, type GitIdentity } from '@docs-italia/forge';
import { loadProject, ProjectError, slugify } from '@docs-italia/myst';
import { createStudio, EDITOR_DIST, HttpError, sendEditor, type StudioInstance } from './studio.ts';
import { json, readBody } from './serve.ts';
import { writeTemplate } from './template.ts';

export interface WorkspaceOptions {
  /** porta; 0 sceglie una porta libera */
  port: number;
  /** cartella dei dati dell'applicazione (elenco dei documenti, impostazioni, bozze) */
  dataDir: string;
  /** interfaccia compilata dell'editor; predefinita: apps/editor/dist */
  editorDist?: string;
  /** selettore nativo di cartelle (solo nel guscio desktop) */
  pickFolder?: () => Promise<string | undefined>;
  /** apre un indirizzo nel browser di sistema (solo nel guscio desktop) */
  openExternal?: (url: string) => void;
}

export interface WorkspaceServer {
  url: string;
  port: number;
  server: Server;
  close(): Promise<void>;
}

/** Cartella dei dati dell'applicazione, secondo le convenzioni del sistema operativo. */
export function defaultDataDir(): string {
  const home = homedir();
  if (process.platform === 'darwin') return join(home, 'Library', 'Application Support', 'Docs Italia Studio');
  if (process.platform === 'win32') return join(process.env.APPDATA ?? join(home, 'AppData', 'Roaming'), 'Docs Italia Studio');
  return join(process.env.XDG_DATA_HOME ?? join(home, '.local', 'share'), 'docs-italia-studio');
}

/** Dove finiscono i repository clonati, se l'utente non sceglie altro. */
export function defaultCloneDir(): string {
  const docs = join(homedir(), 'Documents');
  return join(existsSync(docs) ? docs : homedir(), 'Docs Italia');
}

const docId = (path: string) => createHash('sha256').update(path).digest('hex').slice(0, 12);

interface DocRow {
  id: string;
  path: string;
  added_at: string;
  opened_at: string | null;
}

export interface WorkspaceDocument {
  id: string;
  path: string;
  name: string;
  description?: string;
  /** il documento si apre nello studio */
  ok: boolean;
  /** perché non si apre (cartella sparita, formato RST, metadati non validi…) */
  error?: string;
  git: { isRepo: boolean; outerRepo?: string; branch?: string; dirty?: boolean };
  openedAt?: string;
}

export async function startWorkspace(opts: WorkspaceOptions): Promise<WorkspaceServer> {
  const editorDist = opts.editorDist ?? EDITOR_DIST;
  mkdirSync(join(opts.dataDir, 'documenti'), { recursive: true });
  const db = new Database(join(opts.dataDir, 'workspace.sqlite'));
  db.exec(`
    create table if not exists documents (id text primary key, path text not null unique, added_at text not null, opened_at text);
    create table if not exists settings (key text primary key, value text not null);
  `);
  const setting = (key: string) => (db.prepare('select value from settings where key = ?').get(key) as { value: string } | null)?.value;
  const setSetting = (key: string, value: string) =>
    db.prepare('insert into settings (key, value) values (?, ?) on conflict(key) do update set value = excluded.value').run(key, value);
  const rows = () => db.prepare('select * from documents order by coalesce(opened_at, added_at) desc').all() as DocRow[];
  const row = (id: string) => db.prepare('select * from documents where id = ?').get(id) as DocRow | null;

  const appIdentity = (): GitIdentity | undefined => {
    const name = setting('git.name');
    const email = setting('git.email');
    return name && email ? { name, email } : undefined;
  };
  const cloneDir = () => setting('cloneDir') ?? defaultCloneDir();

  // uno studio per documento, creato alla prima richiesta
  const studios = new Map<string, StudioInstance>();
  const studioFor = (r: DocRow) => {
    let s = studios.get(r.id);
    if (!s) {
      s = createStudio(r.path, { dbPath: join(opts.dataDir, 'documenti', `${r.id}.sqlite`), base: `/d/${r.id}`, identity: appIdentity });
      studios.set(r.id, s);
    }
    return s;
  };

  const describe = async (r: DocRow): Promise<WorkspaceDocument> => {
    const base = { id: r.id, path: r.path, openedAt: r.opened_at ?? undefined };
    const fallbackName = r.path.split(/[/\\]/).filter(Boolean).at(-1) ?? r.path;
    if (!existsSync(r.path)) return { ...base, name: fallbackName, ok: false, error: 'la cartella non esiste più', git: { isRepo: false } };
    const git = await gitInfo(r.path).then(({ isRepo, outerRepo, branch, dirty }) => ({ isRepo, outerRepo, branch, dirty }));
    try {
      const p = loadProject(r.path);
      return { ...base, name: p.settings.name, description: p.settings.description, ok: true, git };
    } catch (e) {
      const msg = e instanceof ProjectError ? e.problems.map((x) => x.message).join('; ') : (e as Error).message;
      return { ...base, name: fallbackName, ok: false, error: msg, git };
    }
  };

  /** Aggiunge una cartella all'elenco, dopo aver controllato che sia un documento. */
  const addFolder = async (input: string) => {
    if (!input?.trim()) throw new HttpError(400, 'indica una cartella');
    const path = resolve(input.trim());
    if (!existsSync(path) || !statSync(path).isDirectory()) throw new HttpError(400, `la cartella non esiste: ${path}`);
    if (!existsSync(join(path, 'document_settings.yml'))) {
      throw new HttpError(400, 'nella cartella non c’è document_settings.yml: non è un documento Docs Italia (scegli la cartella principale del repository)');
    }
    const id = docId(path);
    if (!row(id)) db.prepare('insert into documents (id, path, added_at) values (?, ?, ?)').run(id, path, new Date().toISOString());
    return describe(row(id)!);
  };

  const routes: Record<string, (req: IncomingMessage, url: URL) => Promise<unknown> | unknown> = {
    'GET /api/workspace': async () => {
      const version = await gitVersion();
      const configured = version ? await gitConfiguredIdentity() : {};
      return {
        mode: 'workspace',
        desktop: Boolean(opts.pickFolder),
        git: { available: Boolean(version), version },
        // l'identità dello studio vale per i commit; quella di Git è il suggerimento iniziale
        identity: appIdentity() ?? null,
        gitIdentity: configured,
        cloneDir: cloneDir(),
        documents: await Promise.all(rows().map(describe)),
      };
    },
    'POST /api/workspace/documents': async (req) => {
      const { path } = await readBody(req);
      return addFolder(String(path ?? ''));
    },
    'DELETE /api/workspace/documents': (_req, url) => {
      const id = url.searchParams.get('id') ?? '';
      studios.get(id)?.close();
      studios.delete(id);
      // il file delle bozze resta: riaggiungendo la stessa cartella tornano
      db.prepare('delete from documents where id = ?').run(id);
      return { ok: true };
    },
    'POST /api/workspace/pick': async () => {
      if (!opts.pickFolder) throw new HttpError(501, 'il selettore di cartelle c’è solo nell’app desktop: scrivi il percorso');
      return { path: (await opts.pickFolder()) ?? null };
    },
    'POST /api/workspace/clone': async (req) => {
      const { url } = await readBody(req);
      if (!(await gitVersion())) throw new HttpError(412, 'Git non è installato');
      let parsed: ReturnType<typeof parseCloneUrl>;
      try {
        parsed = parseCloneUrl(String(url ?? ''));
      } catch (e) {
        throw new HttpError(400, (e as Error).message);
      }
      const dir = cloneDir();
      mkdirSync(dir, { recursive: true });
      const dest = join(dir, parsed.name);
      if (existsSync(dest)) throw new HttpError(409, `esiste già la cartella ${dest}: aggiungila come cartella locale`);
      try {
        await gitClone(parsed.url, dest);
      } catch (e) {
        throw new HttpError(502, (e as Error).message);
      }
      return addFolder(dest);
    },
    // nuovo documento dal modello, nella cartella dei documenti
    'POST /api/workspace/new': async (req) => {
      const { name, description, folder } = await readBody(req);
      const title = String(name ?? '').trim();
      if (!title) throw new HttpError(400, 'serve un titolo');
      if (title.length > 200) throw new HttpError(400, 'il titolo è troppo lungo');
      const slug = String(folder ?? '').trim() || slugify(title);
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(slug)) {
        throw new HttpError(400, 'nome della cartella non valido: usa lettere, cifre, trattini e punti');
      }
      const dir = cloneDir();
      const dest = join(dir, slug);
      if (existsSync(dest) && readdirSync(dest).length > 0) throw new HttpError(409, `esiste già la cartella ${dest}: scegli un altro nome`);
      mkdirSync(dir, { recursive: true });
      writeTemplate(dest, { name: title, description: description ? String(description) : undefined });
      // repository e primo commit, se Git c'è; senza, il documento si modifica lo stesso
      let warning: string | undefined;
      if (await gitVersion()) {
        try {
          await gitInit(dest);
          await gitCommit(dest, 'Nuovo documento dal modello di Docs Italia', undefined, appIdentity());
        } catch (e) {
          warning = `documento creato, ma il primo commit non è riuscito: ${(e as Error).message}`;
        }
      } else {
        warning = 'documento creato senza repository Git, perché Git non è installato';
      }
      return { ...(await addFolder(dest)), warning };
    },
    'PUT /api/workspace/settings': async (req) => {
      const { name, email, cloneDir: dir } = await readBody(req);
      if (name !== undefined || email !== undefined) {
        const n = String(name ?? '').trim();
        const m = String(email ?? '').trim();
        if (!n || !/^[^\s@<>]+@[^\s@<>]+$/.test(m) || /[<>\n]/.test(n)) throw new HttpError(400, 'servono un nome e un indirizzo email validi');
        setSetting('git.name', n);
        setSetting('git.email', m);
      }
      if (dir !== undefined) {
        const d = resolve(String(dir));
        if (!String(dir).trim()) throw new HttpError(400, 'indica una cartella');
        setSetting('cloneDir', d);
      }
      return { ok: true, identity: appIdentity() ?? null, cloneDir: cloneDir() };
    },
    'POST /api/workspace/open': async (req) => {
      const { url } = await readBody(req);
      const u = new URL(String(url ?? ''), origin);
      // siti esterni in https, oppure pagine dello studio stesso (il sito generato)
      if (u.protocol !== 'https:' && u.origin !== origin) throw new HttpError(400, 'indirizzo non consentito');
      if (!opts.openExternal) throw new HttpError(501, 'disponibile solo nell’app desktop');
      opts.openExternal(u.toString());
      return { ok: true };
    },
  };

  let origin = '';
  let allowedHosts = new Set<string>();

  const server = createServer(async (req, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const method = req.method ?? 'GET';
    try {
      if (!allowedHosts.has(req.headers.host ?? '')) throw new HttpError(421, 'host non consentito');
      const route = routes[`${method} ${url.pathname}`];
      if (route) {
        if (method !== 'GET' && req.headers['x-docs-italia'] !== '1') throw new HttpError(403, 'intestazione X-Docs-Italia mancante');
        return json(res, 200, await route(req, url));
      }
      const m = /^\/d\/([0-9a-f]{12})(\/.*)$/.exec(url.pathname);
      if (m) {
        const r = row(m[1]);
        if (!r) throw new HttpError(404, 'documento non presente nello studio');
        const sub = m[2];
        if (sub.startsWith('/api/') || sub.startsWith('/files/') || sub.startsWith('/sito/')) {
          if (sub === '/api/project') db.prepare('update documents set opened_at = ? where id = ?').run(new Date().toISOString(), r.id);
          if (!existsSync(r.path)) throw new HttpError(410, 'la cartella del documento non esiste più');
          if (await studioFor(r).handle(req, res, sub, url)) return;
        }
      }
      if (url.pathname.startsWith('/api/')) throw new HttpError(404, 'non trovato');
      if (method === 'GET') return void sendEditor(res, editorDist, url.pathname.startsWith('/d/') ? '/' : url.pathname);
      throw new HttpError(404, 'non trovato');
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      json(res, status, { error: (e as Error).message });
    }
  });

  await new Promise<void>((ok, ko) => {
    server.once('error', ko);
    server.listen(opts.port, '127.0.0.1', () => ok());
  });
  const port = (server.address() as AddressInfo).port;
  origin = `http://127.0.0.1:${port}`;
  allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);

  return {
    url: `${origin}/`,
    port,
    server,
    async close() {
      for (const s of studios.values()) s.close();
      studios.clear();
      // gli stream degli eventi restano aperti: closeAllConnections li chiude
      server.closeAllConnections();
      await new Promise<void>((ok) => server.close(() => ok()));
      db.close();
    },
  };
}
