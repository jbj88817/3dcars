#!/usr/bin/env node
/**
 * Headless race lab.
 *   npm run sim                          all registered tracks, 4 AI races per class + driver study + assertions (exit code 1 on failure)
 *   npm run sim -- --track proving --races 8 --class pro
 *   npm run sim -- --study               only the average human / drift expert / no-drift comparison and medal check
 *   npm run sim -- --feel                step responses: launch, steering, drift, wall, jump (numbers; --png writes shots/sim/feel.png)
 *   npm run sim -- --human [--races 25]  a person at the keyboard (src/sim/human.ts) against the field: who wins, how close and how contested the races are, with the targets
 *   npm run sim -- --pace                how fast rivals are at each effort (PACE in src/sim/pace.ts); run it, then --par, after a change of handling, items, cars or a track
 *   npm run sim -- --par [--track <id>]  finds the par times of the rivals (PAR in src/sim/pace.ts)
 *   npm run sim -- --rules               launch, cost of hits, walls without steering, drift tiers per corner, for a human driver, with the targets
 *   npm run sim -- --map --track <id>    where on the lap cars touch walls, bump, fall and overtake, per 100 m
 */
import { importTs } from './lib/ts.mjs';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1] === undefined || process.argv[i + 1].startsWith('--') ? true : process.argv[i + 1]; };
const H = await importTs('src/sim/harness.ts');
const only = arg('track'), races = +arg('races', 4), klass = arg('class');
let defs;
if (only) defs = [(await importTs(`src/tracks/${only}/layout.ts`)).def]; else defs = (await importTs('src/tracks/index.ts')).trackDefs;
let specs = H.FALLBACK_SPECS;
for (const f of ['src/cars/specs.ts', 'src/cars/index.ts']) { try { const m = await importTs(f); const s = m.specs ?? m.SPECS ?? m.carSpecs ?? m.CAR_SPECS ?? m.carLibrary?.specs; if (Array.isArray(s) && s.length) { specs = s; break; } } catch { /* not there yet */ } }
const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), f1 = (v) => v.toFixed(1);
const fails = []; const check = (ok, msg) => { if (!ok) fails.push(msg); };

if (arg('feel')) { const { feel } = await import('./lib/feel.mjs'); await feel(H, specs, arg('png')); process.exit(0); }

