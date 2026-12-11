/**
 * Metadati e indirizzo di una pagina, per la scheda "Pagina" dello studio.
 *
 * - Titolo: il titolo `#` della pagina e il campo `title` del frontmatter,
 *   tenuti uguali.
 * - Descrizione: il campo `description` del frontmatter, per i motori di ricerca.
 * - Slug: l'ultima parte dell'indirizzo, cioè il nome del file. Rinominare una
 *   pagina rinomina il file nella stessa cartella (le immagini della pagina
 *   restano valide), aggiorna toc.json, riscrive i link al vecchio file nelle
 *   altre pagine (anche nelle bozze), scrive lo slug vecchio in
 *   `previous_slugs` e aggiunge il redirect in toc.json ("redirects"), senza
 *   catene. I riferimenti con etichetta ({ref}) non cambiano.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { SLUG_RE, type TocEntry } from '@docs-italia/schema';
import { escapeText, loadProject, parseMyst, readFrontmatter, resolveProject, slugOf, toPlain, writeFrontmatter } from '@docs-italia/myst';
import { safeJoin } from './serve.ts';

/** Slug che il sito usa per sé. */
const RESERVED = new Set(['index', 'pagina-singola']);

export class PageError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Bozze non salvate dello studio: la rinomina le tiene allineate. */
export interface PageDrafts {
  has(path: string): boolean;
  list(): Array<{ path: string; content: string }>;
  update(path: string, content: string): void;
}

export interface PageMeta {
  path: string;
  /** slug completo, cartella compresa ("capitoli/introduzione") */
  slug: string;
  /** cartella della pagina, con la barra finale ("capitoli/"), o "" */
  dir: string;
  /** ultima parte dello slug, cioè il nome del file senza .md */
  base: string;
  isRoot: boolean;
  /** titolo # della pagina, come testo */
  title: string;
  description: string;
  previousSlugs: string[];
  /** indirizzi che oggi portano a questa pagina */
  redirectsHere: string[];
}

export interface PageUpdate {
  path: string;
  title?: string;
  description?: string;
  slug?: string;
}

export interface PageUpdateResult {
  path: string;
  slug: string;
  renamed: boolean;
  /** pagine in cui sono stati riscritti link al vecchio file */
  linksUpdated: string[];
}

const dirOf = (slug: string) => (slug.includes('/') ? slug.slice(0, slug.lastIndexOf('/') + 1) : '');

export function pageMeta(root: string, path: string, read: (file: string) => string): PageMeta {
  const p = loadProject(root);
  const doc = resolveProject(p, read);
  const page = doc.pages.find((x) => x.file === path);
  if (!page) throw new PageError(404, 'questa pagina non è nell’indice del documento');
  return {
    path,
    slug: page.slug,
    dir: dirOf(page.slug),
    base: page.slug.split('/').pop()!,
    isRoot: path === p.toc.root,
    title: page.title,
    description: page.frontmatter.description ?? '',
    previousSlugs: page.frontmatter.previous_slugs ?? [],
    redirectsHere: Object.entries(doc.redirects)
      .filter(([, to]) => to === page.slug)
      .map(([from]) => from),
  };
}

/** Riga e testo del titolo # della pagina (dopo il frontmatter). */
function findH1(source: string, file: string): { line: number; text: string } | null {
  const head = readFrontmatter(source).lines;
  const h = (parseMyst(source, file).tree.children ?? []).find((n) => n.type === 'heading' && n.depth === 1 && (n.position?.start?.line ?? 0) > head);
  if (!h) return null;
  return { line: h.position!.start.line, text: toPlain(h).trim() };
}

/**
 * Link Markdown che puntano al file `oldFile`, riscritti verso `newFile`,
 * con l'eventuale ancora. Gestisce link in linea `[testo](percorso)` e
 * definizioni `[nome]: percorso`. Percorsi relativi alla pagina `fromFile`.
 */
export function rewriteLinks(content: string, fromFile: string, oldFile: string, newFile: string): string {
  const here = posix.dirname(fromFile);
  const fix = (target: string): string => {
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#') || target.startsWith('/')) return target;
    const [path, hash] = target.split(/#(.*)/s, 2) as [string, string | undefined];
    let decoded: string;
    try {
      decoded = decodeURI(path);
    } catch {
      return target;
    }
    const abs = posix.normalize(posix.join(here, decoded));
    const withMd = abs.endsWith('.md') ? abs : `${abs}.md`;
    if (withMd !== oldFile) return target;
    let rel = posix.relative(here, newFile);
    if (!abs.endsWith('.md')) rel = rel.replace(/\.md$/, '');
    return encodeURI(rel) + (hash !== undefined ? `#${hash}` : '');
  };
  return content
    .replace(/(\]\()(<[^>]*>|[^)\s]+)((?:\s+"[^"]*")?\))/g, (_m, a: string, t: string, b: string) =>
      t.startsWith('<') ? `${a}<${fix(t.slice(1, -1))}>${b}` : `${a}${fix(t)}${b}`,
    )
    .replace(/^(\s{0,3}\[[^\]]+\]:\s*)(\S+)/gm, (_m, a: string, t: string) => `${a}${fix(t)}`);
}

