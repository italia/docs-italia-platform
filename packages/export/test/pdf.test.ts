/** Server locale da cui Chromium legge il sito durante l'esportazione in PDF. */
import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '../src/pdf.ts';

test('un indirizzo con codifica percentuale non valida dà 404 e il server resta attivo', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'docs-italia-pdf-'));
  writeFileSync(join(dir, 'index.html'), 'indice');
  const site = await serve(dir);
  try {
    expect((await fetch(`${site.url}sconto-100%.png`)).status).toBe(404);
    expect(await (await fetch(`${site.url}index.html`)).text()).toBe('indice');
  } finally {
    await site.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