/** Person races in parallel, one process per ten races: [{ t: circuit, d: class, w: person, n: races, s0: first seed, par? }] → results in the same order. */
async function people(cells) {
  const { spawn } = await import('node:child_process'), { cpus } = await import('node:os'), { fileURLToPath } = await import('node:url');
  const jobs = cells.flatMap((c, i) => Array.from({ length: Math.ceil(c.n / 10) }, (_, k) => ({ ...c, i, n: Math.min(10, c.n - k * 10), s0: (c.s0 ?? 500) + k * 230 }))), out = cells.map(() => []); let next = 0;
  const lane = async () => { while (next < jobs.length) { const j = jobs[next++]; await new Promise((ok, no) => { const p = spawn(process.execPath, [fileURLToPath(import.meta.url), '--cell', JSON.stringify(j)], { stdio: ['ignore', 'pipe', 'inherit'] }); let t = ''; p.stdout.on('data', (q) => (t += q)); p.on('close', (e) => { if (e) return no(new Error(`cell ${j.t} ${j.d} ${j.w} failed`)); out[j.i].push(...JSON.parse(t)); ok(); }); }); } };
  await Promise.all(Array.from({ length: Math.max(1, cpus().length - 1) }, lane)); return out;
}
if (arg('cell') && JSON.parse(arg('cell')).e !== undefined) {
  const j = JSON.parse(arg('cell')), def = (await importTs(`src/tracks/${j.t}/layout.ts`)).def, R = Array.from({ length: j.n }, (_, i) => H.paceAt(def, j.d, specs, j.e, j.s0 + i * 23)).flat();
  await new Promise((ok) => process.stdout.write(JSON.stringify(R), ok)); process.exit(0);
} else if (arg('pace')) {
  const cells = defs.flatMap((def) => ['cadet', 'pro', 'apex'].flatMap((d) => H.EFFORTS.map((e) => ({ t: def.id, d, w: 'rivals', e, n: +arg('races', 12) })))), R = await people(cells);
  console.log('PACE for src/sim/pace.ts:'); for (const def of defs) console.log(`  ${def.id}: { ${['cadet', 'pro', 'apex'].map((d) => { const v = H.EFFORTS.map((e) => { const r = R[cells.findIndex((c) => c.t === def.id && c.d === d && c.e === e)].sort((a, b) => a - b); return r[r.length >> 1]; }); for (let k = 1; k < v.length; k++) v[k] = Math.min(v[k], v[k - 1] - 0.1); return `${d}: [${v.map((x) => x.toFixed(1)).join(', ')}]`; }).join(', ')} },`);
  process.exit(0);
} else if (arg('cell')) {
  const j = JSON.parse(arg('cell')), def = (await importTs(`src/tracks/${j.t}/layout.ts`)).def; if (j.par !== undefined) (H.PAR[j.t] ??= {})[j.d] = j.par;
  const R = Array.from({ length: j.n }, (_, i) => { const r = H.runHuman(def, j.d, j.s0 + i * 23, specs, { ...H.PEOPLE[j.w], ...j.style }, { car: j.car }); return { ...r, prog: 0, drifts: 0, best: Math.min(...r.field.slice(1)) }; });
  await new Promise((ok) => process.stdout.write(JSON.stringify(R), ok)); process.exit(0);
} else if (arg('par')) {
  // The best rival's plan is the average race time of two kinds of driver (src/sim/human.ts: one brakes, one never lifts) plus so many seconds. Their own times hardly depend on the rivals, so one round is enough.
  const aim = { cadet: [['decent', 'sloppyDecent'], +arg('cadet', -3.5)], pro: [['decent', 'sloppyDecent'], +arg('pro', -2.7)], apex: [['expert', 'sloppyGood'], +arg('apex', -2.9)] }, n = +arg('races', 30), extra = { perihelion: { cadet: -1.5, pro: -1.8, apex: -0.3 } }; // the finale is a little harder
  const cells = defs.flatMap((def) => ['cadet', 'pro', 'apex'].flatMap((d) => aim[d][0].map((w) => ({ t: def.id, d, w, n, s0: 3000 })))), R = await people(cells);
  const time = (t, d, w) => { const x = R[cells.findIndex((c) => c.t === t && c.d === d && c.w === w)].map((r) => r.time).sort((p, q) => p - q); return mean(x.slice(Math.floor(n * 0.1), Math.ceil(n * 0.9))); };
  console.log('PAR for src/sim/pace.ts:'); for (const def of defs) console.log(`  ${def.id}: { ${['cadet', 'pro', 'apex'].map((d) => `${d}: ${(mean(aim[d][0].map((w) => time(def.id, d, w))) + aim[d][1] + (extra[def.id]?.[d] ?? 0)).toFixed(1)}`).join(', ')} },   // ${['cadet', 'pro', 'apex'].map((d) => aim[d][0].map((w) => `${w} ${time(def.id, d, w).toFixed(1)}`).join(', ')).join(' | ')}`);
  process.exit(0);
}