function renameInToc(entries: TocEntry[], from: string, to: string): TocEntry[] {
  return entries.map((e) => ({
    ...e,
    ...(e.file === from ? { file: to } : {}),
    ...(e.children ? { children: renameInToc(e.children, from, to) } : {}),
  }));
}

export function updatePage(root: string, req: PageUpdate, drafts?: PageDrafts): PageUpdateResult {
  const p = loadProject(root);
  const file = req.path;
  const full = safeJoin(p.sourceDir, file);
  if (!full || !file.endsWith('.md') || !existsSync(full)) throw new PageError(400, 'pagina non trovata');
  const page = p.pages.find((x) => x.file === file);
  if (!page) throw new PageError(400, 'questa pagina non è nell’indice del documento');
  if (drafts?.has(file)) throw new PageError(409, 'la pagina ha modifiche non salvate: salvale o scartale prima di cambiare titolo, descrizione o indirizzo');
  const isRoot = file === p.toc.root;
  let source = readFileSync(full, 'utf8');
  const fm = readFrontmatter(source, file);
  if (fm.problems.length) throw new PageError(400, fm.problems.map((x) => x.message).join('; '));

  // titolo: la riga # e il frontmatter
  const patch: Record<string, unknown> = {};
  if (req.title !== undefined) {
    const title = req.title.replace(/\s+/g, ' ').trim();
    if (!title) throw new PageError(400, 'serve un titolo');
    const h1 = findH1(source, file);
    if (h1 && h1.text !== title) {
      const lines = source.split('\n');
      if (!/^#\s/.test(lines[h1.line - 1] ?? '')) throw new PageError(400, 'il titolo della pagina non è nella forma "# Titolo": modificalo dal sorgente');
      lines[h1.line - 1] = `# ${escapeText(title)}`;
      source = lines.join('\n');
    } else if (!h1) {
      throw new PageError(400, 'la pagina non ha un titolo # da aggiornare');
    }
    patch.title = title;
  }
  if (req.description !== undefined) patch.description = req.description.replace(/\s+/g, ' ').trim();

  // indirizzo
  const oldSlug = page.slug;
  const oldBase = oldSlug.split('/').pop()!;
  const newBase = (req.slug ?? oldBase).trim();
  let newFile = file;
  if (isRoot) {
    if (newBase !== oldBase) throw new PageError(400, 'la pagina iniziale ha sempre lo stesso indirizzo');
  } else {
    if (!SLUG_RE.test(newBase)) throw new PageError(400, 'l’indirizzo può avere solo lettere minuscole, cifre e trattini');
    if (RESERVED.has(newBase)) throw new PageError(400, `"${newBase}" è un indirizzo riservato al sito`);
    patch.slug = newBase;
    if (newBase !== oldBase) {
      newFile = posix.join(posix.dirname(file), `${newBase}.md`);
      const newSlug = slugOf(newFile);
      if (p.pages.some((x) => x.slug === newSlug)) throw new PageError(409, `esiste già una pagina con l’indirizzo "${newBase}"`);
      if (existsSync(safeJoin(p.sourceDir, newFile)!)) throw new PageError(409, `esiste già il file ${newFile}`);
      patch.previous_slugs = [...new Set([oldBase, ...(fm.data.previous_slugs ?? [])])].filter((s) => s !== newBase);
    }
  }
  source = writeFrontmatter(source, patch);

  const linksUpdated: string[] = [];
  if (newFile !== file) {
    const newFull = safeJoin(p.sourceDir, newFile)!;
    renameSync(full, newFull);
    writeFileSync(newFull, source);

    // indice e redirect
    const tocFile = join(p.sourceDir, 'toc.json');
    const toc = JSON.parse(readFileSync(tocFile, 'utf8'));
    toc.chapters = renameInToc(toc.chapters, file, newFile);
    if (Array.isArray(toc.hidden)) toc.hidden = toc.hidden.map((h: string) => (h === file ? newFile : h));
    const newSlug = slugOf(newFile);
    const dir = dirOf(newSlug);
    const redirects: Record<string, string> = { ...(toc.redirects ?? {}) };
    for (const k of Object.keys(redirects)) if (redirects[k] === oldSlug) redirects[k] = newSlug;
    redirects[oldSlug] = newSlug;
    for (const prev of (patch.previous_slugs as string[]) ?? []) redirects[`${dir}${prev}`] = newSlug;
    delete redirects[newSlug];
    toc.redirects = Object.fromEntries(Object.entries(redirects).sort(([a], [b]) => a.localeCompare(b)));
    writeFileSync(tocFile, JSON.stringify(toc, null, 2) + '\n');

    // link al vecchio file nelle altre pagine e nelle bozze
    for (const other of p.markdownFiles) {
      if (other === file) continue;
      const f = safeJoin(p.sourceDir, other);
      if (!f || !existsSync(f)) continue;
      const before = readFileSync(f, 'utf8');
      const after = rewriteLinks(before, other, file, newFile);
      if (after !== before) {
        writeFileSync(f, after);
        linksUpdated.push(other);
      }
    }
    for (const d of drafts?.list() ?? []) {
      const after = rewriteLinks(d.content, d.path, file, newFile);
      if (after !== d.content) drafts!.update(d.path, after);
    }
    return { path: newFile, slug: newSlug, renamed: true, linksUpdated };
  }
  writeFileSync(full, source);
  return { path: file, slug: oldSlug, renamed: false, linksUpdated };
}
