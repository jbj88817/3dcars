/**
 * Screenshots of every screen and HUD state. Needs the harness server (see preview.vite.ts).
 *   node src/ui/preview-shots.mjs [name-filter] [--size=1920x1080] [--dpr=1] [--out=shots/ui]
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const filter = process.argv[2]?.startsWith('--') ? '' : process.argv[2] ?? '';
const [W, H] = arg('size', '1920x1080').split('x').map(Number);
const out = `${arg('out', 'shots/ui')}/${W}x${H}`;
mkdirSync(out, { recursive: true });
const URL0 = 'http://localhost:5321/src/ui/preview.html';

/** name, query, script run in the page, settle time */
const S = [
  ['boot', '?screen=boot', () => { agp.app.loading = 0.72; }, 2200],
  ['title', '?screen=title', null, 2600],
  ['title-night', '?screen=title&bg=shinkai', null, 2600],
  ['menu', '?screen=menu', null, 1300],
  ['menu-night', '?screen=menu&bg=shinkai', () => { agp.ui.nav('down'); }, 900],
  ['mode', '?screen=mode', null, 1300],
  ['mode-diff', '?screen=mode', () => { agp.ui.nav('right'); agp.ui.nav('down'); agp.ui.nav('right'); }, 1300],
  ['garage', '?screen=garage', null, 1300],
  ['garage-swap', '?screen=garage', () => { agp.ui.nav('right'); }, 900],
  ['garage-locked', '?screen=garage', () => { agp.ui.nav('left'); agp.ui.nav('down'); for (let i = 0; i < 6; i++) agp.ui.nav('right'); }, 900],
  ['tracks-1', '?screen=tracks', null, 1700],
  ['tracks-2', '?screen=tracks', () => { agp.app.setup.mode = 'trial'; agp.app.go('mode'); agp.app.go('tracks'); setTimeout(() => agp.ui.nav('right'), 200); }, 1800],
  ['tracks-3', '?screen=tracks', () => { agp.app.setup.mode = 'single'; agp.app.go('mode'); agp.app.go('tracks'); setTimeout(() => { agp.ui.nav('right'); agp.ui.nav('right'); }, 200); }, 1800],
  ['settings-graphics', '?screen=settings', null, 900],
  ['settings-sound', '?screen=settings', () => { agp.ui.nav('alt'); }, 900],
  ['settings-controls', '?screen=settings', () => { agp.ui.nav('alt'); agp.ui.nav('alt'); }, 900],
  ['settings-access', '?screen=settings', () => { agp.ui.nav('alt'); agp.ui.nav('alt'); agp.ui.nav('alt'); }, 900],
  ['loading-1', '?screen=menu', () => agp.load('meridian', 0.62), 1900],
  ['loading-2', '?screen=menu', () => agp.load('shinkai', 0.35), 1900],
  ['loading-3', '?screen=menu', () => agp.load('perihelion', 0.9), 1900],
  ['race-intro', '?screen=race&t=-3', () => { agp.sim.frozen = true; agp.sim.race.phase = 'intro'; }, 1500],
  ['race-lights', '?screen=race&t=-1.4', () => { agp.sim.frozen = true; agp.emit('countdown', { n: 3 }); agp.emit('countdown', { n: 2 }); }, 700],
  ['race-go', '?screen=race&t=-0.1', () => { setTimeout(() => { agp.sim.frozen = true; }, 420); }, 560],
  ['race-day', '?screen=race&t=95', () => { Object.assign(agp.me(), { photons: 7 }); agp.sim.hold = { item: 'surge3', itemCount: 3, boostVis: 0.9 }; }, 700],
  ['race-night', '?screen=race&t=60&track=shinkai', () => { agp.sim.hold = { item: 'missile', itemCount: 1, photons: 4, drift: 1, driftCharge: 2.4 }; }, 700],
  ['race-space', '?screen=race&t=60&track=perihelion', () => { agp.sim.hold = { item: 'aegis', itemCount: 1, photons: 10, shieldTime: 5 }; agp.emit('hit', { car: 0, by: 1, item: 'missile', blocked: false }); }, 700],
  ['race-threat', '?screen=race&t=60', () => { agp.sim.hold = { threat: 1.1, item: 'mine', itemCount: 1, photons: 3 }; agp.emit('hit', { car: 1, by: 0, item: 'emp', blocked: false }); }, 700],
  ['race-split', '?screen=race&t=60', () => { agp.sim.hold = { itemRoll: 1, photons: 3, drift: -1, driftCharge: 1.6 }; agp.emit('lap', { car: 1, lap: 1, time: 81.204, best: true }); }, 700],
  ['race-final', '?screen=race&t=60&track=shinkai', () => { agp.sim.hold = { item: 'emp', itemCount: 1, slipstream: 0.7 }; agp.emit('finalLap', { car: 1 }); agp.emit('rank', { car: 1, from: 4, to: 3 }); }, 600],
  ['race-wrong', '?screen=race&t=60&track=perihelion', () => { agp.sim.hold = { wrongWay: true, item: 'comet', itemCount: 1 }; }, 700],
  ['race-hint', '?screen=race&t=9&fresh', () => { agp.sim.hold = { item: 'surge', itemCount: 1 }; }, 1200],
  ['race-call', '?screen=race&t=60&track=shinkai', () => { agp.emit('boost', { car: 1, kind: 'drift3' }); agp.sim.hold = { boostVis: 1 }; }, 420],
  ['race-trial', '?screen=race&t=60&mode=trial', null, 700],
  ['race-finish', '?screen=race&t=60', () => { agp.emit('finish', { car: 1, rank: 2, time: 248.395 }); agp.sim.frozen = true; }, 1000],
  ['pause', '?screen=race&t=60', () => agp.app.go('pause'), 900],
  ['photo', '?screen=race&t=60', () => agp.app.go('photo'), 900],
  ['results-gp', '?screen=race&t=60', () => agp.results('gp', { round: 2, rounds: 3, finished: false }), 2700],
  ['results-stand', '?screen=race&t=60', () => agp.results('gp', { round: 2, rounds: 3, finished: false }), 4400],
  ['results-single', '?screen=race&t=60&track=shinkai', () => agp.results('single'), 2600],
  ['results-trial', '?screen=race&t=60&mode=trial', () => agp.results('trial'), 2600],
  ['podium', '?screen=menu', () => agp.podium(), 2600],
];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const touch = process.argv.includes('--touch');
const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: Number(arg('dpr', '1')), hasTouch: touch, isMobile: touch });
const p = await ctx.newPage();
let bad = 0;
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { bad++; console.log(`[${m.type()}]`, m.text()); } });
p.on('pageerror', (e) => { bad++; console.log('[pageerror]', e.message); });
for (const [name, query, fn, wait] of S) {
  if (filter && !new RegExp(filter).test(name)) continue;
  await p.goto(URL0 + query);
  await p.waitForFunction(() => window.agp && document.fonts.status === 'loaded');
  if (fn) { await p.waitForTimeout(260); await p.evaluate(fn); }
  await p.waitForTimeout(wait);
  await p.screenshot({ path: `${out}/${name}.png` });
}
await b.close();
console.log(bad ? `${bad} console problems` : 'console clean');
