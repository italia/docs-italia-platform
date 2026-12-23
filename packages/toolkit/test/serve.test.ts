/** Server statico usato da anteprima e studio. */
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sendFile } from '../src/serve.ts';

let dir: string;
let server: Server;
let base: string;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'docs-italia-serve-'));
  writeFileSync(join(dir, 'index.html'), 'indice');
  writeFileSync(join(dir, 'perché.html'), 'perché');
  server = createServer((req, res) => {
    // un'eccezione qui terminerebbe il processo dell'anteprima: nel test diventa un 500
    try {
      if (!sendFile(res, dir, (req.url ?? '/').slice(1))) res.writeHead(404).end();
    } catch {
      res.writeHead(500).end();
    }
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.close();
  rmSync(dir, { recursive: true, force: true });
});

test('indice e nomi con caratteri codificati', async () => {
  expect(await (await fetch(`${base}/?x=1`)).text()).toBe('indice');
  expect(await (await fetch(`${base}/perch%C3%A9.html`)).text()).toBe('perché');
});

test('una codifica percentuale non valida è un file non trovato', async () => {
  expect((await fetch(`${base}/%E0`)).status).toBe(404);
  expect((await fetch(`${base}/sconto-100%.png`)).status).toBe(404);
});
