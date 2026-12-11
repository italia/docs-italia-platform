/**
 * Docs Italia Studio desktop — processo principale (Electrobun, runtime Bun).
 *
 * Il guscio è sottile: avvia il server dello studio su più documenti
 * (`startWorkspace` del toolkit) su 127.0.0.1, con una porta libera, e apre una
 * finestra su quell'indirizzo. Tutto il resto (elenco dei documenti, editor,
 * Git) è lo stesso codice di `docs-italia workspace` nel browser.
 *
 * Il guscio aggiunge solo ciò che il browser non può fare: il selettore nativo
 * delle cartelle, l'apertura dei link nel browser di sistema, il menu
 * dell'applicazione (senza "Modifica" su macOS copia e incolla non funzionano)
 * e la cartella dei dati dell'utente.
 */
import { ApplicationMenu, BrowserWindow, PATHS, Utils } from 'electrobun/main';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { startWorkspace } from '@docs-italia/toolkit';

/** Interfaccia dell'editor: copiata nel pacchetto da electrobun.config.ts. */
function editorDist(): string {
  const bundled = join(PATHS.VIEWS_FOLDER, 'editor');
  if (existsSync(join(bundled, 'index.html'))) return bundled;
  throw new Error(`interfaccia dell'editor non trovata in ${bundled}: esegui "bun run --cwd apps/editor build" prima di "electrobun build"`);
}

const dataDir = Utils.paths.userData;
mkdirSync(dataDir, { recursive: true });

const workspace = await startWorkspace({
  port: 0,
  dataDir,
  editorDist: editorDist(),
  pickFolder: async () => {
    const [path] = await Utils.openFileDialog({
      startingFolder: Utils.paths.documents,
      canChooseFiles: false,
      canChooseDirectory: true,
      allowsMultipleSelection: false,
    });
    return path || undefined;
  },
  openExternal: (url) => void Utils.openExternal(url),
});
console.log(`Docs Italia Studio: ${workspace.url} · dati in ${dataDir}`);

ApplicationMenu.setApplicationMenu([
  {
    submenu: [
      { role: 'about' },
      { type: 'separator' },
      { role: 'hide' },
      { role: 'hideOthers' },
      { role: 'showAll' },
      { type: 'separator' },
      { role: 'quit', accelerator: 'q' },
    ],
  },
  {
    label: 'Modifica',
    submenu: [
      { role: 'undo' },
      { role: 'redo' },
      { type: 'separator' },
      { role: 'cut' },
      { role: 'copy' },
      { role: 'paste' },
      { role: 'pasteAndMatchStyle' },
      { role: 'selectAll' },
    ],
  },
  {
    label: 'Finestra',
    submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'toggleFullScreen' }, { type: 'separator' }, { role: 'close' }],
  },
]);

new BrowserWindow({
  title: 'Docs Italia Studio',
  url: workspace.url,
  frame: { width: 1440, height: 900 },
  // la pagina parla con lo studio solo via HTTP: niente RPC verso il processo principale
  sandbox: true,
});
