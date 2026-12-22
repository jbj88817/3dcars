/** Headless experiments, bundled by tools/sim.mjs. Not part of the game. */
import { createBus } from '../core/bus';
import type { CarSpec, Difficulty, TrackDef } from '../core/types';
import { FALLBACK_LIVERIES, FALLBACK_SPECS } from './fallbackSpecs';
import { EFFORTS, PACE, PAR } from './pace';
import { createRace, DIRECTOR, LUCK, type Entry, type Race } from './race';
import { SKILL } from './ai';
import { ROSTER } from './roster';
import { createTrack, type TrackRuntimeEx } from './track';
import { CLASS_TOP, FEEL, STEP } from './tuning';
import type { Car } from './vehicle';
import { createRecorder, loadGhost } from './ghost';
import { createHuman, createSloppy, HUMANS, SLOPPY, type HumanStyle, type SloppyStyle } from './human';

export { CLASS_TOP, createTrack, DIRECTOR, LUCK, EFFORTS, PACE, PAR, FEEL, STEP, FALLBACK_SPECS, ROSTER };
export { lintTrack } from './lint';
export { HUMANS, SLOPPY };
/** Everybody the lab can put behind the keyboard. */
export const PEOPLE: Record<string, HumanStyle | SloppyStyle> = { ...HUMANS, ...SLOPPY };

const cache = new Map<string, TrackRuntimeEx>();
export const getTrack = (def: TrackDef) => { let t = cache.get(def.id); if (!t) cache.set(def.id, (t = createTrack(def))); return t; };

export function entries(specs: CarSpec[], n: number, shift = 0): Entry[] {
  return Array.from({ length: n }, (_, i) => { const r = ROSTER[(i + shift) % ROSTER.length]; return { spec: specs[(i * 3 + shift) % specs.length], livery: FALLBACK_LIVERIES[i % FALLBACK_LIVERIES.length], racer: r, isPlayer: i === 0, name: r.name, code: r.code }; });
}

