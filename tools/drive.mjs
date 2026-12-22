#!/usr/bin/env node
/**
 * A person-like driver at the real keyboard of the real game, in real time: sees the road a few frames late, aims with an error, taps the arrow keys, holds Shift through bends.
 * The same driver as src/sim/human.ts, so its numbers can be compared with `npm run sim -- --human`.
 *   node tools/drive.mjs --track boreal [--diff pro] [--who decent] [--seed 5] [--q low] [--size 960x540] [--url http://127.0.0.1:4173] [--shots]
 * One whole race takes as long as a race takes. Prints how contested it was; --shots saves pictures of drifts, hits and the pack to shots/drive/.
 */
import { mkdirSync } from 'node:fs';
import { createServer as net } from 'node:net';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const val = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1] === undefined || process.argv[i + 1].startsWith('--') ? true : process.argv[i + 1]; };
const ROOT = resolve(fileURLToPath(import.meta.url), '../..'), track = val('track', 'meridian'), diff = val('diff', 'pro'), who = val('who', 'decent'), [w, h] = val('size', '960x540').split('x').map(Number), out = join(ROOT, 'shots/drive'), shots = val('shots', false); mkdirSync(out, { recursive: true });
const o = { beginner: { noise: 3, react: 5, drift: false, hold: 3, bend: 0.0085 }, decent: { noise: 1.2, react: 2, drift: true, hold: 0.95, bend: 0.0085 }, expert: { noise: 0.4, react: 0, drift: true, hold: 0.6, bend: 0.0068 } }[who];
let base = val('url'), server; if (!base) { const port = await new Promise((ok) => { const s = net(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); }); const { createServer } = await import('vite'); server = await createServer({ root: ROOT, logLevel: 'error', server: { port, strictPort: true, host: '127.0.0.1', hmr: false, watch: null } }); await server.listen(); base = `http://127.0.0.1:${port}`; }
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), page = await browser.newPage({ viewport: { width: w, height: h } }), errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', (e) => errors.push(e.message));
const stop = setTimeout(() => { console.log('drive: gave up after 8 minutes'); browser.close().finally(() => process.exit(1)); }, 480000);
await page.goto(`${base}/?track=${track}&mode=single&diff=${diff}&skip=1&seed=${val('seed', 5)}&q=${val('q', 'low')}`); await page.waitForFunction(() => window.__ag?.ready && window.__ag.race, null, { timeout: 90000 });
const read = () => page.evaluate(() => {
  const r = window.__ag.race, c = r.cars[r.playerIndex], T = r.track, n = T.count, at = (a, s) => a[((Math.floor(s / T.ds) % n) + n) % n], V = c.speed, look = Math.max(14, V * 0.42), ks = []; for (let i = 0; i <= 8; i++) ks.push(at(T.lineK, c.s + i * 10));
  let lx = at(T.lineX, c.s + look); for (const i of T.features.islands) { const a = T.delta(c.s, i.s0), b = T.delta(c.s, i.s1); if (a < Math.max(40, V * 0.6) && b > 0 && b < 1500) { const side = c.x > i.x ? 1 : -1, edge = i.x + side * (i.w / 2 + 2); lx = side > 0 ? Math.max(lx, edge) : Math.min(lx, edge); break; } } // nobody steers across a traffic island
  const p = { x: 0, y: 0 }; window.__ag.app.carOnScreen(r.playerIndex, p);
  return { scr: window.__ag.app.screen, ph: r.phase, t: r.time, s: c.s, x: c.x, yaw: c.yaw, V, look, lx, lv: at(T.lineV, c.s + V * 0.8), ks, gr: c.grounded, drift: c.drift, item: c.item, hits: c.stat.hits, falls: c.stat.fall, walls: c.stat.wall, tiers: [...c.stat.tiers], rank: c.rank, fin: c.finished, low: c.stunTime > 0 ? c.V : -1, top: c.p.top, progress: c.progress, others: r.cars.filter((q) => q !== c).map((q) => q.progress), lap: c.lap, laps: r.laps, lead: r.order[0], sx: p.x };
});
const held = new Set(), key = async (k, on) => { if (on === held.has(k)) return; if (on) { held.add(k); await page.keyboard.down(k); } else { held.delete(k); await page.keyboard.up(k); } };
const q = []; let nx = 0, tn = 0, duty = 0, dir = 0, t0 = 0, itemT = 0, last = null, n = 0, near = 0, lead150 = 0, lastLead = 0, sxMin = 1, sxMax = 0, lowest = 1, pics = 0, started = null; const slow = [], seen = [];
for (;;) {
  const st = await read(); if (st.fin || st.scr !== 'race') { last = st.fin ? st : last; break; }
  const now = performance.now(); q.push(st); if (q.length > o.react + 1) q.shift(); const d = q[0]; if (now > tn) { tn = now + 600 + Math.random() * 900; nx = (Math.random() * 2 - 1) * o.noise; }
  await key('ArrowUp', st.ph === 'racing' || st.t > -o.hold); const ye = Math.atan2(d.lx + nx - d.x, d.look) - d.yaw, kNow = d.ks[1], kMax = d.ks.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0); let u = ye * 7 + kNow * d.V * 0.35;
  await key('ArrowDown', d.V > d.lv + 14 && !dir && d.gr);
  if (o.drift) { if (!dir && Math.abs(kMax) > o.bend && Math.abs(kNow) > o.bend * 0.7 && d.gr && d.V > 45) { dir = Math.sign(kNow); t0 = now; await key(dir > 0 ? 'ArrowLeft' : 'ArrowRight', false); await key(dir > 0 ? 'ArrowRight' : 'ArrowLeft', true); await key('ShiftLeft', true); } else if (dir) { const T = now - t0; if ((Math.abs(d.ks[2]) < 0.004 && T > 350) || T > 5000 || d.ks[2] * dir < 0) { await key('ShiftLeft', false); dir = 0; } else u = ye * 6 + dir * 0.35; } }
  const mag = Math.min(1, Math.abs(u)); duty += mag; let on = false; if (duty >= 0.6) { on = true; duty = Math.min(0.5, duty - 1); } if (mag < 0.08) on = false; await key('ArrowRight', on && u > 0); await key('ArrowLeft', on && u < 0);
  if (st.item && !itemT) itemT = now + 500 + Math.random() * 2500; if (itemT && now > itemT) { await page.keyboard.press('KeyE', { delay: 40 }); itemT = 0; }
  if (st.ph === 'racing') {
    if (!started && st.t >= 4) started = st.progress; if (st.t > 5) { n++; if (st.others.filter((p) => Math.abs(p - st.progress) < 40).length >= 2) near++; if (Math.max(...st.others) - st.progress < 150) lead150++; }
    if (last && st.lap === st.laps && last.lead !== st.lead) lastLead++; if (st.drift) { sxMin = Math.min(sxMin, st.sx); sxMax = Math.max(sxMax, st.sx); } if (st.low >= 0) lowest = Math.min(lowest, st.low / st.top); if (last && st.t - last.t > 0.1) slow.push(st.t - last.t);
    const why = last && st.hits > last.hits ? 'hit' : st.drift && dir && now - t0 > 900 && !seen.includes(`d${st.lap}${Math.round(st.s / 400)}`) ? 'drift' : st.t > 20 && st.others.filter((p) => Math.abs(p - st.progress) < 25).length > 2 && !seen.includes(`p${st.lap}`) ? 'pack' : ''; if (why === 'drift') seen.push(`d${st.lap}${Math.round(st.s / 400)}`); if (why === 'pack') seen.push(`p${st.lap}`);
    if (shots && why && pics < 24) { pics++; await page.screenshot({ path: join(out, `${track}-${String(pics).padStart(2, '0')}-${why}-s${Math.round(st.s)}.png`) }); }
  }
  last = st; await page.waitForTimeout(6);
}
for (const k of [...held]) await key(k, false); await page.waitForFunction(() => window.__ag.app.screen === 'results', null, { timeout: 40000 }).catch(() => {}); await page.waitForTimeout(1500); if (shots) await page.screenshot({ path: join(out, `${track}-results.png`) });
const res = await page.evaluate(() => { const v = window.__ag.app.results; return v && v.rows.map((r) => ({ me: r.isPlayer, t: r.time })); }); const T = (res ?? []).map((r) => r.t).sort((a, b) => a - b), mine = res?.find((r) => r.me)?.t ?? 0, pct = (v) => `${Math.round((v / Math.max(1, n)) * 100)}%`;
console.log(`${track} ${diff} ${who}: place ${res ? res.findIndex((r) => r.me) + 1 : '?'}, ${mine.toFixed(1)} s, winning margin ${(T[1] - T[0]).toFixed(2)} s, 1st-8th ${(T[7] - T[0]).toFixed(1)} s, 2+ rivals within 40 m ${pct(near)}, leader within 150 m ${pct(lead150)}, lead changes on the last lap ${lastLead}, hits ${last.hits} (kept ${Math.round(lowest * 100)}% of class speed at worst), falls ${last.falls}, drifts by tier ${last.tiers.join('/')}, after 4 s ${Math.round(started)} m, car centre in drifts ${Math.round(sxMin * 100)}-${Math.round(sxMax * 100)}% of the width, gaps in the controls over 0.1 s: ${slow.length}${errors.length ? `, ERRORS ${[...new Set(errors)].slice(0, 3).join(' | ')}` : ', no console errors'}`);
clearTimeout(stop); await browser.close(); await server?.close(); process.exit(errors.length ? 1 : 0);
