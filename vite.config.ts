import { rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Every browser with WebGL 2 reads woff2: the woff copies would never be loaded. */
export const woff2Only: Plugin = { name: 'woff2-only', enforce: 'pre', transform: { filter: { id: /@fontsource.*\.css/ }, handler: (code) => code.replace(/,\s*url\([^)]*\.woff\)\s*format\(['"]woff['"]\)/g, '') } };
/** dist also holds what other steps made (dist/offline, dist/final): this build removes only its own files. */
let own = '';
const cleanOwn: Plugin = { name: 'clean-own', apply: 'build', configResolved: (c) => { own = resolve(c.root, c.build.outDir); }, buildStart: () => { for (const f of ['assets', 'index.html']) rmSync(join(own, f), { recursive: true, force: true }); } };

export default defineConfig({
  // relative paths: the build runs from any folder or static host
  base: './',
  plugins: [woff2Only, cleanOwn],
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
  // several agents and tools start servers at once: a fixed list avoids re-optimising mid-run
  cacheDir: process.env.AG_VITE_CACHE ?? 'node_modules/.vite',
  optimizeDeps: { include: ['three', 'three/examples/jsm/loaders/GLTFLoader.js', 'three/examples/jsm/libs/meshopt_decoder.module.js', 'three/examples/jsm/utils/BufferGeometryUtils.js'], entries: ['src/main.ts'] },
  build: {
    target: 'es2022', chunkSizeWarningLimit: 1500, assetsInlineLimit: 2048, sourcemap: false, emptyOutDir: false,
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules\/three/ }] } } },
  },
});