export function runRace(def: TrackDef, difficulty: Difficulty, seed: number, specs = FALLBACK_SPECS, o: { n?: number; laps?: number; player?: { drift: number; pace: number; wobble: number; mistakes: number; start: number } } = {}) {
  const track = getTrack(def), bus = createBus(), used: Record<string, number> = {}, hits: Record<string, number> = {};
  let bumps = 0, tricks = 0, jumps = 0, blocked = 0, near = 0;
  bus.on('itemUse', (e) => { used[e.item] = (used[e.item] ?? 0) + 1; }); bus.on('hit', (e) => { if (e.blocked) blocked++; else hits[e.item] = (hits[e.item] ?? 0) + 1; });
  bus.on('bump', () => { bumps++; }); bus.on('nearMiss', () => { near++; }); bus.on('trick', () => { tricks++; }); bus.on('jump', () => { jumps++; });
  const race = createRace({ track, bus, mode: 'single', difficulty, laps: o.laps ?? def.laps, entries: entries(specs, o.n ?? 8, seed), seed });
  race.cars.forEach((_, i) => race.setAuto(i, true));
  if (o.player) { const d = race.drivers[0], q = o.player; d.cfg.drift = q.drift; d.cfg.pace = q.pace; d.cfg.wobble = q.wobble; d.who = { ...d.who, side: 0, precision: 1 - q.wobble * 0.5, mistakes: q.mistakes, hoard: 0.3, aggression: 0.4 }; d.nextMistake = 15 / Math.max(0.01, q.mistakes); d.startHold = q.start; }
  const stuck = race.cars.map(() => 0), maxStuck = race.cars.map(() => 0); let nan = 0, leadChanges = 0, lead = race.order[0], spread = 0, spreadN = 0, maxV = 0;
  // the race as car 0 lives it
  const you = { lapRank: [] as number[], company: 0, aloneMax: 0, toLead: 0, margin: 0, lastLap: 0, hits: 0, winBy: 0 }; let near60 = 0, seen = 0, alone = 0, rank0 = 8;
  bus.on('hit', (e) => { if (e.car === 0 && !e.blocked) you.hits++; }); bus.on('lap', (e) => { if (e.car === 0) you.lapRank.push(race.cars[0].rank); });
  /** Where things happened: kind, place on the lap, race time, strength. */
  /** `why`: what the driver was busy with (m mistake, d drift, p passing or avoiding, l other side of an island, b boosting, a just landed, - nothing). */
  const spots: { k: string; s: number; x: number; t: number; f: number; why: string }[] = [], spot = (k: string, i: number, f = 1) => {
    const c = race.cars[i], d = race.drivers[i]; spots.push({ k, s: c.s, x: c.x, t: race.time, f, why: `${d.mistake > 0 ? 'm' : ''}${c.drift || d.drifting ? 'd' : ''}${Math.abs(d.dodge) > 1 ? 'p' : ''}${d.lane < 900 ? 'l' : ''}${c.boostTime > 0 ? 'b' : ''}` || '-' });
  };
  bus.on('wall', (e) => { if (e.force > 1.5) spot('wall', e.car, e.force); }); bus.on('respawn', (e) => spot('fall', e.car)); bus.on('bump', (e) => { const a = race.cars[e.a], b = race.cars[e.b]; spot(Math.abs(a.x - b.x) > 1.4 ? 'side' : 'tail', e.a, e.force); });
  bus.on('rank', (e) => { if (e.to < e.from) spot('pass', e.car); }); bus.on('hit', (e) => { if (!e.blocked) spot('hit', e.car); });
  const limit = 120 * 60 * 12; let k = 0;
  for (; k < limit && !race.allDone; k++) {
    race.step();
    if (race.time > 3) race.cars.forEach((c, i) => {
      if (!Number.isFinite(c.s + c.x + c.h + c.yaw + c.V)) nan++;
      if (Math.abs(c.V) < 4 && c.respawnTime === 0 && c.stunTime === 0 && !c.finished) stuck[i] += STEP; else stuck[i] = 0; maxStuck[i] = Math.max(maxStuck[i], stuck[i]); if (c.V > maxV) maxV = c.V;
    });
    if (nan) break;
    if (race.time > 8 && !race.cars[0].finished) {
      const p = race.cars[0]; let g = 1e9; for (const q of race.cars) if (q !== p) g = Math.min(g, Math.abs(q.progress - p.progress));
      seen++; if (g < 60) { near60++; alone = 0; } else { alone += STEP; you.aloneMax = Math.max(you.aloneMax, alone); }
      if (p.lap === race.laps && p.rank !== rank0) you.lastLap++; rank0 = p.rank;
    }
    if (race.order[0] !== lead) { lead = race.order[0]; if (race.time > 5) leadChanges++; }
    if (k % 120 === 0 && race.time > 10 && race.phase === 'racing') { spread += race.cars[race.order[0]].progress - race.cars[race.order[race.cars.length - 1]].progress; spreadN++; }
  }
  { const f = race.cars.map((c) => c.finishTime), t = f[0], s = [...f].sort((a, b) => a - b); you.company = near60 / Math.max(1, seen); you.toLead = t - s[0]; you.winBy = s[1] - s[0]; you.margin = Math.min(...f.slice(1).map((q) => Math.abs(q - t))); }
  const sum = (f: (c: Car) => number) => race.cars.reduce((a, c) => a + f(c), 0);
  return {
    seed, difficulty, you, spots, playerRank: race.cars[0].rank, finished: race.allDone, simTime: race.time, nan, maxStuck: Math.max(...maxStuck),
    times: race.order.map((i) => race.cars[i].finishTime), names: race.order.map((i) => race.cars[i].info.code), specs: race.order.map((i) => race.cars[i].spec.id),
    laps: race.cars.flatMap((c) => c.lapTimes), best: Math.min(...race.cars.flatMap((c) => c.lapTimes)),
    overtakes: sum((c) => c.stat.overtakes), leadChanges, walls: sum((c) => c.stat.wall), scrape: sum((c) => c.stat.scrape), falls: sum((c) => c.stat.fall), hits, blocked, used, bumps, tricks, jumps, near,
    drift: sum((c) => c.stat.drift), tiers: [0, 1, 2].map((t) => sum((c) => c.stat.tiers[t])), pads: sum((c) => c.stat.pads), spread: spread / Math.max(1, spreadN), maxV,
  };
}

