/**
 * Operazioni Git locali. Il PoC non fa mai push: lavora solo sui branch locali.
 * L'unica operazione di rete è il clone (studio desktop), solo da https.
 */
import { execFile } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { promisify } from 'node:util';

const run = promisify(execFile);

/** Output di git così com'è: serve dove anche gli spazi iniziali contano. */
async function gitRaw(cwd: string, args: string[]): Promise<string> {
  try {
    const { stdout } = await run('git', args, { cwd, maxBuffer: 10 * 1024 * 1024 });
    return stdout;
  } catch (e) {
    // il messaggio di git (stderr) dice cosa è andato storto; "Command failed" no
    const err = e as { stderr?: string; stdout?: string; message: string };
    const msg = (err.stderr || err.stdout || '').trim().split('\n').filter(Boolean).at(-1);
    throw new Error(msg ? `git: ${msg}` : err.message);
  }
}

const git = async (cwd: string, args: string[]): Promise<string> => (await gitRaw(cwd, args)).trim();

export interface GitInfo {
  isRepo: boolean;
  /** radice del repository che contiene la cartella, se non è la cartella stessa */
  outerRepo?: string;
  branch?: string;
  commit?: string;
  dirty?: boolean;
  tag?: string;
}

/**
 * Informazioni sul repository. La cartella del documento deve essere la radice
 * del repository: se è solo una sottocartella di un repository più grande
 * (come nel PoC), le operazioni Git finirebbero su quel repository, quindi
 * vengono disattivate.
 */
export async function gitInfo(cwd: string): Promise<GitInfo> {
  try {
    const top = await git(cwd, ['rev-parse', '--show-toplevel']);
    if (realpathSync(top) !== realpathSync(cwd)) return { isRepo: false, outerRepo: top };
  } catch {
    return { isRepo: false };
  }
  const branch = await git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']).catch(() => undefined);
  const commit = await git(cwd, ['rev-parse', 'HEAD']).catch(() => undefined);
  const dirty = (await git(cwd, ['status', '--porcelain', '--', '.']).catch(() => '')).length > 0;
  const tag = await git(cwd, ['describe', '--tags', '--exact-match']).catch(() => undefined);
  return { isRepo: true, branch, commit, dirty, tag };
}

export interface GitStatusEntry {
  path: string;
  status: string;
}

/**
 * Voci di `git status --porcelain=v1 -z`: due caratteri di stato (il primo può
 * essere uno spazio), uno spazio e il percorso. Con -z i percorsi con spazi o
 * lettere accentate non sono tra virgolette; per un file rinominato il vecchio
 * percorso è la voce successiva.
 */
function parseStatus(out: string): GitStatusEntry[] {
  const fields = out.split('\0').filter(Boolean);
  const entries: GitStatusEntry[] = [];
  for (let i = 0; i < fields.length; i++) {
    const code = fields[i].slice(0, 2);
    const path = fields[i].slice(3);
    entries.push({ status: code.trim(), path: /[RC]/.test(code) ? `${fields[++i]} -> ${path}` : path });
  }
  return entries;
}

export async function gitStatus(cwd: string): Promise<{ branch?: string; branches: string[]; changes: GitStatusEntry[] }> {
  const info = await gitInfo(cwd);
  if (!info.isRepo) return { branches: [], changes: [] };
  const branches = (await git(cwd, ['branch', '--format=%(refname:short)'])).split('\n').filter(Boolean);
  const changes = parseStatus(await gitRaw(cwd, ['status', '--porcelain=v1', '-z', '--', '.']));
  return { branch: info.branch, branches, changes };
}

export async function gitDiff(cwd: string, path?: string): Promise<string> {
  return git(cwd, ['diff', '--no-color', '--', path ?? '.']);
}

const BRANCH_RE = /^[a-z0-9][a-z0-9._/-]{0,80}$/i;

async function requireOwnRepo(cwd: string) {
  const info = await gitInfo(cwd);
  if (!info.isRepo) {
    throw new Error(
      info.outerRepo
        ? `la cartella del documento è dentro il repository ${info.outerRepo}: le operazioni Git sono disattivate (esegui "git init" nella cartella del documento)`
        : 'la cartella del documento non è un repository Git',
    );
  }
}

