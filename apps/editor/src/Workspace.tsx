/**
 * Studio desktop: elenco dei documenti.
 *
 * Ogni documento è la cartella di un repository Git. Si aggiunge scegliendo
 * una cartella già clonata, clonando un repository da un indirizzo https,
 * oppure creandolo dal modello di Docs Italia.
 * Da qui si impostano anche il nome e l'email dei commit, per chi non ha mai
 * configurato Git, e si controlla che Git sia installato.
 */
import { useCallback, useEffect, useState } from 'react';
import { workspaceApi, type WorkspaceData, type WorkspaceDocument } from './api';

const date = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

export function Workspace({ data, onOpen, onChanged }: { data: WorkspaceData; onOpen: (doc: WorkspaceDocument) => void; onChanged: () => Promise<unknown> }) {
  const [notice, setNotice] = useState<{ kind: 'errore' | 'ok'; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [folder, setFolder] = useState('');
  const [cloneUrl, setCloneUrl] = useState('');

  const act = async (label: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(label);
    setNotice(null);
    try {
      await fn();
      await onChanged();
      if (done) setNotice({ kind: 'ok', text: done });
      return true;
    } catch (e) {
      setNotice({ kind: 'errore', text: (e as Error).message });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const addFolder = async (path: string) => {
    if (await act('aggiungi', () => workspaceApi.add(path), 'Documento aggiunto.')) setFolder('');
  };
  const pick = async () => {
    try {
      const r = await workspaceApi.pick();
      if (r.path) await addFolder(r.path);
    } catch (e) {
      setNotice({ kind: 'errore', text: (e as Error).message });
    }
  };
  const clone = async () => {
    if (await act('clona', () => workspaceApi.clone(cloneUrl), 'Repository clonato e aggiunto.')) setCloneUrl('');
  };
  const remove = (d: WorkspaceDocument) => {
    if (!confirm(`Togliere "${d.name}" dall'elenco? La cartella resta sul disco, con le bozze non salvate.`)) return;
    void act('togli', () => workspaceApi.remove(d.id));
  };

  return (
    <main className="ws">
      <header className="studio-top">
        <strong>Docs Italia Studio</strong>
        <span className="opacity-90 text-sm">{data.git.available ? `Git ${data.git.version}` : 'Git non trovato'}</span>
      </header>

      <div className="ws-body">
        {!data.git.available && <GitMissing />}
        {notice && (
          <div className={notice.kind === 'errore' ? 'studio-notice' : 'ws-ok'} role={notice.kind === 'errore' ? 'alert' : 'status'}>
            <span>{notice.text}</span>
            <button className="ita-btn ita-btn-xs ita-btn-ghost" onClick={() => setNotice(null)} aria-label="Chiudi avviso">×</button>
          </div>
        )}

        <section aria-labelledby="ws-docs">
          <h1 id="ws-docs" className="text-2xl font-semibold mb-3">I tuoi documenti</h1>
          {data.documents.length === 0 ? (
            <p className="mb-6">Nessun documento ancora. Creane uno nuovo dal modello, aggiungi la cartella di un documento che hai già sul computer, oppure clona il suo repository da GitHub.</p>
          ) : (
            <ul className="ws-list">
              {data.documents.map((d) => (
                <li key={d.id} className="ws-doc">
                  <button className="ws-doc-open" onClick={() => onOpen(d)} disabled={!d.ok} aria-describedby={`ws-path-${d.id}`}>
                    <span className="ws-doc-name">{d.name}</span>
                    {d.description && <span className="ws-doc-desc">{d.description}</span>}
                  </button>
                  <div className="ws-doc-meta">
                    <code id={`ws-path-${d.id}`} className="truncate">{d.path}</code>
                    {d.git.isRepo ? (
                      <span className="ita-badge">{d.git.branch}{d.git.dirty ? ' · modifiche non salvate in Git' : ''}</span>
                    ) : (
                      <span className="ita-badge" title={d.git.outerRepo ? `dentro ${d.git.outerRepo}` : undefined}>Git non attivo</span>
                    )}
                    {d.openedAt && <span className="text-xs opacity-70">aperto {date(d.openedAt)}</span>}
                    <span className="flex-1" />
                    <button className="ita-btn ita-btn-xs ita-btn-ghost" onClick={() => remove(d)} disabled={busy !== null}>Togli</button>
                  </div>
                  {d.error && <p className="ws-doc-error">Non si apre: {d.error}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <NewDocument data={data} busy={busy !== null} onCreated={async (d) => {
          await onChanged();
          if (d.warning) setNotice({ kind: 'errore', text: d.warning });
          else onOpen(d);
        }} />

        <div className="ws-grid">
          <section aria-labelledby="ws-add" className="ws-card">
            <h2 id="ws-add" className="text-lg font-semibold">Aggiungi una cartella</h2>
            <p className="text-sm mb-3">La cartella principale del repository del documento, quella con <code>document_settings.yml</code>.</p>
            {data.desktop && (
              <button className="ita-btn ita-btn-primary mb-3" onClick={pick} disabled={busy !== null}>Scegli la cartella…</button>
            )}
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void addFolder(folder); }}>
              <label htmlFor="ws-folder" className="sr-only">Percorso della cartella</label>
              <input id="ws-folder" className="ita-input ita-input-sm flex-1 min-w-0" placeholder={data.desktop ? 'oppure scrivi il percorso' : '/percorso/del/documento'} value={folder} onChange={(e) => setFolder(e.target.value)} />
              <button className="ita-btn ita-btn-sm ita-btn-outline" disabled={!folder.trim() || busy !== null}>{busy === 'aggiungi' ? 'Aggiungo…' : 'Aggiungi'}</button>
            </form>
          </section>

          <section aria-labelledby="ws-clone" className="ws-card">
            <h2 id="ws-clone" className="text-lg font-semibold">Clona da GitHub</h2>
            <p className="text-sm mb-3">L’indirizzo del repository, ad esempio <code>https://github.com/italia/nome-documento</code>. Viene scaricato in <code>{data.cloneDir}</code>.</p>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void clone(); }}>
              <label htmlFor="ws-url" className="sr-only">Indirizzo del repository</label>
              <input id="ws-url" type="url" className="ita-input ita-input-sm flex-1 min-w-0" placeholder="https://github.com/…" value={cloneUrl} onChange={(e) => setCloneUrl(e.target.value)} disabled={!data.git.available} />
              <button className="ita-btn ita-btn-sm ita-btn-primary" disabled={!cloneUrl.trim() || busy !== null || !data.git.available}>{busy === 'clona' ? 'Scarico…' : 'Clona'}</button>
            </form>
            <p className="text-xs mt-2 opacity-80">Per ora solo repository pubblici.</p>
          </section>

          <Settings data={data} onSaved={onChanged} />
        </div>
      </div>
    </main>
  );
}

/** Slug della cartella, come lo calcola il server (slugify di @docs-italia/myst). */
const slug = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’`]/g, '-').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** Nuovo documento dal modello: titolo, descrizione, cartella. */
function NewDocument({ data, busy, onCreated }: { data: WorkspaceData; busy: boolean; onCreated: (d: WorkspaceDocument & { warning?: string }) => Promise<void> }) {
  const [open, setOpen] = useState(data.documents.length === 0);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [folder, setFolder] = useState('');
  const [folderTouched, setFolderTouched] = useState(false);
  const [dir, setDir] = useState(data.cloneDir);
  const [editingDir, setEditingDir] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => setDir(data.cloneDir), [data.cloneDir]);

  const effectiveFolder = folderTouched ? folder : slug(name);
  const sep = dir.includes('\\') && !dir.includes('/') ? '\\' : '/';

  const changeDir = async (path: string) => {
    try {
      const r = await workspaceApi.settings({ cloneDir: path });
      setDir(r.cloneDir);
      setEditingDir(false);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const pickDir = async () => {
    try {
      const r = await workspaceApi.pick();
      if (r.path) await changeDir(r.path);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const create = async () => {
    setSaving(true);
    setError(null);
    try {
      const d = await workspaceApi.create({ name, description, folder: effectiveFolder });
      setName('');
      setDescription('');
      setFolder('');
      setFolderTouched(false);
      await onCreated(d);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <div className="mb-8">
        <button className="ita-btn ita-btn-primary" onClick={() => setOpen(true)}>+ Nuovo documento</button>
      </div>
    );
  }
  return (
    <section aria-labelledby="ws-new" className="ws-card ws-new mb-8">
      <h2 id="ws-new" className="text-lg font-semibold">Nuovo documento</h2>
      <p className="text-sm mb-3">
        Parte dal modello di Docs Italia: una pagina iniziale e tre capitoli con esempi di elenchi, citazioni, avvisi, tabelle, una figura, note e riferimenti, da sostituire con il tuo testo.
        {data.git.available ? ' La cartella diventa un repository Git, con un primo commit.' : ''}
      </p>
      {!data.identity && !(data.gitIdentity.name && data.gitIdentity.email) && data.git.available && (
        <p className="text-sm mb-3"><strong>Prima</strong> imposta nome ed email in «Chi firma le modifiche», più in basso: servono per il primo commit.</p>
      )}
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void create(); }}>
        <div className="ita-field">
          <label htmlFor="new-name" className="ita-label">Titolo</label>
          <input id="new-name" className="ita-input w-full" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ad esempio: Linee guida per i siti dei Comuni" required />
        </div>
        <div className="ita-field">
          <label htmlFor="new-desc" className="ita-label">Descrizione breve (facoltativa)</label>
          <textarea id="new-desc" className="ita-textarea w-full" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Di che cosa tratta e a chi è rivolto" />
        </div>
        <div className="ita-field">
          <label htmlFor="new-folder" className="ita-label">Nome della cartella</label>
          <input id="new-folder" className="ita-input ita-input-sm w-full" value={effectiveFolder} onChange={(e) => { setFolder(e.target.value); setFolderTouched(true); }} aria-describedby="new-where" />
          <p id="new-where" className="text-xs mt-1 opacity-80">
            Verrà creata in <code>{dir}{effectiveFolder ? `${sep}${effectiveFolder}` : ''}</code>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {editingDir ? (
            <div className="flex gap-2 flex-1">
              <label htmlFor="new-dir" className="sr-only">Cartella dei documenti</label>
              <input id="new-dir" className="ita-input ita-input-sm flex-1 min-w-0" value={dir} onChange={(e) => setDir(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void changeDir(dir); } }} />
              <button type="button" className="ita-btn ita-btn-xs ita-btn-outline" onClick={() => void changeDir(dir)}>Usa questa cartella</button>
            </div>
          ) : (
            <>
              <span>Cartella dei documenti: <code>{dir}</code></span>
              <button type="button" className="ita-btn ita-btn-xs ita-btn-ghost" onClick={() => (data.desktop ? void pickDir() : setEditingDir(true))}>Cambia…</button>
            </>
          )}
        </div>
        {error && <p className="studio-notice" role="alert">{error}</p>}
        <div className="flex gap-2">
          <button className="ita-btn ita-btn-primary" disabled={!name.trim() || !effectiveFolder || saving || busy}>{saving ? 'Creo il documento…' : 'Crea e apri'}</button>
          {data.documents.length > 0 && <button type="button" className="ita-btn ita-btn-outline" onClick={() => setOpen(false)}>Annulla</button>}
        </div>
      </form>
    </section>
  );
}

function GitMissing() {
  const mac = navigator.userAgent.includes('Mac');
  const win = navigator.userAgent.includes('Windows');
  return (
    <div className="studio-notice mb-6" role="alert">
      <div>
        <strong>Git non è installato.</strong> Puoi modificare i documenti, ma non clonare repository né salvare le versioni (commit).{' '}
        {mac && <>Su Mac apri il Terminale e scrivi <code>xcode-select --install</code>, poi riavvia lo studio.</>}
        {win && <>Su Windows scarica Git da <code>git-scm.com/download/win</code>, installalo con le opzioni predefinite, poi riavvia lo studio.</>}
        {!mac && !win && <>Installalo con il gestore di pacchetti del sistema (ad esempio <code>sudo apt install git</code>), poi riavvia lo studio.</>}
      </div>
    </div>
  );
}

/** Nome ed email dei commit: chiesti una volta, valgono per tutti i documenti. */
function Settings({ data, onSaved }: { data: WorkspaceData; onSaved: () => Promise<unknown> }) {
  const [name, setName] = useState(data.identity?.name ?? data.gitIdentity.name ?? '');
  const [email, setEmail] = useState(data.identity?.email ?? data.gitIdentity.email ?? '');
  const [msg, setMsg] = useState<string | null>(null);
  const save = async () => {
    try {
      await workspaceApi.settings({ name, email });
      setMsg('Salvato.');
      await onSaved();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  const missing = !data.identity && !(data.gitIdentity.name && data.gitIdentity.email);
  return (
    <section aria-labelledby="ws-id" className="ws-card">
      <h2 id="ws-id" className="text-lg font-semibold">Chi firma le modifiche</h2>
      <p className="text-sm mb-3">
        {missing ? 'Serve per salvare le versioni (commit): ' : ''}nome ed email compaiono nella storia del repository.
      </p>
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div className="ita-field"><label htmlFor="ws-name" className="ita-label">Nome e cognome</label><input id="ws-name" className="ita-input ita-input-sm w-full" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></div>
        <div className="ita-field"><label htmlFor="ws-email" className="ita-label">Email</label><input id="ws-email" type="email" className="ita-input ita-input-sm w-full" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
        <div className="flex items-center gap-3">
          <button className="ita-btn ita-btn-sm ita-btn-outline" disabled={!name.trim() || !email.trim()}>Salva</button>
          {msg && <span className="text-sm" role="status">{msg}</span>}
        </div>
      </form>
    </section>
  );
}

/** Hook: dati dello studio desktop, ricaricabili. */
export function useWorkspace() {
  const [data, setData] = useState<WorkspaceData | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      const d = await workspaceApi.get();
      setData(d);
      setError(null);
      return d;
    } catch (e) {
      setError((e as Error).message);
      return undefined;
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, error, reload };
}
