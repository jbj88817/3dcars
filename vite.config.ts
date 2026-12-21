import { defineConfig } from 'vite';

export default defineConfig({
  // relative paths: the build runs from any folder or static host
  base: './',
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
  // several agents and tools start servers at once: a fixed list avoids re-optimising mid-run
  cacheDir: process.env.AG_VITE_CACHE ?? 'node_modules/.vite',
  optimizeDeps: { include: ['three', 'three/examples/jsm/loaders/GLTFLoader.js', 'three/examples/jsm/libs/meshopt_decoder.module.js', 'three/examples/jsm/utils/BufferGeometryUtils.js'], entries: ['src/main.ts'] },
  build: {
    target: 'es2022', chunkSizeWarningLimit: 1500, assetsInlineLimit: 2048, sourcemap: false,
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules\/three/ }] } } },
  },
});
