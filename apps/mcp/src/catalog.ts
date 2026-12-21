/**
 * Catalogo dell'istanza per il server MCP: documenti, versioni e file dei
 * pacchetti pubblicati. Stesse regole dell'API e del sito: solo documenti,
 * progetti e publisher attivi; versione predefinita da default_version_id
 * (migrazioni 002 e 003); le versioni ritirate non si leggono.
 */
import type { SQL } from 'bun';
import type { GenericNode, SectionView } from '@docs-italia/schema';

/** Lettura dei file dei pacchetti: lo Storage del server soddisfa questa interfaccia. */
export interface BundleReader {
  get(key: string): Promise<Uint8Array | null>;
}

export interface CatalogDeps {
  sql: SQL;
  storage: BundleReader;
  /** indirizzo del sito pubblico, per gli URL da citare */
  siteUrl: string;
}

/** Errore da mostrare all'assistente così com'è (documento non trovato, ambiguo…). */
export class UserError extends Error {}

export interface DocumentRef {
  id: number;
  publisher: string;
  publisherName: string;
  project: string;
  projectName: string;
  document: string;
  name: string;
  description: string;
  tags: string[];
  language: string;
  repository: string;
}

export interface VersionRef {
  slug: string;
  kind: string;
  ref: string | null;
  buildPrefix: string;
  publishedAt: Date | null;
  isDefault: boolean;
  /** slug della versione predefinita del documento */
  defaultSlug: string | null;
}

export interface TocPage {
  slug: string;
  title: string;
  number?: string;
  depth: number;
  parent?: string;
  hidden?: boolean;
}

export interface Toc {
  caption?: string;
  pages: TocPage[];
  redirects?: Record<string, string>;
}

export interface PageData {
  slug: string;
  title: string;
  number?: string;
  tree: GenericNode;
  sections: SectionView[];
  footnotes: GenericNode[];
}

const DOC_COLUMNS = (sql: SQL) => sql`
  d.id, p.slug as publisher, p.name as "publisherName", pr.slug as project, pr.name as "projectName",
  d.slug as document, d.name, d.description, d.tags, d.language,
  'https://github.com/' || d.repo_owner || '/' || d.repo_name as repository`;

/** Documento per slug; con più publisher che hanno lo stesso slug serve anche il publisher. */
export async function findDocument(sql: SQL, document: string, publisher?: string): Promise<DocumentRef> {
  const rows: DocumentRef[] = await sql`
    select ${DOC_COLUMNS(sql)}
    from document d join project pr on pr.id = d.project_id join publisher p on p.id = pr.publisher_id
    where d.slug = ${document.toLowerCase()} and d.active and pr.active and p.active
      and (${publisher ?? null}::text is null or p.slug = ${publisher ?? null})`;
  if (!rows.length) throw new UserError(`Documento non trovato: ${publisher ? `${publisher}/` : ''}${document}. Usa list_documents per vedere i documenti disponibili.`);
  if (rows.length > 1) throw new UserError(`Più documenti si chiamano "${document}": indica anche il publisher (${rows.map((r) => r.publisher).join(', ')}).`);
  return rows[0]!;
}

/** Documento dal percorso del sito: publisher, progetto e documento. */
export async function findDocumentByPath(sql: SQL, publisher: string, project: string, document: string): Promise<DocumentRef> {
  const [row] = await sql`
    select ${DOC_COLUMNS(sql)}
    from document d join project pr on pr.id = d.project_id join publisher p on p.id = pr.publisher_id
    where p.slug = ${publisher} and pr.slug = ${project} and d.slug = ${document} and d.active and pr.active and p.active`;
  if (!row) throw new UserError(`Documento non trovato: ${publisher}/${project}/${document}.`);
  return row;
}

const DEFAULT_ALIASES = new Set(['stabile', 'stable']);
const DRAFT_ALIASES = new Set(['bozza', 'draft']);

