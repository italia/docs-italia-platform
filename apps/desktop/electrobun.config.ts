/**
 * Configurazione dell'app desktop (Electrobun 2.x, con il toolchain Hutch).
 * Prima della build serve l'interfaccia compilata: `bun run --cwd apps/editor build`.
 */
import type { ElectrobunConfig } from 'electrobun';

export default {
  app: {
    name: 'Docs Italia Studio',
    identifier: 'it.italia.docs.studio',
    version: '0.0.0',
  },
  build: {
    mainProcess: 'bun',
    bun: { entrypoint: 'src/index.ts' },
    // l'interfaccia dell'editor, servita dal server dello studio (non da views://)
    copy: { '../editor/dist': 'views/editor' },
    watch: ['../editor/dist', '../../packages/toolkit/src'],
  },
  runtime: { exitOnLastWindowClosed: true },
} satisfies ElectrobunConfig;
