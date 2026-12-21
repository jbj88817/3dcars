// GPU cost by ablation: node perf.mjs "look=night&s=300" [w] [h] [rounds]. Interleaves the variants and keeps the fastest run of each,
// which is robust against other programs using the GPU. Prints the whole frame and what switching each part off saves.
import { chromium } from 'playwright';
const [q = 'look=night&s=300', w = 1920, h = 1080, rounds = 8] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } }); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.goto(`http://localhost:5341/src/render/preview.html?${q}`); await p.waitForFunction('window.__ready', null, { timeout: 60000 });
const out = await p.evaluate(async (rounds) => {
  const e = window.__engine, gl = e.renderer.getContext(), px = new Uint8Array(4), sync = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  const hide = (n) => { const o = e.scene.getObjectByName(n); return [() => { if (o) o.layers.mask = 0; o?.traverse((c) => { c.userData.lm = c.layers.mask; c.layers.mask = 0; }); }, () => o?.traverse((c) => { c.layers.mask = c.userData.lm; })]; };
  const sk = (n) => [() => e.skip.add(n), () => e.skip.delete(n)];
  const V = { full: [() => {}, () => {}], cube: sk('cube'), shadow: sk('shadow'), ao: sk('ao'), ssr: sk('ssr'), taa: sk('taa'), motion: sk('motion'), bloom: sk('bloom'), streak: sk('streak'), road: hide('road'), vfx: hide('vfx') };
  window.__step(60, 1 / 60); const best = {}, N = 20;
  for (let r = 0; r < rounds; r++) for (const k in V) { V[k][0](); window.__step(2, 1 / 60); sync(); const t = performance.now(); for (let i = 0; i < N; i++) window.__step(1, 1 / 60); sync(); const ms = (performance.now() - t) / N; best[k] = Math.min(best[k] ?? 1e9, ms); V[k][1](); await new Promise((q) => setTimeout(q, 5)); }
  return { best, st: window.__stats() };
}, +rounds);
const f = out.best.full; console.log(q, `${w}x${h}`, 'frame', f.toFixed(2), 'ms (cpu', out.st.cpu + ') calls', out.st.calls, '| cost:', Object.entries(out.best).filter(([k]) => k !== 'full').map(([k, v]) => `${k} ${(f - v).toFixed(2)}`).join('  '));
await b.close();
