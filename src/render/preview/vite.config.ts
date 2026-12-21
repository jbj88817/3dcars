import { defineConfig } from 'vite';
// Preview harness: own port, own dependency cache, no HMR (other agents edit the tree while screenshots run).
export default defineConfig({ root: new URL('../../..', import.meta.url).pathname, cacheDir: 'node_modules/.vite-render', server: { port: 5341, strictPort: true, hmr: false }, optimizeDeps: { entries: ['src/render/preview.html'] } });