if (arg('human')) {
  const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; }, pct = (v) => `${Math.round(v * 100)}%`.padStart(4), who = arg('who');
  const plan = [['beginner', 'cadet'], ['decent', 'cadet'], ['beginner', 'pro'], ['decent', 'pro'], ['expert', 'pro'], ['decent', 'apex'], ['expert', 'apex']].filter(([w, d]) => (!klass || d === klass) && (!who || w === who)), real = defs.filter((q) => q.id !== 'proving' || only);
  const cells = plan.flatMap(([w, d]) => real.map((def) => ({ t: def.id, d, w, n: races }))), res = await people(cells);
  /** Mean over all races inside lo..hi, give or take two standard errors. */
  const want = (what, R, f, lo, hi, show = (v) => v.toFixed(2)) => { const v = R.map(f), m = mean(v), se = Math.sqrt(mean(v.map((q) => (q - m) ** 2)) / v.length); check(m + 2 * se >= lo && m - 2 * se <= hi, `${what} ${show(m)} (want ${show(lo)} to ${show(hi)})`); };
  const win = (r) => +(r.rank === 1), last = (r) => +(r.lastLead > 0), own = (R) => med(R.filter(win).map((r) => r.margin));
  for (const [w, d] of plan) {
    console.log(`\n${w} on ${d}, ${races} races per circuit\n            place   wins  top 3   winning margin (own)  last-lap lead change   2+ in 40m  alone  leader<150m   behind winner   gaps to the winner, 2nd .. 8th             hits  falls  tiers/race    km/h me/AI (AI engine)`);
    const line = (n, R) => { const m = (f) => mean(R.map(f)), gaps = [1, 2, 3, 4, 5, 6, 7].map((k) => med(R.map((r) => { const t = [...r.field].sort((a, b) => a - b); return t[k] - t[0]; }))), v = ['vMe', 'vAi', 'vAiFree'].map((k) => Math.round(Math.max(...R.map((r) => r[k])) * 3.6));
      console.log(`${n.padEnd(11)} ${m((r) => r.rank).toFixed(2)}   ${pct(m(win))}   ${pct(m((r) => +(r.rank <= 3)))}   ${med(R.map((r) => r.margin)).toFixed(2).padStart(5)}s (${R.some(win) ? own(R).toFixed(1) + 's' : '-'})`.padEnd(56) + `${pct(m(last))} (${m((r) => r.leadChanges).toFixed(0)} in all)        ${pct(m((r) => r.near2))}   ${pct(m((r) => r.alone))}     ${pct(m((r) => r.lead150))}        ${med(R.map((r) => r.toWin)).toFixed(1).padStart(5)}s      ${gaps.map((g) => g.toFixed(1).padStart(4)).join(' ')}   ${m((r) => r.hits).toFixed(1).padStart(6)}   ${m((r) => r.falls).toFixed(1)}   ${[0, 1, 2].map((k) => m((r) => r.tiers[k]).toFixed(1)).join('/')}   ${v[0]}/${v[1]} (${v[2]})`); return { v, spread: gaps[6] }; };
    real.forEach((def, i) => { const q = line(def.id, res[plan.findIndex(([a, b]) => a === w && b === d) * real.length + i]); if (w === 'decent' && d === 'pro') check(q.spread > 4 && q.spread < 10, `${def.id}/pro: 1st to 8th ${q.spread.toFixed(1)} s (want 4 to 10)`); });
    const all = res.slice(plan.findIndex(([a, b]) => a === w && b === d) * real.length).slice(0, real.length).flat(), q = line('ALL', all), k = `${w} on ${d}:`, perc = (v) => `${Math.round(v * 100)}%`;
    // driving well has to pay: an expert wins on Pro and is challenged on Apex, a decent player wins now and then on Pro and every other race on Cadet, a beginner is in the last group but not alone
    if (d === 'pro') { if (w === 'beginner') want(`${k} place`, all, (r) => r.rank, 5, 6.5); else if (w === 'decent') { want(`${k} place`, all, (r) => r.rank, 2.5, 4); want(`${k} wins`, all, win, 0.15, 0.3, perc); want(`${k} lead changes on the last lap in`, all, last, 0.4, 0.65, perc); } else { want(`${k} place`, all, (r) => r.rank, 1, 1.5); want(`${k} wins`, all, win, 0.65, 1, perc); check(own(all) >= 1 && own(all) <= 4, `${k} wins by ${own(all).toFixed(1)} s (want 1 to 4)`); } }
    if (w === 'decent' && d === 'cadet') { want(`${k} wins`, all, win, 0.35, 0.6, perc); check(med(all.map((r) => r.margin)) < 3, `${k} winning margin ${med(all.map((r) => r.margin)).toFixed(1)} s (want under 3)`); }
    if (w === 'expert' && d === 'apex') want(`${k} wins`, all, win, 0.35, 0.5, perc);
    // and nobody a class is made for should race alone
    if ((w === 'beginner' && d === 'cadet') || (w === 'decent' && d !== 'cadet')) want(`${k} two rivals within 40 m`, all, (r) => r.near2, 0.45, 1, perc);
    check(q.v[1] <= Math.max(q.v[0], H.FEEL.vCap * H.CLASS_TOP[d] * 3.6) * 1.02, `${k} a rival does ${q.v[1]} km/h, the person ${q.v[0]}`);
  }
  console.log(fails.length ? `\nFAILED\n - ${fails.join('\n - ')}` : '\nALL TARGETS MET'); process.exit(fails.length ? 1 : 0);
}