export async function gitCheckout(cwd: string, branch: string, create: boolean): Promise<void> {
  if (!BRANCH_RE.test(branch) || branch.includes('..')) throw new Error(`nome di branch non valido: "${branch}"`);
  await requireOwnRepo(cwd);
  await git(cwd, create ? ['switch', '-c', branch] : ['switch', branch]);
}

export interface GitIdentity {
  name: string;
  email: string;
}

/**
 * Commit di tutte le modifiche della cartella. Con `identity` il commit è a
 * quel nome, anche come committer: serve a chi non ha mai configurato
 * `user.name` e `user.email` (lo studio desktop li chiede una volta sola).
 */
export async function gitCommit(cwd: string, message: string, author?: GitIdentity, identity?: GitIdentity): Promise<string> {
  if (!message.trim()) throw new Error('serve un messaggio di commit');
  await requireOwnRepo(cwd);
  await git(cwd, ['add', '--all', '--', '.']);
  if (!(await git(cwd, ['status', '--porcelain', '--', '.']))) throw new Error('nessuna modifica da salvare: i file sono uguali all’ultimo commit');
  const config = identity ? ['-c', `user.name=${identity.name}`, '-c', `user.email=${identity.email}`] : [];
  const args = [...config, 'commit', '-m', message];
  if (author) args.push(`--author=${author.name} <${author.email}>`);
  await git(cwd, args);
  return git(cwd, ['rev-parse', 'HEAD']);
}

/** Versione del comando git di sistema, o undefined se non è installato. */
export async function gitVersion(): Promise<string | undefined> {
  try {
    const { stdout } = await run('git', ['--version'], { timeout: 10_000 });
    return stdout.trim().replace(/^git version\s*/, '');
  } catch {
    return undefined;
  }
}

/** Nome ed email configurati in Git (globali o del repository), se ci sono. */
export async function gitConfiguredIdentity(cwd?: string): Promise<Partial<GitIdentity>> {
  const get = (key: string) =>
    run('git', ['config', '--get', key], { cwd })
      .then((r) => r.stdout.trim() || undefined)
      .catch(() => undefined);
  return { name: await get('user.name'), email: await get('user.email') };
}

/**
 * Indirizzo di un repository da clonare: solo https, senza credenziali
 * nell'URL. Gli altri protocolli (ssh, file, ext::) restano fuori: lo studio
 * desktop è pensato per chi non ha chiavi SSH, e ext:: esegue comandi.
 */
export function parseCloneUrl(input: string): { url: string; name: string } {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    throw new Error(`indirizzo non valido: "${input}"`);
  }
  if (u.protocol !== 'https:') throw new Error("serve un indirizzo https (ad esempio https://github.com/organizzazione/documento)");
  if (u.username || u.password) throw new Error("togli nome utente e password dall'indirizzo");
  const parts = u.pathname.replace(/\/+$/, '').replace(/\.git$/, '').split('/').filter(Boolean);
  const name = parts.at(-1);
  if (!name || parts.length < 2 || !/^[A-Za-z0-9._-]+$/.test(name) || name.startsWith('.')) throw new Error(`indirizzo di repository non riconosciuto: "${input}"`);
  u.hash = '';
  u.search = '';
  return { url: u.toString(), name };
}

/** Crea un repository nella cartella, con `main` come branch iniziale. */
export async function gitInit(cwd: string): Promise<void> {
  await git(cwd, ['init', '-q', '-b', 'main']);
}

/** Clona un repository in `dest`, che non deve esistere. */
export async function gitClone(url: string, dest: string): Promise<void> {
  const parsed = parseCloneUrl(url);
  // GIT_TERMINAL_PROMPT=0: un repository privato fallisce subito invece di aspettare una password sul terminale
  await run('git', ['clone', '--', parsed.url, dest], {
    timeout: 10 * 60_000,
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  }).catch((e: { stderr?: string; message: string }) => {
    const msg = (e.stderr ?? '').trim().split('\n').filter(Boolean).at(-1) ?? e.message;
    throw new Error(`clone non riuscito: ${msg}`);
  });
}

export async function gitLog(cwd: string, n = 10): Promise<Array<{ commit: string; date: string; author: string; subject: string }>> {
  const out = await git(cwd, ['log', `-${n}`, '--format=%H%x1f%cI%x1f%an%x1f%s']).catch(() => '');
  return out
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [commit, date, author, subject] = l.split('\x1f');
      return { commit, date, author, subject };
    });
}
