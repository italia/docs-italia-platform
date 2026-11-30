/**
 * Ricerca dalla riga di comando.
 *
 *   bun cerca.ts "come ottiene un voucher il fruitore?" [--modo ibrida|vettori|testo] [--documento lg-pdnd-docs] [-n 5] [--testo]
 */
import { parseArgs } from 'node:util';
import { connect } from './src/db.ts';
import { localEmbedder } from './src/embed.ts';
import { search, type Mode } from './src/search.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    modo: { type: 'string', default: 'ibrida' },
    documento: { type: 'string' },
    n: { type: 'string', short: 'n', default: '5' },
    testo: { type: 'boolean', default: false },
  },
});
const q = positionals.join(' ');
if (!q) {
  console.error('Uso: bun cerca.ts "<domanda>" [--modo ibrida|vettori|testo] [--documento <slug>] [-n 5] [--testo]');
  process.exit(1);
}

const sql = connect();
const embedder = await localEmbedder();
const t0 = Date.now();
const hits = await search(sql, embedder, q, { mode: values.modo as Mode, document: values.documento, limit: Number(values.n) });
console.log(`${hits.length} risultati in ${Date.now() - t0} ms (${values.modo})\n`);
for (const [i, h] of hits.entries()) {
  const ranks = `vettori ${h.rankVector ?? '–'} · testo ${h.rankText ?? '–'}`;
  console.log(`${i + 1}. ${h.path.join(' › ')}`);
  console.log(`   ${h.documentName} (${h.version}) · ${ranks} · ${h.score.toFixed(4)}`);
  console.log(`   ${h.url}`);
  if (values.testo) console.log('\n' + h.text.split('\n').map((l) => '   │ ' + l).join('\n'));
  console.log();
}
await sql.close();
