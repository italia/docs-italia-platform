/**
 * Valutazione (todo.md, 7.5): per ogni domanda di domande.json, la posizione
 * del primo frammento atteso nei risultati. Misure: recall@1, recall@5 e MRR
 * (sui primi 10), per le tre modalità di ricerca.
 *
 *   bun valuta.ts [--dettaglio]
 *
 * Un frammento è "atteso" se è del documento indicato e, quando indicati,
 * della pagina e con un'ancora che contiene il testo dato.
 */
import { readFileSync } from 'node:fs';
import { connect } from './src/db.ts';
import { localEmbedder } from './src/embed.ts';
import { search, type Hit, type Mode } from './src/search.ts';

interface Expected { document: string; page?: string; anchor?: string }
interface Question { q: string; lingua?: string; attese: Expected[] }

const questions: Question[] = JSON.parse(readFileSync(new URL('./domande.json', import.meta.url), 'utf8'));
const detail = process.argv.includes('--dettaglio');

const sql = connect();
const embedder = await localEmbedder();

// Ogni attesa deve corrispondere ad almeno un frammento indicizzato, altrimenti la domanda è sbagliata.
for (const q of questions)
  for (const e of q.attese) {
    const [{ n }] = await sql`select count(*)::int as n from rag_chunk where document = ${e.document}
      and (${e.page ?? null}::text is null or page = ${e.page ?? null}) and (${e.anchor ?? null}::text is null or anchor like ${'%' + (e.anchor ?? '') + '%'})`;
    if (!n) throw new Error(`Nessun frammento per ${JSON.stringify(e)} (domanda: ${q.q})`);
  }

const matches = (h: Hit, e: Expected) =>
  h.document === e.document && (!e.page || h.page === e.page) && (!e.anchor || h.anchor.includes(e.anchor));

const modes: Mode[] = ['testo', 'vettori', 'ibrida'];
const groups = [
  { name: 'tutte', filter: (_: Question) => true },
  { name: 'italiano', filter: (q: Question) => (q.lingua ?? 'it') === 'it' },
  { name: 'inglese', filter: (q: Question) => q.lingua === 'en' },
];
const ranks: Record<Mode, (number | null)[]> = { testo: [], vettori: [], ibrida: [] };

for (const q of questions) {
  const line: string[] = [];
  for (const mode of modes) {
    const hits = await search(sql, embedder, q.q, { mode, limit: 10 });
    const i = hits.findIndex((h) => q.attese.some((e) => matches(h, e)));
    ranks[mode].push(i < 0 ? null : i + 1);
    line.push(`${mode} ${i < 0 ? '–' : i + 1}`);
  }
  if (detail) console.log(`${line.map((s) => s.padEnd(10)).join(' ')}  ${q.q}`);
}

const metrics = (rs: (number | null)[]) => ({
  r1: rs.filter((r) => r === 1).length / rs.length,
  r5: rs.filter((r) => r != null && r <= 5).length / rs.length,
  mrr: rs.reduce((s: number, r) => s + (r ? 1 / r : 0), 0) / rs.length,
});
const pct = (x: number) => `${(x * 100).toFixed(0)}%`.padStart(5);

console.log(`\nModello: ${embedder.model} · ${questions.length} domande\n`);
console.log('Gruppo     Modalità   recall@1  recall@5   MRR');
for (const g of groups) {
  const idx = questions.map((q, i) => (g.filter(q) ? i : -1)).filter((i) => i >= 0);
  for (const mode of modes) {
    const m = metrics(idx.map((i) => ranks[mode][i]));
    console.log(`${`${g.name} (${idx.length})`.padEnd(10)} ${mode.padEnd(10)} ${pct(m.r1)}     ${pct(m.r5)}    ${m.mrr.toFixed(2)}`);
  }
}
await sql.close();