if (arg('rules')) {
  const real = defs.filter((q) => q.id !== 'proving' || only), ks = klass ? [klass] : ['cadet', 'pro', 'apex'];
  console.log('launch, metres 4 s after GO (throttle down this long before GO):'); for (const d of ks) console.log(`   ${d.padEnd(6)}` + [['perfect 0.6', 0.6], ['good 1.2', 1.2], ['held 3.2', 3.2], ['at GO', 0.02], ['0.3 late', -0.3]].map(([n, h]) => { const r = H.launch(real[0], d, specs[0], h); return `${n}: ${Math.round(r.dist)} m${r.overheat > 0.5 ? ' (hot)' : ''}`; }).join('   '));
  console.log('cost of a hit, seconds (lowest speed kept):'); for (const d of ks) console.log(`   ${d.padEnd(6)}` + ['missile', 'mine', 'comet', 'emp'].map((it) => { const R = real.flatMap((def) => [0.02, 0.31, 0.55, 0.83].map((f) => H.hitCost(def, d, specs[0], it, H.getTrack(def).length * f))); const lost = R.map((r) => r.lost).sort((a, b) => a - b); return `${it} ${f1(mean(lost))} (${f1(lost[0])}-${f1(lost.at(-1))}, ${Math.round(mean(R.map((r) => r.low)) * 100)}%)`; }).join('   '));
  for (const def of real) for (const d of ks) {
    const L = H.getTrack(def).length, n = 12, run = (w, o) => Array.from({ length: n }, (_, i) => H.runHuman(def, d, 40 + i * 7, specs, w, { solo: true, laps: 3, car: specs[0].id, ...o })), lap = (R) => mean(R.flatMap((r) => r.laps.slice(1)));
    const drv = run({ ...H.HUMANS.decent, noise: 0.5, react: 0 }), dec = run(H.HUMANS.decent), grip = run({ ...H.HUMANS.decent, drift: false }), none = run({ noise: 0, react: 0, drift: false, items: true, hold: 0.6, dare: 14 }, { noSteer: true });
    const t3 = {}; let t2 = 0, all = 0; for (const r of dec) for (const q of r.drifts) { const k = Math.round((((q.s % L) + L) % L) / 60); all++; if (q.charge >= 2) t2++; if (q.charge >= 2.99) t3[k] = (t3[k] ?? 0) + 1; }
    const places = Object.entries(t3).filter(([, v]) => v >= n * 3 * 0.3); // reached on at least 3 laps in 10
    const hit = mean(['missile', 'mine', 'comet'].flatMap((it) => [0.02, 0.31, 0.55, 0.83].map((f) => H.hitCost(def, d, specs[0], it, L * f).lost))), slow = lap(none) / lap(drv) - 1, gain = lap(grip) - lap(dec);
    check(slow >= 0.35, `${def.id}/${d}: full throttle without steering is only ${Math.round(slow * 100)}% slower`); check(hit > 0.7 && hit < 1.5, `${def.id}/${d}: a hit costs ${hit.toFixed(2)} s`); if (d === 'pro') { check(places.length >= 3, `${def.id}: tier 3 in only ${places.length} corners`); check(gain > 2 && gain < 5, `${def.id}: drifting is worth ${f1(gain)} s a lap for a decent driver`); }
    console.log(`${def.id.padEnd(11)} ${d.padEnd(5)} hit ${hit.toFixed(2)}s  lap: good driver ${f1(lap(drv))}s, decent ${f1(lap(dec))}s, decent without drifting ${f1(lap(grip))}s (drift worth ${f1(lap(grip) - lap(dec))}s)   full throttle, no steering ${f1(lap(none))}s = +${Math.round((lap(none) / lap(drv) - 1) * 100)}%   drifts per lap ${f1(all / n / 3)}, tier 2+ ${Math.round((t2 / all) * 100)}%, tiers ${[0, 1, 2].map((k) => f1(mean(dec.map((r) => r.tiers[k])) / 3)).join('/')}, tier 3 corners: ${places.length} (s ${places.map(([k]) => k * 60).join(', ')})  walls ${f1(mean(dec.map((r) => r.walls)) / 3)} falls ${f1(mean(dec.map((r) => r.falls)) / 3)}`);
  }
  console.log(fails.length ? `\nFAILED\n - ${fails.join('\n - ')}` : '\nALL TARGETS MET'); process.exit(fails.length ? 1 : 0);
}