/** One car alone, as in a time trial, driven by the AI with a chosen level of drift and care. */
export function runSolo(def: TrackDef, difficulty: Difficulty, cfg: { drift: number; pace: number; wobble: number; mistakes?: number; items?: boolean; start?: number }, seed = 1, spec = FALLBACK_SPECS[0], laps = def.laps) {
  const track = getTrack(def), bus = createBus();
  const rec = createRecorder(spec.id, 'x');
  const e = entries([spec], 1, 0); const race = createRace({ track, bus, mode: 'trial', difficulty, laps, entries: e, seed, recorder: rec });
  race.setAuto(0, true); const d = race.drivers[0], c = race.cars[0];
  d.cfg.drift = cfg.drift; d.cfg.pace = cfg.pace; d.cfg.wobble = cfg.wobble; d.cfg.items = cfg.items ?? true; d.who = { ...d.who, side: 0, precision: 1 - cfg.wobble * 0.5, mistakes: cfg.mistakes ?? 0.01 }; d.nextMistake = cfg.mistakes ? 15 / cfg.mistakes : 1e9; d.off = d.offT = 0;
  d.startHold = cfg.start ?? 0.6;
  for (let k = 0; k < 120 * 60 * 8 && !race.allDone; k++) race.step();
  const g = rec.finish(c.finishTime, c.lapTimes), gh = loadGhost(g);
  return { time: c.finishTime, laps: c.lapTimes, walls: c.stat.wall, falls: c.stat.fall, tiers: c.stat.tiers, drift: c.stat.drift, pads: c.stat.pads, ghostBytes: g.d.length, ghostEnd: gh?.progressAt(c.finishTime), length: track.length };
}

/** One flying lap without drifting, per 100 m: seconds, mean speed, share of time braking and lifting, mean place across the road, line speed. AI against person, to find corners one of them drives badly. */
export function profile(def: TrackDef, spec: CarSpec, who: 'ai' | 'human', drift = false, difficulty: Difficulty = 'pro') {
  const track = getTrack(def), race = createRace({ track, bus: createBus(), mode: 'trial', difficulty, laps: 3, entries: entries([spec], 1), seed: 1 }), c = race.cars[0], d = race.drivers[0], L = track.length;
  race.setAuto(0, who === 'ai'); d.cfg.drift = drift ? 1 : 0; d.cfg.pace = 1; d.cfg.wobble = 0; d.who = { ...d.who, side: 0, precision: 1, mistakes: 0.01 }; d.nextMistake = 1e9; d.off = d.offT = 0;
  const h = createHuman(race, 0, { ...HUMANS.expert, drift }, 1), bins = Array.from({ length: Math.ceil(L / 100) }, (_, i) => { const l = track.line(i * 100 + 50, 999); return { t: 0, v: 0, b: 0, l: 0, x: 0, n: 0, lv: l.speed, k: track.kappaAt(i * 100 + 50), wall: 0 }; }); let k = 0;
  for (; k < 120 * 400 && !race.allDone; k++) { if (who === 'human' && !(k & 1)) h.frame(); race.step(); if (c.progress > L && c.progress < 3 * L) { const b = bins[Math.min(bins.length - 1, Math.floor((((c.s % L) + L) % L) / 100))]; b.t += STEP / 2; b.v += c.V; b.b += c.input.brake; b.l += 1 - c.input.throttle; b.x += c.x; b.n++; if (c.wallT < 0.02) b.wall++; } }
  for (const b of bins) if (b.n) { b.v /= b.n; b.b /= b.n; b.l /= b.n; b.x /= b.n; }
  return bins;
}

