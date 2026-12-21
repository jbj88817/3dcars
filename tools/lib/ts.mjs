// Bundle a TypeScript entry with rolldown (ships with vite) and import it in Node.
import { rolldown } from 'rolldown';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export async function bundleTs(entry, name = 'm') {
  const dir = join(ROOT, 'node_modules/.cache/ag'); mkdirSync(dir, { recursive: true });
  const file = join(dir, `${name}-${process.pid}-${Date.now().toString(36)}.mjs`);
  const b = await rolldown({ input: join(ROOT, entry), platform: 'node', external: [/^three/, /^node:/], logLevel: 'silent' });
  await b.write({ file, format: 'esm', codeSplitting: false }); await b.close();
  return file;
}
export async function importTs(entry) {
  const file = await bundleTs(entry);
  try { return await import(pathToFileURL(file).href); } finally { rmSync(file, { force: true }); }
}