if (arg('map')) {
  for (const def of defs) for (const d of klass ? [klass] : ['cadet', 'pro', 'apex']) {
    const L = H.getTrack(def).length, n = Math.ceil(L / 100), bins = Array.from({ length: n }, () => ({ wall: 0, fall: 0, side: 0, tail: 0, pass: 0, hit: 0, left: 0, f: 0 })), R = Array.from({ length: races }, (_, i) => H.runRace(def, d, 100 + i * 17, specs));
    for (const r of R) for (const q of r.spots) { const b = bins[Math.min(n - 1, Math.floor(q.s / 100))]; b[q.k]++; if (q.k === 'wall') { b.f = Math.max(b.f, q.f); if (q.x < 0) b.left++; } }
    const v = (x) => String((x / races).toFixed(1)).padStart(6), worst = [...bins.keys()].sort((a, b) => bins[b].wall + bins[b].fall * 6 + bins[b].side + bins[b].tail - bins[a].wall - bins[a].fall * 6 - bins[a].side - bins[a].tail).slice(0, 14).sort((a, b) => a - b);
    console.log(`\n${def.id} ${d}: per race (8 cars, ${def.laps} laps)\n     from s   walls (left%, hardest)   falls  side  tail   passes`);
    for (const k of worst) { const b = bins[k]; console.log(`   ${String(k * 100).padStart(6)}  ${v(b.wall)}  ${String(b.wall ? Math.round((b.left / b.wall) * 100) : 0).padStart(4)}%  ${b.f.toFixed(0).padStart(3)} m/s  ${v(b.fall)}${v(b.side)}${v(b.tail)}  ${v(b.pass)}`); }
    const early = R.flatMap((r) => r.spots).filter((q) => q.t < 12); console.log(`   first 12 s: ${v(early.filter((q) => q.k === 'side').length)} side ${v(early.filter((q) => q.k === 'tail').length)} tail; whole race ${v(R.flatMap((r) => r.spots).filter((q) => q.k === 'side').length)} side ${v(R.flatMap((r) => r.spots).filter((q) => q.k === 'tail').length)} tail`);
  }
  process.exit(0);
}