/** The same for any of the PEOPLE. */
export function profileOf(def: TrackDef, spec: CarSpec, who: string, difficulty: Difficulty = 'pro') {
  const track = getTrack(def), race = createRace({ track, bus: createBus(), mode: 'trial', difficulty, laps: 3, entries: entries([spec], 1), seed: 1 }), c = race.cars[0], L = track.length, st = PEOPLE[who], h = 'sloppy' in st ? createSloppy(race, 0, st, 1) : createHuman(race, 0, st, 1);
  race.setAuto(0, false); const bins = Array.from({ length: Math.ceil(L / 100) }, () => ({ t: 0, v: 0, n: 0 }));
  for (let k = 0; k < 120 * 400 && !race.allDone; k++) { if (!(k & 1)) h.frame(); race.step(); if (c.progress > L && c.progress < 3 * L) { const b = bins[Math.min(bins.length - 1, Math.floor((((c.s % L) + L) % L) / 100))]; b.t += STEP / 2; b.v += c.V; b.n++; } }
  for (const b of bins) if (b.n) b.v /= b.n; return bins;
}

export interface Sample { t: number; s: number; x: number; h: number; V: number; yaw: number; beta: number; phi: number; omega: number; drift: number; charge: number; roll: number; pitch: number; boost: number; latG: number; grounded: boolean }
/** Scripted inputs on a given stretch of road: `f(t)` returns the controls. */
export function trace(track: TrackRuntimeEx, spec: CarSpec, difficulty: Difficulty, s0: number, v0: number, x0: number, T: number, f: (t: number, c: Car, r: Race) => { throttle?: number; brake?: number; steer?: number; drift?: boolean }): Sample[] {
  const bus = createBus(), race = createRace({ track, bus, mode: 'trial', difficulty, laps: 9, entries: entries([spec], 1), seed: 1 });
  race.setAuto(0, false); const c = race.cars[0];
  while (race.phase !== 'racing') race.step();
  race.place(0, s0, v0, x0); c.boostTime = 0; c.boostMul = 1; c.boostKind = null;
  const out: Sample[] = [], t0 = race.time;
  for (let k = 0; k < T / STEP; k++) {
    const t = race.time - t0, i = f(t, c, race);
    c.input.throttle = i.throttle ?? 1; c.input.brake = i.brake ?? 0; c.input.steer = i.steer ?? 0; c.input.drift = i.drift ?? false;
    race.step();
    out.push({ t, s: c.s, x: c.x, h: c.h, V: c.V, yaw: c.yaw, beta: c.beta, phi: c.yaw - c.beta, omega: c.omega, drift: c.drift, charge: c.driftCharge, roll: c.roll, pitch: c.pitch, boost: c.boostTime, latG: c.latG, grounded: c.grounded });
  }
  return out;
}

