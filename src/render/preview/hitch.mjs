// Fires every effect after warmup and reports shader programs created and slow frames: node hitch.mjs ["look=night&s=640"]
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.goto(`http://localhost:5341/src/render/preview.html?${process.argv[2] ?? 'look=night&s=640'}`); await p.waitForFunction('window.__ready', null, { timeout: 60000 });
console.log(JSON.stringify(await p.evaluate(async () => {
  const e = window.__engine, R = e.renderer, gl = R.getContext(), names = () => R.info.programs.map((q) => q.name + '|' + q.cacheKey), px = new Uint8Array(4);
  const sync = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }, raf = () => new Promise((r) => requestAnimationFrame(r));
  const before = new Set(names()), warm = Math.round(window.__warm), t = [];
  const step = async (label) => { const a = performance.now(); window.__step(1, 1 / 60); sync(); t.push([+(performance.now() - a).toFixed(1), label]); await raf(); };
  for (let i = 0; i < 40; i++) await step('first frames');
  for (const n of ['tier1', 'tier2', 'tier3', 'ignite', 'land', 'wall', 'bump', 'explode', 'mine', 'missile', 'emp', 'box', 'photon', 'trick', 'count3', 'count1', 'go', 'finish', 'respawn']) { window.__fire(n); for (let i = 0; i < 14; i++) await step(n); }
  const late = names().filter((q) => !before.has(q)).map((q) => q.split('|')[0]);
  const s = t.map((x) => x[0]).sort((x, y) => x - y), slow = t.filter((x) => x[0] > 16).slice(0, 12);
  // heap growth over 600 quiet frames, garbage collected before and after; the raw growth is what is allocated per frame
  window.gc?.(); await raf(); const h0 = performance.memory.usedJSHeapSize; let gcs = 0, last = h0, sum = 0; for (let i = 0; i < 600; i++) { window.__step(1, 1 / 60); const h = performance.memory.usedJSHeapSize; if (h < last) gcs++; else sum += h - last; last = h; if (i % 20 === 19) await raf(); } window.gc?.(); await raf();
  return { warmupMs: warm, programs: before.size, compiledAfterWarmup: late, frameMs: { median: s[s.length >> 1], p99: s[Math.floor(s.length * 0.99)], max: s.at(-1) }, slow, kbPerFrame: +(sum / 600 / 1024).toFixed(1), gcs, leakKB: Math.round((performance.memory.usedJSHeapSize - h0) / 1024) };
}), null, 1)); await b.close();
