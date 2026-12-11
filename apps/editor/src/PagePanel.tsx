/**
 * Scheda "Pagina": titolo, descrizione per i motori di ricerca e indirizzo
 * (slug) della pagina aperta. Si salvano nel frontmatter della pagina; il
 * titolo aggiorna anche la riga #. Cambiare l'indirizzo rinomina il file e
 * reindirizza i vecchi indirizzi (toc.json "redirects").
 */
import { useEffect, useState } from 'react';
import { api, type PageMetaData } from './api';

/** Come slugify di @docs-italia/myst. */
export const slugify = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’`]/g, '-').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const DESCRIPTION_HINT = 160;

export function PagePanel({ path, unsaved, onSaved }: { path: string; unsaved: boolean; onSaved: (newPath: string) => Promise<void> }) {
  const [meta, setMeta] = useState<PageMetaData | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [slug, setSlug] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const m = await api.page(path);
      setMeta(m);
      setTitle(m.title);
      setDescription(m.description);
      setSlug(m.base);
      setError(null);
    } catch (e) {
      setMeta(null);
      setError((e as Error).message);
    }
  };
  useEffect(() => {
    setNotice(null);
    void load();
  }, [path]);

  if (!meta) return <div className="studio-pad">{error ? <p className="studio-notice">{error}</p> : 'Caricamento…'}</div>;

  const renaming = !meta.isRoot && slug !== meta.base;
  const changed = title !== meta.title || description !== meta.description || renaming;
  const blocked = unsaved || meta.hasDraft;

  const save = async () => {
    if (renaming && !confirm(`Cambiare l'indirizzo da "${meta.base}" a "${slug}"?\n\nIl file verrà rinominato e i link delle altre pagine aggiornati. Chi apre il vecchio indirizzo verrà portato al nuovo.`)) return;
    setSaving(true);
    setError(null);
    try {
      const r = await api.savePage({ path, title, description, slug });
      setNotice(
        r.renamed
          ? `Indirizzo cambiato in "${r.slug}".${r.linksUpdated.length ? ` Link aggiornati in ${r.linksUpdated.length} ${r.linksUpdated.length === 1 ? 'pagina' : 'pagine'}.` : ''}`
          : 'Salvato.',
      );
      await onSaved(r.path);
      if (!r.renamed) await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="studio-pad space-y-4">
      <h2 className="text-lg">Pagina</h2>
      {blocked && <p className="studio-notice">Salva o scarta le modifiche al testo della pagina prima di cambiare questi dati.</p>}
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div className="ita-field">
          <label htmlFor="pg-title" className="ita-label">Titolo</label>
          <input id="pg-title" className="ita-input w-full" value={title} onChange={(e) => setTitle(e.target.value)} disabled={blocked} />
          <p className="text-xs mt-1 opacity-80">È il titolo in cima alla pagina, nell'indice e nella scheda del browser.</p>
        </div>
        <div className="ita-field">
          <label htmlFor="pg-desc" className="ita-label">Descrizione per i motori di ricerca</label>
          <textarea id="pg-desc" className="ita-textarea w-full" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} disabled={blocked} aria-describedby="pg-desc-hint" />
          <p id="pg-desc-hint" className={`text-xs mt-1 ${description.length > DESCRIPTION_HINT ? 'text-warning' : 'opacity-80'}`}>
            {description.length} caratteri. Una o due frasi su cosa trova chi apre la pagina: i motori di ricerca ne mostrano circa {DESCRIPTION_HINT}. Se è vuota si usa la descrizione del documento.
          </p>
        </div>
        <div className="ita-field">
          <label htmlFor="pg-slug" className="ita-label">Indirizzo della pagina</label>
          {meta.isRoot ? (
            <p className="text-sm">È la pagina iniziale: il suo indirizzo è quello del documento e non si cambia.</p>
          ) : (
            <>
              <div className="flex items-center gap-1 text-sm">
                <code className="opacity-70 whitespace-nowrap">…/{meta.dir}</code>
                <input id="pg-slug" className="ita-input ita-input-sm flex-1 min-w-0" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} disabled={blocked} aria-describedby="pg-slug-hint" spellCheck={false} />
                <code className="opacity-70">.html</code>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <button type="button" className="ita-btn ita-btn-xs ita-btn-outline" onClick={() => setSlug(slugify(title))} disabled={blocked || slugify(title) === slug}>Genera dal titolo</button>
                <span id="pg-slug-hint" className="text-xs opacity-80">Solo lettere minuscole, cifre e trattini.</span>
              </div>
              {renaming && <p className="text-sm mt-2">Il vecchio indirizzo «{meta.base}» continuerà a funzionare: porterà alla pagina con il nuovo indirizzo.</p>}
            </>
          )}
        </div>
        {meta.redirectsHere.length > 0 && (
          <div className="text-sm">
            <p className="font-semibold">Indirizzi precedenti, reindirizzati qui</p>
            <ul className="list-disc ml-5">
              {meta.redirectsHere.map((r) => <li key={r}><code>{r}</code></li>)}
            </ul>
          </div>
        )}
        {error && <p className="studio-notice" role="alert">{error}</p>}
        {notice && <p className="text-sm" role="status">{notice}</p>}
        <button className="ita-btn ita-btn-primary" disabled={!changed || blocked || saving || !title.trim() || (!meta.isRoot && !slug)}>{saving ? 'Salvataggio…' : 'Salva'}</button>
      </form>
    </div>
  );
}