/** One race as a person at the keyboard lives it. All distances in metres, times in seconds. */
export function runHuman(def: TrackDef, difficulty: Difficulty, seed: number, specs: CarSpec[], style: HumanStyle | SloppyStyle, o: { solo?: boolean; laps?: number; car?: string; noSteer?: boolean } = {}) {
  const track = getTrack(def), bus = createBus(), e = entries(specs, o.solo ? 1 : 8, seed); e[0] = { ...e[0], spec: specs.find((s) => s.id === o.car) ?? specs[seed % specs.length] };
  const race = createRace({ track, bus, mode: o.solo ? 'trial' : 'single', difficulty, laps: o.laps ?? def.laps, entries: e, seed }), me = race.cars[0]; race.cars.forEach((_, i) => race.setAuto(i, i > 0));
  const h = 'sloppy' in style ? createSloppy(race, 0, style, seed) : createHuman(race, 0, style, seed), rivals = race.cars.slice(1); let n = 0, led = 0, chaseSum = 0, chased = 0, co2 = 0, lead150 = 0, lead150b = 0, nb = 0, sumLead = 0, lastLead = 0, lead = -1, leadChanges = 0, vMe = 0, vAi = 0, vAiFree = 0, alone = 0, hits = 0, dealt = 0, d4 = 0; const ranks: number[] = [], prog: number[] = [], hitLog: { t: number; item: string; by: number }[] = [];
  bus.on('hit', (q) => { if (!q.blocked) { if (q.car === 0) { hits++; hitLog.push({ t: race.time, item: q.item, by: q.by }); } else if (q.by === 0) dealt++; } }); bus.on('lap', (q) => { if (q.car === 0) ranks.push(me.rank); });
  /** Every touch of a wall: degrees, km/h lost, in a slide, how rough it was before. */ const wallLog: { a: number; dv: number; drift: boolean; g: number }[] = []; let v0 = 0, w0 = 0, dr0 = 0, g0 = 0, ph0 = 0;
  const leadLog: { from: number; to: number; p: number; why: string }[] = [], fallLog: { s: number; x: number; V: number; why: string }[] = []; let edge = { s: 0, x: 0, V: 0, why: '' }; bus.on('respawn', (q) => { if (q.car === 0) fallLog.push(edge); });
  for (let k = 0; k < 120 * 60 * 9 && !(me.finished && (o.solo || race.cars.every((c) => c.finished))); k++) {
    if (!(k & 1) && !me.finished) { h.frame(); if (o.noSteer) { me.input.steer = 0; me.input.drift = false; me.input.brake = 0; } }
    v0 = me.V; w0 = me.stat.wall; dr0 = me.drift; g0 = me.grind; ph0 = me.yaw - me.beta; race.step(); if (me.stat.wall > w0 && race.time > 0) wallLog.push({ a: Math.abs(ph0) * 57.3, dv: (v0 - me.V) * 3.6, drift: dr0 !== 0, g: g0 }); if (race.time < 0) continue; if (me.grounded) edge = { s: me.s, x: me.x, V: me.V, why: me.stunTime > 0 ? 'hit' : me.empTime > 0 ? 'emp' : me.drift ? 'drift' : me.boostTime > 0 ? 'boost' : '-' }; if (!d4 && race.time >= 4) d4 = me.progress;
    if (k % 120 === 0) prog.push(Math.round(me.progress));
    if (o.solo) continue;
    for (const c of rivals) { if (c.V > vAi) vAi = c.V; if (c.boostTime <= 0 && c.slipstream < 0.05 && c.grounded && c.topSpeed > vAiFree) vAiFree = c.topSpeed; } if (me.V > vMe) vMe = me.V;
    const L = race.cars[race.order[0]]; if (!L.finished) { if (race.order[0] !== lead) { if (lead >= 0 && race.time > 5) { leadChanges++; if (L.lap >= race.laps) { lastLead++; const o = race.cars[lead]; leadLog.push({ from: lead, to: race.order[0], p: L.progress / track.length - race.laps + 1, why: o.stunTime > 0 || o.empTime > 0 ? 'hit' : L.boostTime > 0 ? 'boost:' + L.boostKind : o.wallT < 1 ? 'wall' : '-' }); } } lead = race.order[0]; } }
    if (me.finished || race.time < 5) continue;
    n++; let near = 0; for (const c of rivals) if (Math.abs(c.progress - me.progress) < 40) near++; if (near >= 2) co2++; if (!near) alone++;
    // leading after the first third: seconds to the next car
    if (race.order[0] === 0 && me.progress > (race.laps * track.length) / 3) { let g = 1e9; for (const c of rivals) g = Math.min(g, me.progress - c.progress); led++; chaseSum += g / Math.max(40, me.V); if (g / Math.max(40, me.V) < 2) chased++; }
    const ahead = L.finished ? 1e9 : L.progress - me.progress; if (ahead < 150) lead150++; if (!L.finished) sumLead += ahead; if (race.time > 60) { nb++; if (ahead < 150) lead150b++; }
  }
  const f = race.cars.map((c) => c.finishTime), t = [...f].sort((a, b) => a - b);
  return { seed, rank: me.rank, time: me.finishTime, laps: me.lapTimes, win: t[0], margin: o.solo ? 0 : t[1] - t[0], toWin: me.finishTime - t[0], spread: t[t.length - 1] - t[0], near2: co2 / n, alone: alone / n, lead150: lead150 / n, lead150b: lead150b / Math.max(1, nb), meanLead: sumLead / n, lastLead, leadChanges, vMe, vAi, vAiFree, hits, dealt, d4,
    walls: me.stat.wall, scrape: me.stat.scrape, falls: me.stat.fall, tiers: me.stat.tiers, drifts: h.log, ranks, prog, led: led / n, chaseGap: led ? chaseSum / led : NaN, chased: led ? chased / led : NaN, fieldLaps: race.cars.slice(1).map((c) => c.lapTimes), car: me.spec.id, wallLog, hitLog, fallLog, leadLog, field: f };
}