/** Versione pubblicata: lo slug, un alias (stabile, bozza…) o, senza, la predefinita. */
export async function findVersion(sql: SQL, doc: DocumentRef, version?: string): Promise<VersionRef> {
  const v = version?.trim().toLowerCase();
  const slug = !v || DEFAULT_ALIASES.has(v) ? null : DRAFT_ALIASES.has(v) ? 'bozza' : version!.trim();
  const [row] = await sql`
    select v.slug, v.kind, v.ref, b.bundle_prefix as "buildPrefix", b.finished_at as "publishedAt",
      v.id = default_version_id(${doc.id}) as "isDefault",
      (select slug from version where id = default_version_id(${doc.id})) as "defaultSlug"
    from version v join build b on b.id = v.published_build_id
    where v.document_id = ${doc.id} and v.active
      and (case when ${slug}::text is null then v.id = default_version_id(${doc.id}) else v.slug = ${slug} end)`;
  if (row) return row;
  if (slug) {
    const [withdrawn] = await sql`select 1 from version where document_id = ${doc.id} and slug = ${slug} and not active`;
    if (withdrawn) throw new UserError(`La versione ${slug} di ${doc.name} è stata ritirata e non è più consultabile. Usa list_versions per le versioni disponibili.`);
    throw new UserError(`Versione non trovata: ${slug} di ${doc.name}. Usa list_versions per le versioni disponibili.`);
  }
  throw new UserError(`${doc.name} non ha ancora versioni pubblicate.`);
}

export async function listVersions(sql: SQL, doc: DocumentRef): Promise<Array<Omit<VersionRef, 'buildPrefix' | 'defaultSlug'>>> {
  return sql`
    select v.slug, v.kind, v.ref, b.finished_at as "publishedAt", v.id = default_version_id(${doc.id}) as "isDefault"
    from version v join build b on b.id = v.published_build_id
    where v.document_id = ${doc.id} and v.active
    order by v.id = default_version_id(${doc.id}) desc, (v.kind = 'draft') desc, v.slug collate numerico desc`;
}

export interface CatalogEntry extends Omit<DocumentRef, 'id'> {
  defaultVersion: string;
}

