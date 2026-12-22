// Versus in the real game (AG_APP, default the build on 5332): left/right level of each player's own engine and foley, against a one-player race.
import { chromium } from 'playwright';
const base = process.env.AG_APP ?? 'http://127.0.0.1:5332/';
const browser = await chromium.launch({ channel: process.env.AG_CHANNEL ?? 'chrome', headless: true, args: ['--disable-audio-output', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const [what, q] of [['versus', '&mode=versus'], ['one player', '']]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; await page.routeWebSocket(/./, () => {});
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.text()); }); page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(`${base}?track=meridian&demo=1&seed=5&laps=2${q}`); await page.waitForFunction(() => window.__ag?.ready, null, { timeout: 120000 });
  await page.keyboard.press('ShiftLeft'); await page.waitForFunction(() => window.__ag.app.audio.debug.ctx?.state === 'running' && window.__ag.app.audio.up && window.__ag.race?.phase === 'racing', null, { timeout: 90000 });
  await page.waitForTimeout(4000);
  const r = await page.evaluate(async () => {
    const d = window.__ag.app.audio.debug, c = d.ctx, out = [], taps = [];
    d.cars.own.forEach((o, k) => o.place.forEach((p, j) => { const s = c.createChannelSplitter(2); p.connect(s); const a = [0, 1].map((ch) => { const n = c.createAnalyser(); n.fftSize = 32768; s.connect(n, ch); return n; }); taps.push([`player ${k + 1} ${j ? 'foley ' : 'engine'}`, a, [0, 0]]); }));
    const b = new Float32Array(32768); for (let i = 0; i < 12; i++) { await new Promise((f) => setTimeout(f, 700)); for (const t of taps) t[1].forEach((n, ch) => { n.getFloatTimeDomainData(b); let s = 0; for (const x of b) s += x * x; t[2][ch] += s / b.length / 12; }); }
    for (const [n, , [l, rr]] of taps) out.push(`${n}  L ${(10 * Math.log10(l + 1e-12)).toFixed(1)}  R ${(10 * Math.log10(rr + 1e-12)).toFixed(1)} dB  (L-R ${(10 * Math.log10((l + 1e-12) / (rr + 1e-12))).toFixed(1)})`);
    return out;
  });
  console.log(what + '\n  ' + r.join('\n  ') + '\n  ' + (errs.length ? 'CONSOLE ' + [...new Set(errs)].slice(0, 4).join(' | ') : 'console clean')); await page.close();
}
await browser.close();