/** Launch: metres covered 4 s after GO on an empty road, throttle down `hold` seconds before GO (negative: late). */
export function launch(def: TrackDef, difficulty: Difficulty, spec: CarSpec, hold: number) {
  const race = createRace({ track: getTrack(def), bus: createBus(), mode: 'trial', difficulty, laps: 3, entries: entries([spec], 1), seed: 1 }), c = race.cars[0]; race.setAuto(0, false); let over = 0;
  while (race.time < 4) { c.input.throttle = race.time >= -hold ? 1 : 0; if (race.time > 0) { const L = race.track.line(c.s + 40, 200); c.input.steer = Math.max(-1, Math.min(1, (L.x - c.x) * 0.1 - c.yaw * 5 + race.track.kappaAt(c.s + 10) * c.V)); } race.step(); over = Math.max(over, c.overheat); }
  return { dist: c.progress + 9, V: c.V * 3.6, overheat: over };
}
/** What one weapon hit costs: the same clean drive with and without it, seconds lost once both are back at speed. */
export function hitCost(def: TrackDef, difficulty: Difficulty, spec: CarSpec, item: 'missile' | 'mine' | 'emp' | 'comet', s0: number) {
  const run = (hit: boolean) => {
    const race = createRace({ track: getTrack(def), bus: createBus(), mode: 'trial', difficulty, laps: 9, entries: entries([spec], 1), seed: 1 }), c = race.cars[0]; race.setAuto(0, true); const d = race.drivers[0]; d.cfg.items = false; d.cfg.drift = 0; d.cfg.wobble = 0; d.nextMistake = 1e9; d.who = { ...d.who, side: 0, precision: 1 };
    while (race.phase !== 'racing') race.step(); race.place(0, s0, race.track.line(s0, c.p.top).speed); c.boostTime = 0; c.boostMul = 1; const p0 = c.progress; let low = 1e9, v0 = c.V; if (hit) race.strike(0, -1, item);
    let t = 0; const at: number[] = []; for (let k = 0; k < 120 * 14; k++) { race.step(); t += STEP; if (t < 6) low = Math.min(low, c.V); at.push(c.progress - p0); } return { at, low: low / v0 };
  };
  const a = run(false), b = run(true), k = 120 * 9, target = b.at[k]; let j = 0; while (j < a.at.length && a.at[j] < target) j++;
  return { lost: (k - j) * STEP, low: b.low };
}

/** What one touch of the wall costs, by angle in degrees: the same drive with and without it on a straight, seconds lost and share of the speed kept. */
export function wallCost(def: TrackDef, difficulty: Difficulty, spec: CarSpec, deg: number, boost = 0) {
  const T = getTrack(def), step = 10; let s0 = 0, best = 1e9; for (let s = 0; s < T.length; s += step) { let k = 0; for (let q = 0; q < 400; q += step) { const f = T.flagsAt(s + q); k += Math.abs(T.kappaAt(s + q)) * 1000 + (f ? 5 : 0); } if (k < best) { best = k; s0 = s; } }
  const run = (hit: boolean) => {
    const race = createRace({ track: T, bus: createBus(), mode: 'trial', difficulty, laps: 9, entries: entries([spec], 1), seed: 1 }), c = race.cars[0]; race.setAuto(0, true); const d = race.drivers[0]; d.cfg.items = false; d.cfg.drift = 0; d.cfg.wobble = 0; d.nextMistake = 1e9; d.who = { ...d.who, side: 0, precision: 1 };
    while (race.phase !== 'racing') race.step(); race.place(0, s0, c.p.top, T.widthAt(s0) / 2 - 2.2); c.boostTime = boost; c.boostMul = boost ? 1.2 : 1; const p0 = c.progress, v0 = c.V, w0 = c.stat.wall; if (hit) { c.yaw = (deg / 180) * Math.PI; c.beta = 0; }
    let low = 1e9; const at: number[] = []; for (let k = 0; k < 120 * 12; k++) { if (hit && !k) { race.setAuto(0, false); c.input.throttle = 1; c.input.steer = 0; } if (hit && c.stat.wall > w0 && !race.cars[0].autopilot) race.setAuto(0, true); if (hit && c.stat.wall === w0 && k < 60) { c.yaw = (deg / 180) * Math.PI; c.beta = 0; } race.step(); if (k < 120) low = Math.min(low, c.V); at.push(c.progress - p0); } return { at, low: low / v0 };
  };
  const a = run(false), b = run(true), k = 120 * 7, target = b.at[k]; let j = 0; while (j < a.at.length && a.at[j] < target) j++;
  return { lost: (k - j) * STEP, low: b.low };
}