/** Documenti con almeno una versione pubblicata. Il testo cerca in nome, slug e descrizione. */
export async function listDocuments(sql: SQL, opts: { query?: string; tag?: string; publisher?: string; limit?: number } = {}): Promise<CatalogEntry[]> {
  const like = opts.query?.trim() ? `%${opts.query.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
  return sql`
    select ${DOC_COLUMNS(sql)}, v.slug as "defaultVersion"
    from document d join project pr on pr.id = d.project_id join publisher p on p.id = pr.publisher_id
    join version v on v.id = default_version_id(d.id)
    where d.active and pr.active and p.active
      and (${opts.publisher ?? null}::text is null or p.slug = ${opts.publisher ?? null})
      and (${opts.tag ?? null}::text is null or ${opts.tag?.toLowerCase() ?? null} = any (select lower(t) from unnest(d.tags) t))
      and (${like}::text is null or d.name ilike ${like} or d.slug ilike ${like} or d.description ilike ${like} or pr.name ilike ${like})
    order by p.slug, pr.sort, d.name
    limit ${Math.max(1, Math.min(opts.limit ?? 50, 500))}`;
}

// ------------------------------------------------------------------ file dei pacchetti

// i pacchetti sono immutabili (un prefisso per build): la cache non va mai invalidata
const CACHE_SIZE = 300;
const cache = new Map<string, unknown>();

export async function readBundleJson<T>(storage: BundleReader, prefix: string, path: string): Promise<T | null> {
  const key = `${prefix}/${path}`;
  if (cache.has(key)) {
    const v = cache.get(key);
    cache.delete(key); // in fondo: usata di recente
    cache.set(key, v);
    return v as T;
  }
  const data = await storage.get(key);
  if (!data) return null;
  const value = JSON.parse(new TextDecoder().decode(data)) as T;
  cache.set(key, value);
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
  return value;
}

export async function readToc(storage: BundleReader, version: VersionRef): Promise<Toc> {
  const toc = await readBundleJson<Toc>(storage, version.buildPrefix, 'toc.json');
  if (!toc?.pages?.length) throw new UserError('Indice del documento non disponibile.');
  return toc;
}

export async function readPage(storage: BundleReader, version: VersionRef, slug: string): Promise<PageData> {
  const page = await readBundleJson<PageData>(storage, version.buildPrefix, `pages/${slug}.json`);
  if (!page) throw new UserError(`Pagina non disponibile: ${slug}.`);
  return page;
}

/** Pagina dal nome nell'URL: "" e "index" sono la radice; "sezione" anche "sezione/index"; le pagine rinominate seguono i redirect. */
export function findPage(toc: Toc, name: string): TocPage | null {
  const clean = name.replace(/\.html$/, '').replace(/\/$/, '');
  const root = toc.pages[0]!;
  const wanted = clean === '' || clean === 'index' ? [root.slug] : [clean, `${clean}/index`];
  const hit = toc.pages.find((p) => wanted.includes(p.slug));
  if (hit) return hit;
  const moved = wanted.map((w) => toc.redirects?.[w]).find(Boolean);
  return moved ? (toc.pages.find((p) => p.slug === moved) ?? null) : null;
}

// ------------------------------------------------------------------ URL

const enc = (s: string) => s.split('/').map(encodeURIComponent).join('/');

/** Inizio degli URL di una versione sul sito. Si usa lo slug vero, non l'alias, perché la citazione resti stabile. */
export function versionBase(siteUrl: string, doc: Pick<DocumentRef, 'publisher' | 'project' | 'document' | 'language'>, version: string): string {
  return `${siteUrl.replace(/\/$/, '')}/${enc(doc.publisher)}/${enc(doc.project)}/${enc(doc.document)}/${enc(doc.language)}/${enc(version)}/`;
}

/** URL di una pagina come sul sito: la prima pagina è la radice, le altre "<slug>.html". */
export function pageUrl(base: string, rootSlug: string, page: string, anchor?: string): string {
  return `${base}${page === rootSlug ? '' : `${enc(page)}.html`}${anchor ? `#${anchor}` : ''}`;
}

/** Indirizzo della risorsa MCP di una pagina. */
export function resourceUri(doc: Pick<DocumentRef, 'publisher' | 'project' | 'document' | 'language'>, version: string, page: string): string {
  return `docsitalia://${enc(doc.publisher)}/${enc(doc.project)}/${enc(doc.document)}/${enc(doc.language)}/${enc(version)}/${enc(page)}`;
}

export interface ParsedLocation {
  publisher: string;
  project: string;
  document: string;
  language: string;
  version: string;
  page: string;
  anchor?: string;
}

/**
 * URL del sito (assoluto o solo percorso) o indirizzo docsitalia:// →
 * documento, versione, pagina e ancora. L'host non conta: vale anche un URL
 * di un'altra installazione dello stesso sito.
 */
export function parseLocation(input: string): ParsedLocation | null {
  let path: string;
  let anchor: string | undefined;
  const s = input.trim();
  try {
    if (s.startsWith('docsitalia://')) {
      const [rest, hash] = s.slice('docsitalia://'.length).split('#');
      path = rest!;
      anchor = hash;
    } else {
      const u = new URL(s, 'https://localhost');
      path = u.pathname.replace(/^\//, '');
      anchor = u.hash ? u.hash.slice(1) : undefined;
    }
    path = path.split('/').map(decodeURIComponent).join('/');
    if (anchor) anchor = decodeURIComponent(anchor);
  } catch {
    return null;
  }
  const parts = path.split('/');
  if (parts.length < 5 || parts.slice(0, 5).some((p) => !p)) return null;
  const [publisher, project, document, language, version, ...page] = parts as [string, string, string, string, string, ...string[]];
  return { publisher, project, document, language, version, page: page.join('/'), anchor: anchor || undefined };
}
