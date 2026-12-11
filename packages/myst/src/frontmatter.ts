/**
 * Frontmatter delle pagine: il blocco YAML tra due righe `---` in cima al file.
 *
 *     ---
 *     title: Presentare la richiesta
 *     description: Come si presenta la richiesta e quali documenti servono.
 *     slug: presentare-la-richiesta
 *     previous_slugs: [richiesta, domanda]
 *     ---
 *
 * myst-parser lo restituisce come primo nodo `code` (lang yaml): la
 * risoluzione lo toglie dall'albero e l'editor visuale non lo mostra come
 * blocco. La scrittura conserva commenti, ordine e campi sconosciuti, e il
 * resto del file resta identico.
 */
import { parseDocument } from 'yaml';
import { PageFrontmatterSchema, type GenericNode, type PageFrontmatter, type Problem } from '@docs-italia/schema';

const FM = /^---[ \t]*\r?\n([\s\S]*?)(?:\r?\n)?---[ \t]*(?:\r?\n|$)/;

export interface FrontmatterRead {
  data: PageFrontmatter;
  /** righe occupate dal blocco, comprese le due `---`; 0 se non c'è */
  lines: number;
  problems: Problem[];
}

export function readFrontmatter(source: string, file = 'file.md'): FrontmatterRead {
  const m = FM.exec(source);
  if (!m) return { data: {}, lines: 0, problems: [] };
  const lines = m[0].replace(/\r?\n$/, '').split('\n').length;
  let raw: unknown;
  try {
    const doc = parseDocument(m[1]);
    if (doc.errors.length) throw new Error(doc.errors[0]!.message);
    raw = doc.toJS() ?? {};
  } catch (e) {
    return { data: {}, lines, problems: [{ level: 'errore', file, line: 1, code: 'frontmatter', message: `frontmatter non valido: ${(e as Error).message}` }] };
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { data: {}, lines, problems: [{ level: 'errore', file, line: 1, code: 'frontmatter', message: 'il frontmatter deve essere un elenco di campi (chiave: valore)' }] };
  }
  const r = PageFrontmatterSchema.safeParse(raw);
  if (!r.success) {
    return {
      data: {},
      lines,
      problems: r.error.issues.map((i) => ({ level: 'errore' as const, file, line: 1, code: 'frontmatter', message: `frontmatter, campo "${i.path.join('.')}": ${i.message}` })),
    };
  }
  return { data: r.data, lines, problems: [] };
}

/** Righe del frontmatter in testa al sorgente (0 se non c'è). */
export const frontmatterLines = (source: string) => readFrontmatter(source).lines;

/** Il nodo con cui myst-parser rappresenta il frontmatter, se è il primo figlio. */
export function isFrontmatterNode(node: GenericNode | undefined, source: string): boolean {
  return Boolean(node && node.type === 'code' && node.lang === 'yaml' && node.position?.start?.line === 1 && FM.test(source));
}

/**
 * Imposta o toglie campi del frontmatter. `undefined`, stringa vuota o elenco
 * vuoto tolgono il campo; se non resta nessun campo il blocco sparisce.
 */
export function writeFrontmatter(source: string, patch: Record<string, unknown>): string {
  const m = FM.exec(source);
  const doc = parseDocument(m ? m[1] : '');
  if (doc.errors.length) throw new Error(`frontmatter non valido: ${doc.errors[0]!.message}`);
  if (!doc.contents || doc.contents.constructor.name !== 'YAMLMap') doc.contents = doc.createNode({}) as typeof doc.contents;
  for (const [key, value] of Object.entries(patch)) {
    const empty = value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
    if (empty) doc.delete(key);
    else doc.set(key, doc.createNode(value, { flow: Array.isArray(value) }));
  }
  const body = m ? source.slice(m[0].length) : source;
  const map = doc.toJS() as Record<string, unknown> | null;
  if (!map || Object.keys(map).length === 0) return m ? body.replace(/^\r?\n/, '') : source;
  const yaml = doc.toString({ lineWidth: 0, flowCollectionPadding: false });
  // senza frontmatter: il blocco nuovo e una riga vuota prima del testo
  return `---\n${yaml}---\n${m ? body : `\n${body}`}`;
}