/** Race times of rivals held at one effort (-1..1) from start to finish while the others drive an ordinary race: what the director has to work with. Two of the eight at a time. */
export function paceAt(def: TrackDef, difficulty: Difficulty, specs: CarSpec[], effort: number, seed: number) {
  const race = createRace({ track: getTrack(def), bus: createBus(), mode: 'attract', difficulty, laps: def.laps, entries: entries(specs, 8, seed), seed }), q = DIRECTOR[difficulty], base = SKILL[difficulty].top, goal = def.laps * race.track.length, at = [0, 0], who = [1, 4]; race.cars.forEach((_, i) => race.setAuto(i, true));
  while (at.some((v) => !v) && race.time < 600) { race.cars.forEach((c, i) => { const e = who.includes(i) ? effort : 0.2; race.drivers[i].effort = e; race.drivers[i].ease = q.ease; c.band = base + (e > 0 ? e * (1 - base) : e * q.motor); }); race.step(); who.forEach((i, k) => { if (!at[k] && race.cars[i].progress >= goal) at[k] = race.time; }); }
  return at;
}

/** The two hunters of a race, every 15 seconds: seconds behind the person, effort, hits taken so far. */
export function watch(def: TrackDef, difficulty: Difficulty, seed: number, specs: CarSpec[], style: HumanStyle | SloppyStyle) {
  const track = getTrack(def), e = entries(specs, 8, seed); e[0] = { ...e[0], spec: specs[seed % specs.length] }; const race = createRace({ track, bus: createBus(), mode: 'single', difficulty, laps: def.laps, entries: e, seed }), me = race.cars[0]; race.cars.forEach((_, i) => race.setAuto(i, i > 0));
  const blows: Record<string, number>[] = [{}, {}]; race.opts.bus.on('hit', (q) => { const j = two.indexOf(q.car); if (j >= 0 && !q.blocked && !me.finished) { const k = `${q.item}${q.by === 0 ? ' by the person' : q.by === q.car ? ' own' : ''}`; blows[j][k] = (blows[j][k] ?? 0) + 1; } });
  const h = 'sloppy' in style ? createSloppy(race, 0, style, seed) : createHuman(race, 0, style, seed), two = [...race.talent].map((v, i) => ({ v, i })).filter((q) => q.i > 0).sort((a, b) => a.v - b.v).slice(0, 2).map((q) => q.i), log: { g: number; e: number; h: number }[][] = [[], []];
  for (let k = 0; k < 120 * 60 * 9 && !race.cars.every((c) => c.finished); k++) { if (!(k & 1) && !me.finished) h.frame(); race.step(); if (!me.finished && race.time > 1 && k % 1800 === 0) two.forEach((i, j) => log[j].push({ g: (me.progress - race.cars[i].progress) / Math.max(40, me.V), e: race.drivers[i].effort, h: race.cars[i].stat.hits })); }
  return { time: me.finishTime, best: Math.min(...race.cars.slice(1).map((c) => c.finishTime)), end: two.map((i) => race.cars[i].finishTime - me.finishTime), log, blows };
}

/** One car alone on autopilot, flawless: for looking at how the AI takes a corner. */
export function raceFor(def: TrackDef, spec: CarSpec, difficulty: Difficulty = 'pro') {
  const race = createRace({ track: getTrack(def), bus: createBus(), mode: 'trial', difficulty, laps: 3, entries: entries([spec], 1), seed: 1 }), d = race.drivers[0]; race.setAuto(0, true);
  d.cfg.drift = 0; d.cfg.pace = 1; d.cfg.wobble = 0; d.who = { ...d.who, side: 0, precision: 1, mistakes: 0.01 }; d.nextMistake = 1e9; d.off = d.offT = 0; return race;
}
