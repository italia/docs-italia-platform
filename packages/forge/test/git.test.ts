import { afterAll, beforeAll, expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gitStatus } from '../src/git.ts';

let dir: string;
const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Prova', '-c', 'user.email=prova@example.org', ...args], { cwd: dir });

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'docs-italia-git-'));
  git('init', '-q', '-b', 'main');
  for (const f of ['alfa.md', 'perché.md', 'vecchio.md']) writeFileSync(join(dir, f), `testo di ${f}\n`);
  git('add', '--all');
  git('commit', '-q', '-m', 'inizio');
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

test('stato: i percorsi dei file modificati sono interi e senza virgolette', async () => {
  appendFileSync(join(dir, 'alfa.md'), 'modifica\n');
  appendFileSync(join(dir, 'perché.md'), 'modifica\n');
  git('mv', 'vecchio.md', 'nuovo.md');
  writeFileSync(join(dir, 'con spazio.md'), 'nuovo\n');

  const { branch, changes } = await gitStatus(dir);
  expect(branch).toBe('main');
  expect([...changes].sort((a, b) => a.path.localeCompare(b.path))).toEqual([
    { status: 'M', path: 'alfa.md' },
    { status: '??', path: 'con spazio.md' },
    { status: 'M', path: 'perché.md' },
    { status: 'R', path: 'vecchio.md -> nuovo.md' },
  ]);
});
