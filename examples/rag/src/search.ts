/**
 * Ricerca ibrida (todo.md, 7.3): vettori e full-text italiano fusi con
 * Reciprocal Rank Fusion. Il full-text serve per sigle, articoli e nomi di
 * campi (PDND, art. 64-bis, client_assertion), che gli embedding trovano male;
 * i vettori per le domande scritte con parole diverse da quelle del documento.
 */
import { vectorLiteral, type Db } from './db.ts';
import type { Embedder } from './embed.ts';

export type Mode = 'ibrida' | 'vettori' | 'testo';

export interface Hit {
  document: string;
  documentName: string;
  version: string;
  id: string;
  page: string;
  anchor: string;
  path: string[];
  /** URL canonico con ancora, da citare. */
  url: string;
  text: string;
  tokens: number;
  score: number;
  /** Posizione nelle due classifiche prima della fusione (null: non trovato da quella). */
  rankVector: number | null;
  rankText: number | null;
}

export interface SearchOptions {
  mode?: Mode;
  limit?: number;
  document?: string;
  /** Candidati presi da ciascuna classifica prima della fusione. */
  pool?: number;
  /** Peso della classifica full-text nella fusione (quella vettoriale vale 1). */
  textWeight?: number;
}

const RRF_K = 60;
/** Misurato con valuta.ts: a pari peso il full-text, con "o" tra le parole, porta rumore. */
export const TEXT_WEIGHT = Number(process.env.RAG_PESO_TESTO ?? 0.2);
/** Normalizzazione di ts_rank_cd: 1 divide per il logaritmo della lunghezza, così i frammenti lunghi non vincono sempre. */
const RANK_NORM = Number(process.env.RAG_NORM ?? 1);

/** Apostrofi e virgolette tipografici come quelli dritti (come normalizeText del pacchetto retrieval). */
export const normalizeQuery = (s: string) =>
  s.normalize('NFC').replace(/[‘’ʼ]/g, "'").replace(/[“”«»]/g, '"').trim();

export async function search(sql: Db, embedder: Embedder, q: string, opts: SearchOptions = {}): Promise<Hit[]> {
  const query = normalizeQuery(q);
  if (!query) return [];
  const mode = opts.mode ?? 'ibrida';
  const limit = Math.min(opts.limit ?? 5, 50);
  const pool = opts.pool ?? 40;
  const useVec = mode !== 'testo';
  const useText = mode !== 'vettori';
  const vec = useVec ? vectorLiteral(await embedder.query(query)) : null;
  const d = embedder.dims;
  const textWeight = Number(opts.textWeight ?? TEXT_WEIGHT);

  // Il full-text con "o" tra le parole, non "e": una domanda intera in
  // linguaggio naturale non ha quasi mai tutte le parole nello stesso frammento.
  const rows = await sql.unsafe(
    `
    with vec as (
      select c.document, c.id, row_number() over (order by e.vec::vector(${d}) <=> $1::vector(${d})) as r
      from rag_chunk c
      join rag_embedding e on e.hash = c.hash and e.model = $2
      where $5::boolean and ($4::text is null or c.document = $4)
      order by e.vec::vector(${d}) <=> $1::vector(${d})
      limit $6
    ),
    q as (select nullif(replace(plainto_tsquery('italian', $3)::text, ' & ', ' | '), '')::tsquery as q),
    txt as (
      select c.document, c.id, row_number() over (order by ts_rank_cd(c.tsv, q.q, ${RANK_NORM}) desc) as r
      from rag_chunk c, q
      where $7::boolean and q.q is not null and c.tsv @@ q.q and ($4::text is null or c.document = $4)
      order by ts_rank_cd(c.tsv, q.q, ${RANK_NORM}) desc
      limit $6
    ),
    fused as (
      select coalesce(vec.document, txt.document) as document, coalesce(vec.id, txt.id) as id,
        vec.r as rank_vector, txt.r as rank_text,
        coalesce(1.0 / (${RRF_K} + vec.r), 0) + coalesce(${textWeight}::float8 / (${RRF_K} + txt.r), 0) as score
      from vec full join txt on vec.document = txt.document and vec.id = txt.id
    )
    select f.document, d.name as document_name, d.version, c.id, c.page, c.anchor, c.path,
      d.base_url || c.url as url, c.text, c.tokens, f.score::float8 as score, f.rank_vector, f.rank_text
    from fused f
    join rag_chunk c on c.document = f.document and c.id = f.id
    join rag_document d on d.slug = f.document
    order by f.score desc, c.document, c.ord
    limit $8`,
    [vec ?? vectorLiteral(new Array(d).fill(0)), embedder.model, query, opts.document ?? null, useVec, pool, useText, limit],
  );
  return rows.map((r: Record<string, unknown>) => ({
    document: r.document,
    documentName: r.document_name,
    version: r.version,
    id: r.id,
    page: r.page,
    anchor: r.anchor,
    path: r.path,
    url: r.url,
    text: r.text,
    tokens: r.tokens,
    score: Number(r.score),
    rankVector: r.rank_vector == null ? null : Number(r.rank_vector),
    rankText: r.rank_text == null ? null : Number(r.rank_text),
  })) as Hit[];
}
