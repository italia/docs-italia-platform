/**
 * Indice in PostgreSQL con pgvector (todo.md, 7.3), in un database a parte
 * (predefinito docs_italia_rag) per non toccare quello del server.
 *
 * - rag_chunk: i frammenti di chunks.jsonl, con il full-text in italiano.
 * - rag_embedding: un vettore per contenuto e modello, non per versione.
 *   Versioni diverse con lo stesso testo condividono il vettore (stesso hash).
 * - Un indice HNSW parziale per modello: un modello nuovo si affianca al
 *   vecchio e il passaggio avviene quando i suoi vettori sono completi.
 */
import { SQL } from 'bun';

export type Db = SQL;

export const connect = (url = process.env.RAG_DATABASE_URL ?? 'postgres://localhost/docs_italia_rag') => new SQL(url, { max: 4 });

export async function setup(sql: Db) {
  await sql.unsafe(`
    create extension if not exists vector;
    create table if not exists rag_document (
      slug text primary key,
      name text not null,
      publisher text,
      version text not null,
      base_url text not null,
      tags text[] not null default '{}'
    );
    create table if not exists rag_chunk (
      document text not null references rag_document on delete cascade,
      id text not null,
      ord int not null,
      hash text not null,
      page text not null,
      anchor text not null,
      path text[] not null,
      url text not null,
      text text not null,
      tokens int not null,
      tsv tsvector generated always as (to_tsvector('italian', text)) stored,
      primary key (document, id)
    );
    create index if not exists rag_chunk_tsv on rag_chunk using gin (tsv);
    create index if not exists rag_chunk_hash on rag_chunk (hash);
    create table if not exists rag_embedding (
      hash text not null,
      model text not null,
      vec vector not null,
      primary key (hash, model)
    );
  `);
}

/** Nome dell'indice HNSW del modello; i nomi dei modelli hanno "/" e "-". */
const indexName = (model: string) => `rag_embedding_hnsw_${model.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;

export async function ensureModelIndex(sql: Db, model: string, dims: number) {
  const lit = model.replace(/'/g, "''");
  await sql.unsafe(`create index if not exists ${indexName(model)} on rag_embedding using hnsw ((vec::vector(${dims})) vector_cosine_ops) where model = '${lit}'`);
}

export const vectorLiteral = (v: number[]) => `[${v.map((x) => x.toFixed(6)).join(',')}]`;
