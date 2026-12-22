#!/usr/bin/env node
/**
 * Headless race lab.
 *   npm run sim                          all registered tracks, 4 AI races per class + driver study + assertions (exit code 1 on failure)
 *   npm run sim -- --track proving --races 8 --class pro
 *   npm run sim -- --study               only the average human / drift expert / no-drift comparison and medal check
 *   npm run sim -- --feel                step responses: launch, steering, drift, wall, jump (numbers; --png writes shots/sim/feel.png)
 *   npm run sim -- --human [--races 25]  a person at the keyboard (src/sim/human.ts) against the field: how close and how contested the races are, with the targets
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

if (arg('human')) {
  const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; }, pct = (v) => `${Math.round(v * 100)}%`.padStart(4), who = arg('who');
  // beginners may lose touch with the front above Cadet, and someone who drives well may run away on Cadet: only the pairs a class is made for have to meet the targets
  const plan = [['beginner', 'cadet', true], ['decent', 'cadet'], ['beginner', 'pro'], ['decent', 'pro', true], ['expert', 'pro', true], ['decent', 'apex', true], ['expert', 'apex', true]].filter(([w, d]) => (!klass || d === klass) && (!who || w === who)), place = {};
  for (const [w, d, goal] of plan) {
    const rows = []; for (const def of defs.filter((q) => q.id !== 'proving' || only)) rows.push([def.id, Array.from({ length: races }, (_, i) => H.runHuman(def, d, 500 + i * 23, specs, H.HUMANS[w]))]);
    console.log(`\n${w} on ${d}, ${races} races per circuit\n            margin   2+ in 40m  alone  leader<150m  last-lap lead change  place (wins, top 3)  behind winner   gaps to the winner, 2nd .. 8th             hits  falls  tiers/race    km/h me/AI (AI engine)`);
    const sum = (R) => { const m = (f) => mean(R.map(f)); return { margin: med(R.map((r) => r.margin)), near2: m((r) => r.near2), alone: m((r) => r.alone), lead150: m((r) => r.lead150), last: m((r) => (r.lastLead > 0 ? 1 : 0)), changes: m((r) => r.leadChanges), rank: m((r) => r.rank), win: m((r) => (r.rank === 1 ? 1 : 0)), top3: m((r) => (r.rank <= 3 ? 1 : 0)), behind: med(R.map((r) => r.toWin)), gaps: [1, 2, 3, 4, 5, 6, 7].map((k) => med(R.map((r) => { const t = [...r.field].sort((a, b) => a - b); return t[k] - t[0]; }))), hits: m((r) => r.hits), falls: m((r) => r.falls), tiers: [0, 1, 2].map((k) => m((r) => r.tiers[k])), v: ['vMe', 'vAi', 'vAiFree'].map((k) => Math.round(Math.max(...R.map((r) => r[k])) * 3.6)) }; };
    const line = (n, R) => { const q = sum(R); console.log(`${n.padEnd(11)} ${q.margin.toFixed(2).padStart(5)}s      ${pct(q.near2)}   ${pct(q.alone)}         ${pct(q.lead150)}         ${pct(q.last)} (${q.changes.toFixed(0)} in all)       ${q.rank.toFixed(1)} (${pct(q.win).trim()}, ${pct(q.top3).trim()})         ${q.behind.toFixed(1).padStart(5)}s   ${q.gaps.map((g) => g.toFixed(1).padStart(4)).join(' ')}   ${q.hits.toFixed(1).padStart(6)}   ${q.falls.toFixed(1)}   ${q.tiers.map((t) => t.toFixed(1)).join('/')}   ${q.v[0]}/${q.v[1]} (${q.v[2]})`); return q; };
    for (const [n, R] of rows) line(n, R);
    const q = line('ALL', rows.flatMap(([, R]) => R)); place[`${w}/${d}`] = q.rank;
    if (goal) { check(q.margin < 1.5, `${w}/${d}: winning margin ${q.margin.toFixed(2)} s`); check(q.near2 > (w === 'expert' ? 0.38 : 0.45), `${w}/${d}: two rivals near for only ${pct(q.near2)}`); check(q.lead150 > 0.5, `${w}/${d}: leader in reach for only ${pct(q.lead150)}`); check(q.last > 0.4, `${w}/${d}: last-lap lead change in only ${pct(q.last)}`); }
    if (d === 'pro') check(q.gaps[6] > 4 && q.gaps[6] < 10, `${w}/${d}: 1st to 8th ${q.gaps[6].toFixed(1)} s (want 4-10)`);
    check(q.v[1] <= Math.max(q.v[0], H.FEEL.vCap * H.CLASS_TOP[d] * 3.6) * 1.02, `${w}/${d}: a rival does ${q.v[1]} km/h, the person ${q.v[0]}`);
  }
  if (place['beginner/pro'] && place['expert/pro']) check(place['beginner/pro'] - place['expert/pro'] > 1.5, `driving well gains too little on Pro: beginner ${f1(place['beginner/pro'])}, expert ${f1(place['expert/pro'])}`);
  console.log(fails.length ? `\nFAILED\n - ${fails.join('\n - ')}` : '\nALL TARGETS MET'); process.exit(fails.length ? 1 : 0);
}

if (arg('rules')) {
  const real = defs.filter((q) => q.id !== 'proving' || only), ks = klass ? [klass] : ['cadet', 'pro', 'apex'];
  console.log('launch, metres 4 s after GO (throttle down this long before GO):'); for (const d of ks) console.log(`   ${d.padEnd(6)}` + [['perfect 0.6', 0.6], ['good 1.2', 1.2], ['held 3.2', 3.2], ['at GO', 0.02], ['0.3 late', -0.3]].map(([n, h]) => { const r = H.launch(real[0], d, specs[0], h); return `${n}: ${Math.round(r.dist)} m${r.overheat > 0.5 ? ' (hot)' : ''}`; }).join('   '));
  console.log('cost of a hit, seconds (lowest speed kept):'); for (const d of ks) console.log(`   ${d.padEnd(6)}` + ['missile', 'mine', 'comet', 'emp'].map((it) => { const R = real.flatMap((def) => [0.02, 0.31, 0.55, 0.83].map((f) => H.hitCost(def, d, specs[0], it, H.getTrack(def).length * f))); const lost = R.map((r) => r.lost).sort((a, b) => a - b); return `${it} ${f1(mean(lost))} (${f1(lost[0])}-${f1(lost.at(-1))}, ${Math.round(mean(R.map((r) => r.low)) * 100)}%)`; }).join('   '));
  for (const def of real) for (const d of ks) {
    const L = H.getTrack(def).length, n = 5, run = (w, o) => Array.from({ length: n }, (_, i) => H.runHuman(def, d, 40 + i * 7, specs, w, { solo: true, laps: 3, car: specs[0].id, ...o })), lap = (R) => mean(R.flatMap((r) => r.laps.slice(1)));
    const drv = run({ ...H.HUMANS.decent, noise: 0.5, react: 0 }), dec = run(H.HUMANS.decent), grip = run({ ...H.HUMANS.decent, drift: false }), none = run({ noise: 0, react: 0, drift: false, items: true, hold: 0.6 }, { noSteer: true });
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
  // people against the field: car 0 is driven like a person of a given level
  if (!arg('study')) {
    const P = { novice: { drift: 0.05, pace: 0.8, wobble: 1.4, mistakes: 6, start: 3 }, average: { drift: 0.45, pace: 0.9, wobble: 0.8, mistakes: 2.5, start: 1 }, expert: { drift: 1, pace: 1, wobble: 0.05, mistakes: 0.2, start: 0.6 } }, n = Math.max(12, races);
    console.log('average finishing place (starting last): ' + [['novice', 'cadet', 1, 5.5], ['average', 'cadet', 1, 3.5], ['average', 'pro', 1.5, 5], ['expert', 'pro', 1, 2.5], ['expert', 'apex', 1, 4.6]].map(([w, d, lo, hi]) => { const r = mean(Array.from({ length: n }, (_, i) => H.runRace(def, d, 900 + i * 31, specs, { player: P[w] }).playerRank)); check(r >= lo && r <= hi, `${def.id}: ${w} player finishes ${f1(r)} on ${d} (want ${lo}-${hi})`); return `${w} on ${d} ${f1(r)}`; }).join(', '));
  }
  // determinism
  const a = H.runRace(def, 'pro', 7, specs, { laps: 1 }), b = H.runRace(def, 'pro', 7, specs, { laps: 1 }); check(JSON.stringify(a) === JSON.stringify(b), `${def.id}: not deterministic`);
  // drivers
  const seeds = [1, 2, 3, 4, 5], study = (n, cfg) => { const r = seeds.map((s) => H.runSolo(def, 'pro', cfg, s, specs[0])); const lap = mean(r.flatMap((q) => q.laps)); console.log(`  ${n.padEnd(22)} race ${f1(mean(r.map((q) => q.time)))}s (best ${f1(Math.min(...r.map((q) => q.time)))})  lap ${lap.toFixed(2)}s  walls ${f1(mean(r.map((q) => q.walls)))}  falls ${f1(mean(r.map((q) => q.falls)))}  tiers ${[0, 1, 2].map((k) => f1(mean(r.map((q) => q.tiers[k])))).join('/')}  ghost ${Math.round(r[0].ghostBytes / 102.4) / 10} KB`); return { lap, time: mean(r.map((q) => q.time)), r }; };
  console.log('time trial at Pro:');
  const nov = study('novice', { drift: 0.05, pace: 0.8, wobble: 1.4, mistakes: 6, start: 3, items: true });
  const avg = study('average human', { drift: 0.45, pace: 0.9, wobble: 0.8, mistakes: 2.5, start: 1 });
  const grip = study('clean, never drifts', { drift: 0, pace: 1, wobble: 0.05 });
  const exp = study('drift expert', { drift: 1, pace: 1.0, wobble: 0.05 });
  const gain = grip.lap - exp.lap; console.log(`  drifting is worth ${gain.toFixed(2)} s per lap (goal 3-6)`);
  check(gain > 2, `${def.id}: drifting gains only ${gain.toFixed(2)} s per lap`);
  // medals: silver is what somebody who plays racing games does, bronze a first evening, gold halfway to the scripted expert, author the expert. People: src/sim/human.ts, average of all cars
  const person = (w) => mean(specs.flatMap((sp) => [40, 47, 54].map((s) => H.runHuman(def, 'pro', s, specs, H.HUMANS[w], { solo: true, car: sp.id }).time))), first = person('beginner'), dec = person('decent'), top = mean(specs.map((sp) => H.runSolo(def, 'pro', { drift: 1, pace: 1, wobble: 0.05 }, 1, sp).time));
  const [au, go, si, br] = def.medals, medal = (t) => (t <= au ? 'author' : t <= go ? 'gold' : t <= si ? 'silver' : t <= br ? 'bronze' : 'none'), want = [top * 1.002, (top + dec) / 2, dec * 1.012, first * 1.02].map((v) => Math.round(v));
  console.log(`  medals ${def.medals.join('/')}: beginner ${f1(first)} s ${medal(first)}, decent ${f1(dec)} s ${medal(dec)}, expert ${f1(top)} s ${medal(top)}   suggested ${want.join('/')}`);
  check(medal(first) === 'bronze' && medal(dec) === 'silver' && medal(top) === 'author', `${def.id}: medals ${def.medals.join('/')} do not fit the sim, suggested ${want.join('/')}`);
  check(Math.abs(exp.r[0].ghostEnd - exp.r[0].length * def.laps) < 40, `${def.id}: ghost does not end at the line`);
}
console.log(fails.length ? `\nFAILED\n - ${fails.join('\n - ')}` : '\nALL CHECKS PASSED'); process.exitCode = fails.length ? 1 : 0;
