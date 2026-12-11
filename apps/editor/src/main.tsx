import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './App';
import { setDesktop, setDocumentBase } from './api';
import { useWorkspace, Workspace } from './Workspace';

/** Documento aperto nello studio desktop: `#/d/<id>`. */
const docFromHash = () => /^#\/d\/([0-9a-f]{12})$/.exec(location.hash)?.[1] ?? null;

/**
 * Lo stesso codice serve due studi: quello di un solo documento
 * (`docs-italia studio`, API alla radice) e quello desktop su più documenti
 * (`docs-italia workspace` e apps/desktop), che risponde a /api/workspace.
 */
function Root() {
  const { data, error, reload } = useWorkspace();
  const [docId, setDocId] = useState(docFromHash);
  useEffect(() => {
    const on = () => setDocId(docFromHash());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);

  if (data === undefined) return <main className="p-8">{error ? `Studio non raggiungibile: ${error}` : 'Caricamento…'}</main>;
  if (data === null) return <App />;

  setDesktop(data.desktop);
  if (docId) {
    setDocumentBase(`/d/${docId}`);
    const home = () => {
      location.hash = '';
      void reload();
    };
    return <App key={docId} onHome={home} />;
  }
  setDocumentBase('');
  return <Workspace data={data} onChanged={reload} onOpen={(d) => (location.hash = `/d/${d.id}`)} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