for (const def of defs) {
  const track = H.getTrack(def);
  console.log(`\n═══ ${def.name} (${def.id})  ${Math.round(track.length)} m, ${def.laps} laps ═══`);
  if (!arg('study')) for (const d of klass ? [klass] : ['cadet', 'pro', 'apex']) {
    const R = []; const t0 = performance.now();
    for (let i = 0; i < races; i++) R.push(H.runRace(def, d, 100 + i * 17, specs));
    const ms = (performance.now() - t0) / R.reduce((a, r) => a + r.simTime, 0);
    const laps = R.flatMap((r) => r.laps).sort((a, b) => a - b), gap = R.map((r) => r.times[7] - r.times[0]), merge = (k) => { const o = {}; for (const r of R) for (const [q, v] of Object.entries(r[k])) o[q] = (o[q] ?? 0) + v; return Object.entries(o).map(([q, v]) => `${q} ${(v / races).toFixed(1)}`).join(', '); };
    console.log(`${d.padEnd(5)} win ${f1(mean(R.map((r) => r.times[0])))}s  spread 1st-8th ${f1(mean(gap))}s  field ${Math.round(mean(R.map((r) => r.spread)))} m   lap best ${f1(laps[0])} median ${f1(laps[laps.length >> 1])} worst ${f1(laps.at(-1))}   vmax ${Math.round(Math.max(...R.map((r) => r.maxV)) * 3.6)} km/h`);
    console.log(`      per race: overtakes ${f1(mean(R.map((r) => r.overtakes)))}  lead changes ${f1(mean(R.map((r) => r.leadChanges)))}  walls ${f1(mean(R.map((r) => r.walls)))} (scrape ${f1(mean(R.map((r) => r.scrape)))}s)  falls ${f1(mean(R.map((r) => r.falls)))}  bumps ${f1(mean(R.map((r) => r.bumps)))}  near misses ${f1(mean(R.map((r) => r.near)))}  tricks ${f1(mean(R.map((r) => r.tricks)))}  drift ${f1(mean(R.map((r) => r.drift)))}s tiers ${[0, 1, 2].map((k) => f1(mean(R.map((r) => r.tiers[k])))).join('/')}  pads ${f1(mean(R.map((r) => r.pads)))}`);
    console.log(`      items: ${merge('used')}\n      hits: ${merge('hits')}  blocked ${f1(mean(R.map((r) => r.blocked)))}   sim cost ${(ms).toFixed(2)} ms per race second`);
    const wins = {}; for (const r of R) { wins[r.specs[0]] = (wins[r.specs[0]] ?? 0) + 1; } console.log(`      winners by car: ${JSON.stringify(wins)}`);
    check(R.every((r) => r.nan === 0), `${def.id}/${d}: NaN in the sim`); check(R.every((r) => r.finished), `${def.id}/${d}: a race never finished`);
    check(Math.max(...R.map((r) => r.maxStuck)) < 2.5, `${def.id}/${d}: a car was stuck for ${f1(Math.max(...R.map((r) => r.maxStuck)))} s`);
    check(mean(R.map((r) => r.falls)) < 8, `${def.id}/${d}: AI falls off too often (${f1(mean(R.map((r) => r.falls)))} per race)`);
    check(mean(R.map((r) => r.overtakes)) > 15, `${def.id}/${d}: processional race (${f1(mean(R.map((r) => r.overtakes)))} overtakes)`);
    check(mean(gap) > 2 && mean(gap) < 45, `${def.id}/${d}: finish spread ${f1(mean(gap))} s`);
  }
  // people against the field: car 0 is driven by a rival held back until it is as quick as the beginner and the decent player of src/sim/human.ts
  if (!arg('study')) {
    const P = { novice: { drift: 0.05, pace: 0.74, wobble: 1.4, mistakes: 6, start: 3 }, average: { drift: 0.3, pace: 0.84, wobble: 0.9, mistakes: 2.5, start: 1 }, expert: { drift: 1, pace: 1, wobble: 0.05, mistakes: 0.2, start: 0.6 } }, n = Math.max(12, races);
    console.log('average finishing place (starting last): ' + [['novice', 'cadet', 1, 5.5], ['average', 'cadet', 1, 3.5], ['average', 'pro', 1.5, 5], ['expert', 'pro', 1, 2.5], ['expert', 'apex', 1, 4.6]].map(([w, d, lo, hi]) => { const r = mean(Array.from({ length: n }, (_, i) => H.runRace(def, d, 900 + i * 31, specs, { player: P[w] }).playerRank)); check(r >= lo && r <= hi, `${def.id}: ${w} player finishes ${f1(r)} on ${d} (want ${lo}-${hi})`); return `${w} on ${d} ${f1(r)}`; }).join(', '));
  }
  // determinism
  const a = H.runRace(def, 'pro', 7, specs, { laps: 1 }), b = H.runRace(def, 'pro', 7, specs, { laps: 1 }); check(JSON.stringify(a) === JSON.stringify(b), `${def.id}: not deterministic`);
  // drivers
  const seeds = [1, 2, 3, 4, 5], study = (n, cfg) => { const r = seeds.map((s) => H.runSolo(def, 'pro', cfg, s, specs[0])); const lap = mean(r.flatMap((q) => q.laps)); console.log(`  ${n.padEnd(22)} race ${f1(mean(r.map((q) => q.time)))}s (best ${f1(Math.min(...r.map((q) => q.time)))})  lap ${lap.toFixed(2)}s  walls ${f1(mean(r.map((q) => q.walls)))}  falls ${f1(mean(r.map((q) => q.falls)))}  tiers ${[0, 1, 2].map((k) => f1(mean(r.map((q) => q.tiers[k])))).join('/')}  ghost ${Math.round(r[0].ghostBytes / 102.4) / 10} KB`); return { lap, time: mean(r.map((q) => q.time)), r }; };
  console.log('time trial at Pro:');
  const nov = study('novice', { drift: 0.05, pace: 0.74, wobble: 1.4, mistakes: 6, start: 3, items: true });
  const avg = study('average human', { drift: 0.3, pace: 0.84, wobble: 0.9, mistakes: 2.5, start: 1 });
  const grip = study('clean, never drifts', { drift: 0, pace: 1, wobble: 0.05 });
  const exp = study('drift expert', { drift: 1, pace: 1.0, wobble: 0.05 });
  const gain = grip.lap - exp.lap; console.log(`  drifting is worth ${gain.toFixed(2)} s per lap (goal 3-6)`);
  check(gain > 2, `${def.id}: drifting gains only ${gain.toFixed(2)} s per lap`);
  // medals: author is the scripted expert, gold a clean lap by somebody who knows the circuit, silver what somebody who plays racing games does, bronze a first evening. Somebody fast who leans on
  // the walls 20 times (`sloppyDecent`) gets silver. People: src/sim/human.ts, average of all cars
  const runs = (w) => specs.flatMap((sp) => [40, 47, 54].map((s) => H.runHuman(def, 'pro', s, specs, H.PEOPLE[w], { solo: true, car: sp.id }).time)), first = mean(runs('beginner')), dec = mean(runs('decent')), rough = mean(runs('sloppyDecent')), clean = Math.min(...runs('expert'), ...runs('sloppyGood')), top = mean(specs.map((sp) => H.runSolo(def, 'pro', { drift: 1, pace: 1, wobble: 0.05 }, 1, sp).time));
  const [au, go, si, br] = def.medals, medal = (t) => (t <= au ? 'author' : t <= go ? 'gold' : t <= si ? 'silver' : t <= br ? 'bronze' : 'none'), want = [top * 1.005, Math.min(rough * 0.992, clean * 1.005), dec * 1.012, first * 1.02].map((v) => Math.round(v));
  console.log(`  medals ${def.medals.join('/')}: beginner ${f1(first)} s ${medal(first)}, decent ${f1(dec)} s ${medal(dec)}, fast but rough ${f1(rough)} s ${medal(rough)}, best clean run ${f1(clean)} s ${medal(clean)}, scripted expert ${f1(top)} s ${medal(top)}   suggested ${want.join('/')}`);
  check(medal(first) === 'bronze' && medal(dec) === 'silver' && (medal(rough) === 'silver' || def.id === 'proving') && ['gold', 'author'].includes(medal(clean)) && medal(top) === 'author', `${def.id}: medals ${def.medals.join('/')} do not fit the sim, suggested ${want.join('/')}`);
  check(Math.abs(exp.r[0].ghostEnd - exp.r[0].length * def.laps) < 40, `${def.id}: ghost does not end at the line`);
}
console.log(fails.length ? `\nFAILED\n - ${fails.join('\n - ')}` : '\nALL CHECKS PASSED'); process.exitCode = fails.length ? 1 : 0;
