/**
 * Indicizza i pacchetti prodotti da `docs-italia build --bundle`.
 *
 *   bun indicizza.ts <cartella del pacchetto>...   (la cartella con manifest.json e chunks.jsonl)
 *
 * Calcola solo gli embedding dei frammenti nuovi (per hash e modello): una
 * seconda esecuzione sullo stesso testo non ricalcola nulla.
 * L'URL pubblico del documento viene dall'inventario dell'API di docs.italia.it.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Chunk } from '../../packages/schema/src/index.ts';
import { connect, ensureModelIndex, setup, vectorLiteral } from './src/db.ts';
import { localEmbedder } from './src/embed.ts';

const dirs = process.argv.slice(2);
if (!dirs.length) {
  console.error('Uso: bun indicizza.ts <cartella del pacchetto>...');
  process.exit(1);
}

const inventory: { slug: string; canonical_url?: string; default_version?: string }[] = JSON.parse(
  readFileSync(new URL('../../inventario/docs-italia-api-snapshot.json', import.meta.url), 'utf8'),
);

const sql = connect();
await setup(sql);
const t0 = Date.now();
const embedder = await localEmbedder();
await ensureModelIndex(sql, embedder.model, embedder.dims);
console.log(`Modello ${embedder.model} (${embedder.dims} dimensioni) caricato in ${Date.now() - t0} ms`);

for (const dir of dirs.map((d) => resolve(d))) {
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  const chunksFile = join(dir, 'chunks.jsonl');
  if (!existsSync(chunksFile)) throw new Error(`${dir}: manca chunks.jsonl`);
  const chunks: Chunk[] = readFileSync(chunksFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const slug: string = manifest.document.slug;
  const inv = inventory.find((d) => d.slug === slug);
  const baseUrl = inv?.canonical_url ?? `https://docs.italia.it/${slug}/`;
  const version = inv?.default_version ?? manifest.version.name;

  await sql.begin(async (tx) => {
    await tx`delete from rag_document where slug = ${slug}`;
    await tx`insert into rag_document (slug, name, publisher, version, base_url, tags)
      values (${slug}, ${manifest.document.name}, ${manifest.publisher?.name ?? null}, ${version}, ${baseUrl}, ${manifest.document.tags ?? []})`;
    for (const [ord, c] of chunks.entries()) {
      await tx`insert into rag_chunk (document, id, ord, hash, page, anchor, path, url, text, tokens)
        values (${slug}, ${c.id}, ${ord}, ${c.hash}, ${c.page}, ${c.anchor}, ${c.path}, ${encodeURI(c.url)}, ${c.text}, ${c.tokens})`;
    }
  });

  const have = new Set(
    (await sql`select hash from rag_embedding where model = ${embedder.model} and hash in ${sql(chunks.map((c) => c.hash))}`).map((r: { hash: string }) => r.hash),
  );
  const todo = [...new Map(chunks.filter((c) => !have.has(c.hash)).map((c) => [c.hash, c])).values()];
  const t1 = Date.now();
  const vecs = await embedder.passages(todo.map((c) => c.text));
  for (const [i, c] of todo.entries()) {
    await sql`insert into rag_embedding (hash, model, vec) values (${c.hash}, ${embedder.model}, ${vectorLiteral(vecs[i])}::vector)
      on conflict do nothing`;
  }
  console.log(`${slug}: ${chunks.length} frammenti, ${todo.length} embedding nuovi in ${Date.now() - t1} ms`);
}

const [{ n, e }] = await sql`select (select count(*) from rag_chunk)::int as n, (select count(*) from rag_embedding where model = ${embedder.model})::int as e`;
console.log(`Totale: ${n} frammenti, ${e} embedding per ${embedder.model}`);
await sql.close();
