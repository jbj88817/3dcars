/** Dev server for the interface harness: npx vite --config src/ui/preview.vite.ts → http://localhost:5321/src/ui/preview.html */
import { defineConfig } from 'vite';

const root = new URL('../../', import.meta.url).pathname;
export default defineConfig({
  root,
  cacheDir: root + 'node_modules/.vite-ui',
  server: { port: 5321, strictPort: true, hmr: false, watch: { ignored: ['**/.venv/**', '**/shots/**', '**/public/**', '**/tools/**'] } },
  optimizeDeps: { entries: ['src/ui/preview.html'] },
});
