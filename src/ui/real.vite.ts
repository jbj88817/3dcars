/** The real game on its own port without hot reload, for pictures: `npx vite --config src/ui/real.vite.ts` */
import { defineConfig } from 'vite';
export default defineConfig({ root: new URL('../..', import.meta.url).pathname, cacheDir: 'node_modules/.vite-ui-real', logLevel: 'error', clearScreen: false, server: { port: 5323, strictPort: true, hmr: false, open: false } });
