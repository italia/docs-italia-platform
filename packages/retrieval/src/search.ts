/**
 * Ricerca per parole sulle sezioni delle build pubblicate: full-text di
 * PostgreSQL in italiano (todo.md, 6.4 e 7.4). La usano il sito (/api/search)
 * e il server MCP (search_docs).
 *
 * Per impostazione predefinita cerca solo la versione predefinita di ogni
 * documento (default_version_id, migrazione 002); con `version` una versione
 * precisa di un documento. Le versioni ritirate e archiviate restano fuori.
 */
import type { SQL } from 'bun';

export interface SearchHit {
  publisher: string;
  project: string | null;
  document: string;
  documentName: string;
  language: string;
  version: string;
  versionKind: string;
  /** la versione del risultato è la predefinita del documento */
  isDefault: boolean;
  page: string;
  anchor: string;
  title: string;
  path: string[];
  snippet: string;
  /** testo completo della sezione, solo con `body: true` */
  body?: string;
  rank: number;
}

export interface SearchOptions {
  publisher?: string;
  document?: string;
  /** slug di una versione del documento, o un alias (stabile, bozza…); richiede `document` */
  version?: string;
  limit?: number;
  /**
   * "all" (predefinito, il sito): sezioni con tutte le parole, sintassi di
   * websearch (virgolette, OR, -parola). "any": sezioni con almeno una parola,
   * ordinate dando peso a quante ne contengono, al titolo e a sezioni non
   * lunghissime. Serve alle domande scritte per esteso (assistenti, MCP): con
   * "all" le trovano solo le poche sezioni enormi che contengono ogni parola.
   */
  match?: 'all' | 'any';
  /** restituisce anche il testo completo della sezione, e salta le sezioni senza testo */
  body?: boolean;
}

const DEFAULT_ALIASES = new Set(['stabile', 'stable']);
const DRAFT_ALIASES = new Set(['bozza', 'draft']);

/** Apostrofi e virgolette tipografici come quelli dritti: chi cerca scrive "dell'Interno". */
export const normalizeQuery = (q: string) => q.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').trim();

export async function search(sql: SQL, q: string, opts: SearchOptions = {}): Promise<SearchHit[]> {
  const query = normalizeQuery(q);
  if (!query) return [];
  const limit = Math.max(1, Math.min(opts.limit ?? 20, 100));
  const any = opts.match === 'any';
  const v = opts.version?.toLowerCase();
  // null: versione predefinita; altrimenti lo slug cercato
  const version = !v || DEFAULT_ALIASES.has(v) ? null : DRAFT_ALIASES.has(v) ? 'bozza' : opts.version!;
  if (version && !opts.document) throw new Error('per cercare in una versione precisa serve anche il documento');
  // "any": OR dei lessemi italiani della domanda (già ridotti alla radice, quindi
  // con la configurazione "simple", che non li trasforma di nuovo); il rango
  // diviso per 1 + log(lunghezza), perché le sezioni enormi non vincano sempre
  return sql`
    with q as (
      select case when ${any}
        then (select to_tsquery('simple', string_agg('''' || replace(replace(lexeme, '\\', '\\\\'), '''', '''''') || '''', ' | '))
              from unnest(to_tsvector('italian', ${query})))
        else websearch_to_tsquery('italian', ${query}) end as tsq
    )
    select p.slug as publisher, pr.slug as project, d.slug as document, d.name as "documentName", d.language,
      v.slug as version, v.kind as "versionKind", v.id = default_version_id(d.id) as "isDefault",
      s.page, s.anchor, s.title, s.path,
      ts_headline('italian', s.body, q.tsq, 'MaxFragments=2, MinWords=8, MaxWords=24, StartSel=<mark>, StopSel=</mark>') as snippet,
      case when ${opts.body ?? false} then s.body end as body,
      case when ${any} then ts_rank(s.tsv, q.tsq, 1) else ts_rank(s.tsv, q.tsq) end as rank
    from q, search_section s
    join version v on v.id = s.version_id and v.active and v.published_build_id = s.build_id and v.kind <> 'archived'
    join document d on d.id = s.document_id and d.active
    left join project pr on pr.id = d.project_id
    join publisher p on p.slug = d.repo_owner
    where s.tsv @@ q.tsq
      and (not ${opts.body ?? false} or s.body <> '')
      and (${opts.publisher ?? null}::text is null or p.slug = ${opts.publisher ?? null})
      and (${opts.document ?? null}::text is null or d.slug = ${opts.document ?? null})
      and (case when ${version}::text is null then v.id = default_version_id(d.id) else v.slug = ${version} end)
    order by rank desc
    limit ${limit}`;
}
