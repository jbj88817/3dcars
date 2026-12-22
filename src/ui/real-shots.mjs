/**
 * Every screen over the real scenes. Needs `npx vite --config src/ui/real.vite.ts`.
 *   node src/ui/real-shots.mjs [--tracks meridian,boreal] [--only hud,menus,flow] [--size 1920x1080] [--dpr 1] [--touch] [--out shots/ui/real]
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const A = {}; { const v = process.argv.slice(2); for (let i = 0; i < v.length; i++) if (v[i].startsWith('--')) A[v[i].slice(2)] = v[i + 1] && !v[i + 1].startsWith('--') ? v[++i] : '1'; }
const [W, H] = (A.size ?? '1920x1080').split('x').map(Number), tracks = (A.tracks ?? 'meridian,shinkai,perihelion,boreal').split(','), only = A.only?.split(',');
const out = `${A.out ?? 'shots/ui/real'}/${W}x${H}`; mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const c = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: +(A.dpr ?? 1), hasTouch: !!A.touch, isMobile: !!A.touch });
const save = { version: 2, stars: 17, bestRank: { 'meridian:pro': 1, 'shinkai:pro': 3, 'boreal:pro': 2 }, bestLap: { 'meridian:pro': 81.2, 'shinkai:pro': 92.6 }, bestTotal: { 'meridian:pro': 247.9, 'shinkai:pro': 281.4 }, medals: { 'meridian:pro': 3 }, cups: { pro: 2 }, playerName: 'You' };
await c.addInitScript((s) => { if (!localStorage.getItem('afterglow.save')) localStorage.setItem('afterglow.save', JSON.stringify(s)); }, save);
const errs = new Map(); const note = (m) => { errs.set(m, (errs.get(m) ?? 0) + 1); };
const want = (k) => !only || only.includes(k);
const open = async (q) => { const p = await c.newPage(); p.on('console', (m) => { if (m.type() === 'error') note(m.text().slice(0, 300)); }); p.on('pageerror', (e) => note('PAGE ' + (e.stack ?? e.message).slice(0, 400))); await p.goto('http://localhost:5323/?seed=5&mute=1&' + q); await p.waitForFunction(() => window.__ag?.ready, null, { timeout: 120000 }); return p; };
const shot = (p, n) => p.screenshot({ path: `${out}/${n}.png` });
for (const t of tracks) {
  if (want('hud')) {
    const p = await open(`track=${t}&mode=single&demo=1&skip=1&q=high`);
    const len = await p.evaluate(() => __ag.race.track.length);
    await p.evaluate(() => __ag.freeze(false));
    for (const [i, f] of [0.04, 0.3, 0.55, 0.8].entries()) {
      await p.evaluate(([s, i]) => { __ag.at(s); const v = __ag.race.cars[__ag.race.playerIndex]; if (i === 0) { v.item = 'surge3'; v.itemCount = 3; } if (i === 1) { v.item = 'emp'; v.itemCount = 1; v.photons = 6; } if (i === 2) { v.item = 'aegis'; v.itemCount = 1; } __ag.freeze(true); }, [len * f, i]);
      await p.waitForTimeout(700); await shot(p, `hud-${t}-${i + 1}`); await p.evaluate(() => __ag.freeze(false));
    }
    await p.evaluate(() => { __ag.app.go('pause'); }); await p.waitForTimeout(600); await shot(p, `pause-${t}`);
    await p.close();
  }
  if (want('menus')) {
    const p = await open(`track=${t}&mode=attract&screen=title&q=high`);
    await p.waitForTimeout(3200); await shot(p, `title-${t}`);
    await p.evaluate(() => { __ag.app.go('menu'); }); await p.waitForTimeout(1200); await shot(p, `menu-${t}`);
    await p.evaluate(() => { __ag.app.go('mode'); }); await p.waitForTimeout(1200); await shot(p, `mode-${t}`);
    await p.evaluate((t) => { __ag.app.setup = { ...__ag.app.setup, mode: 'single', trackId: t }; __ag.app.go('tracks'); }, t); await p.waitForTimeout(1700); await shot(p, `tracks-${t}`);
    await p.evaluate((t) => { __ag.app.startRace({ ...__ag.app.setup, mode: 'gp' }); }, t); await p.waitForTimeout(500); await shot(p, `loading-${t}`);
    await p.close();
  }
  if (want('intro')) {
    const p = await open(`track=${t}&mode=single&q=high`); await p.waitForFunction(() => __ag.app.screen === 'race'); await p.waitForTimeout(2200); await shot(p, `intro-${t}`);
    await p.waitForFunction(() => __ag.race.phase === 'countdown', null, { timeout: 20000 }); await p.waitForFunction(() => __ag.race.time > -1.5); await shot(p, `lights-${t}`);
    await p.evaluate(() => { const r = __ag.race, me = r.playerIndex; __ag.app.finishNow = 1; r.cars[me].lapTimes = [84.2, 83.1, 82.7]; __ag.app.finishRace(); }); await p.waitForTimeout(3000); await shot(p, `results-${t}`);
    await p.close();
  }
}
if (want('garage')) {
  const p = await open('screen=garage&q=high'); await p.waitForTimeout(6000); await shot(p, 'garage-1'); for (let i = 2; i <= 4; i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(2500); await shot(p, `garage-${i}`); } await p.close();
}
console.log([...errs].map(([m, n]) => `${n}× ${m}`).join('\n') || 'console clean'); await b.close();
