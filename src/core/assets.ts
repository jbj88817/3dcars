/**
 * The one way to the files in public/assets. On the web they are fetched. The offline build (tools/offline.mjs) is opened by double click, and a page at file:// may neither
 * fetch nor use pictures from files in WebGL: there every file is a script, data/<path>.js, which holds its bytes as base64 and is added to the page when the file is needed.
 */
const OFFLINE = import.meta.env.MODE === 'offline', clean = (path: string) => path.replace(/^\/?(assets\/)?/, ''), url = (path: string) => `${import.meta.env.BASE_URL}assets/${clean(path)}`;

/** The bytes of a file. `onProgress` gets 0..1 while it downloads. */
export async function assetBytes(path: string, onProgress?: (v: number) => void): Promise<ArrayBuffer> {
  if (OFFLINE) { const b = await unpack(clean(path)); onProgress?.(1); return b; }
  const r = await fetch(url(path)); if (!r.ok) throw new Error(`${path}: ${r.status}`);
  const total = Number(r.headers.get('content-length')); if (!onProgress || !total || !r.body) return r.arrayBuffer();
  const parts: Uint8Array[] = [], from = r.body.getReader(); let n = 0;
  for (;;) { const { done, value } = await from.read(); if (done) break; parts.push(value); n += value.length; onProgress(Math.min(1, n / total)); }
  const out = new Uint8Array(n); n = 0; for (const p of parts) { out.set(p, n); n += p.length; } return out.buffer;
}
export const assetBlob = async (path: string) => new Blob([await assetBytes(path)], { type: path.endsWith('.webp') ? 'image/webp' : '' });
export const assetJson = async <T>(path: string) => JSON.parse(new TextDecoder().decode(await assetBytes(path))) as T;

const pictures = new Map<string, Promise<string>>();
/** An address for an <img> or a texture loader. */
export function assetImage(path: string): Promise<string> {
  if (!OFFLINE) return Promise.resolve(url(path));
  let p = pictures.get(path); if (!p) { p = assetBlob(path).then((b) => URL.createObjectURL(b)); p.catch(() => pictures.delete(path)); pictures.set(path, p); } return p;
}

// ── offline ──
type Decoder = { fromBase64?: (s: string) => Uint8Array<ArrayBuffer> };
const waiting = new Map<string, (text: string) => void>(), running = new Map<string, Promise<ArrayBuffer>>();
/** Every data file calls this with its own name and content. */
if (OFFLINE) (window as unknown as { AG_FILE: (path: string, text: string) => void }).AG_FILE = (path, text) => waiting.get(path)?.(text);
function unpack(path: string): Promise<ArrayBuffer> {
  const now = running.get(path), again = () => unpack(path); if (now) return now.then(again, again); // everybody gets bytes of their own
  const p = new Promise<ArrayBuffer>((ok, no) => {
    const tag = document.createElement('script'), end = () => { waiting.delete(path); running.delete(path); tag.remove(); };
    waiting.set(path, (text) => { end(); try { ok(decode(text)); } catch (e) { no(e); } });
    tag.onload = () => { if (waiting.has(path)) { end(); no(new Error(`data/${path}.js is damaged`)); } };
    tag.onerror = () => { end(); no(new Error(`data/${path}.js is missing`)); };
    tag.src = `data/${path}.js`; document.head.append(tag);
  });
  running.set(path, p); return p;
}
function decode(text: string): ArrayBuffer {
  const fast = (Uint8Array as unknown as Decoder).fromBase64; if (fast) return fast.call(Uint8Array, text).buffer; // Chrome and Edge since 140
  const s = atob(text), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return b.buffer;
}
