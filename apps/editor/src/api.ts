/**
 * Client delle API dello studio locale.
 *
 * Nello studio di un solo documento le API stanno alla radice; nello studio
 * desktop ogni documento è sotto `/d/<id>`: `setDocumentBase` imposta il
 * prefisso, e `docUrl` costruisce gli indirizzi di file e sito generato.
 */

let base = '';
export function setDocumentBase(prefix: string) {
  base = prefix;
}
/** Indirizzo di una risorsa del documento aperto (`/api/events`, `/files/…`, `/sito/…`). */
export const docUrl = (path: string) => `${base}${path}`;

export interface Problem {
  level: 'errore' | 'avviso';
  file: string;
  line?: number;
  message: string;
  code: string;
}

export interface PageItem {
  file: string;
  slug: string;
  title: string;
  number?: string;
  depth: number;
  /** pagina nascosta: pubblicata, ma fuori dall'indice */
  hidden?: boolean;
}

export interface TocEntry {
  file?: string;
  title?: string;
  children?: TocEntry[];
}

export interface ProjectData {
  root: string;
  settings: { name: string; description: string; tags: string[]; publisher?: string; project?: string; repository?: string };
  toc: { root: string; caption?: string; numbered: boolean; chapters: TocEntry[] };
  pages: PageItem[];
  files: string[];
  drafts: string[];
  problems: Problem[];
}

export interface FileData {
  path: string;
  content: string;
  hash: string;
  draft: { content: string; baseHash: string; updatedAt: string; conflict: boolean } | null;
}

export interface GitData {
  branch?: string;
  branches: string[];
  changes: Array<{ path: string; status: string }>;
  info: { isRepo: boolean; outerRepo?: string; branch?: string; commit?: string; dirty?: boolean };
  log: Array<{ commit: string; date: string; author: string; subject: string }>;
}

/** Un blocco di primo livello della pagina, per l'editor visuale. */
export interface BlockData {
  index: number;
  start: number;
  end: number;
  text: string;
  nodes: Array<{ type: string; [key: string]: any }>;
  editable: boolean;
  html: string;
}

/** Scheda "Pagina": titolo, descrizione e indirizzo della pagina. */
export interface PageMetaData {
  path: string;
  slug: string;
  dir: string;
  base: string;
  isRoot: boolean;
  title: string;
  description: string;
  previousSlugs: string[];
  redirectsHere: string[];
  hasDraft: boolean;
}

export interface BlocksData {
  blocks: BlockData[];
  problems: Problem[];
  labels: Array<{ key: string; title: string; number?: string; kind: string; page: string }>;
  pages: Array<{ file: string; title: string; number?: string }>;
  images: string[];
}

type BlockContent = { nodes: Array<{ type: string; [key: string]: any }> } | { text: string };
export type BlockEditRequest =
  | ({ op: 'replace'; index: number } & BlockContent)
  | { op: 'delete'; index: number }
  | ({ op: 'insert'; after: number } & BlockContent)
  | { op: 'move'; index: number; after: number };

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: { 'content-type': 'application/json', 'x-docs-italia': '1' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? res.statusText);
  return data as T;
}

const call = <T>(method: string, path: string, body?: unknown) => request<T>(method, docUrl(path), body);

const q = (path: string) => encodeURIComponent(path);

export const api = {
  project: () => call<ProjectData>('GET', '/api/project'),
  file: (path: string) => call<FileData>('GET', `/api/file?path=${q(path)}`),
  saveDraft: (path: string, content: string, baseHash: string) => call('PUT', '/api/draft', { path, content, baseHash }),
  dropDraft: (path: string) => call('DELETE', `/api/draft?path=${q(path)}`),
  save: (path: string, content: string, baseHash: string, force = false) => call<{ hash: string }>('POST', '/api/save', { path, content, baseHash, force }),
  preview: (path: string, content: string) =>
    call<{ html: string; problems: Problem[]; outline: Array<{ anchor: string; title: string; number?: string; depth: number }> }>('POST', '/api/preview', { path, content }),
  check: () => call<Problem[]>('GET', '/api/check'),
  blocks: (path: string, content: string) => call<BlocksData>('POST', '/api/blocks', { path, content }),
  applyBlocks: (path: string, content: string, edits: BlockEditRequest[]) => call<{ content: string }>('POST', '/api/blocks/apply', { path, content, edits }),
  newChapter: (title: string) => call<{ file: string }>('POST', '/api/chapter', { title }),
  saveToc: (chapters: TocEntry[]) => call('PUT', '/api/toc', { chapters }),
  saveSettings: (s: { name: string; description: string; tags: string[] }) => call('PUT', '/api/settings', s),
  page: (path: string) => call<PageMetaData>('GET', `/api/page?path=${q(path)}`),
  savePage: (p: { path: string; title: string; description: string; slug: string }) =>
    call<{ path: string; slug: string; renamed: boolean; linksUpdated: string[] }>('PUT', '/api/page', p),
  git: () => call<GitData>('GET', '/api/git'),
  diff: (path?: string) => call<{ diff: string }>('GET', `/api/git/diff${path ? `?path=${q(path)}` : ''}`),
  branch: (name: string, create: boolean) => call('POST', '/api/git/branch', { name, create }),
  commit: (message: string) => call<{ commit: string; pendingDrafts: number }>('POST', '/api/git/commit', { message }),
  build: () => call<{ timings: Record<string, number>; problems: Problem[]; outputs: Record<string, string> }>('POST', '/api/build'),
};

/** Studio desktop: l'elenco dei documenti e le impostazioni. */

export interface WorkspaceDocument {
  id: string;
  path: string;
  name: string;
  description?: string;
  ok: boolean;
  error?: string;
  git: { isRepo: boolean; outerRepo?: string; branch?: string; dirty?: boolean };
  openedAt?: string;
}

export interface WorkspaceData {
  mode: 'workspace';
  desktop: boolean;
  git: { available: boolean; version?: string };
  identity: { name: string; email: string } | null;
  gitIdentity: { name?: string; email?: string };
  cloneDir: string;
  documents: WorkspaceDocument[];
}

export const workspaceApi = {
  /** null se il server è lo studio di un solo documento */
  get: async (): Promise<WorkspaceData | null> => {
    try {
      return await request<WorkspaceData>('GET', '/api/workspace');
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },
  add: (path: string) => request<WorkspaceDocument>('POST', '/api/workspace/documents', { path }),
  remove: (id: string) => request('DELETE', `/api/workspace/documents?id=${q(id)}`),
  pick: () => request<{ path: string | null }>('POST', '/api/workspace/pick'),
  clone: (url: string) => request<WorkspaceDocument>('POST', '/api/workspace/clone', { url }),
  /** nuovo documento dal modello, nella cartella dei documenti */
  create: (d: { name: string; description?: string; folder?: string }) =>
    request<WorkspaceDocument & { warning?: string }>('POST', '/api/workspace/new', d),
  settings: (s: { name?: string; email?: string; cloneDir?: string }) =>
    request<{ identity: WorkspaceData['identity']; cloneDir: string }>('PUT', '/api/workspace/settings', s),
  open: (url: string) => request('POST', '/api/workspace/open', { url }),
};

/** Nell'app desktop i link esterni si aprono nel browser di sistema. */
let desktop = false;
export function setDesktop(on: boolean) {
  desktop = on;
}
export function openExternal(href: string) {
  if (desktop) void workspaceApi.open(new URL(href, location.href).toString()).catch(() => window.open(href, '_blank', 'noopener'));
  else window.open(href, '_blank', 'noopener');
}
