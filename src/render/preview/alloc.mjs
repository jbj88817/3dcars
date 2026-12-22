// Who allocates per frame: node alloc.mjs ["look=night&s=640"]  (V8 sampling heap profiler over 600 frames, garbage included)
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), c = await p.context().newCDPSession(p);
await p.goto(`http://localhost:5341/src/render/preview.html?${process.argv[2] ?? 'look=night&s=640'}`); await p.waitForFunction('window.__ready', null, { timeout: 60000 });
await p.evaluate('window.__step(120)');
await c.send('HeapProfiler.enable'); await c.send('HeapProfiler.startSampling', { samplingInterval: 2048, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
const N = 600; for (let i = 0; i < N / 20; i++) await p.evaluate('window.__step(20)');
const { profile } = await c.send('HeapProfiler.stopSampling'), by = new Map(), file = new Map(); let total = 0;
const walk = (n) => { const f = n.callFrame, u = f.url.replace(/^.*?(src|deps)\//, '$1/').replace(/\?.*/, ''), k = `${f.functionName || '(anon)'}  ${u}:${f.lineNumber + 1}`; const s = n.selfSize; total += s; by.set(k, (by.get(k) ?? 0) + s); file.set(u || '(native)', (file.get(u || '(native)') ?? 0) + s); n.children.forEach(walk); };
walk(profile.head); const kb = (x) => (x / N / 1024).toFixed(2).padStart(8), top = (m, n) => [...m].sort((x, y) => y[1] - x[1]).slice(0, n).forEach(([k, v]) => console.log(kb(v), 'KB/frame ', k));
console.log(kb(total), 'KB/frame total\n-- by file'); top(file, 14); console.log('-- by function'); top(by, 26); await b.close();
