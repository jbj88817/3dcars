/** Headless experiments, bundled by tools/sim.mjs. Not part of the game. */
import { createBus } from '../core/bus';
import type { CarSpec, Difficulty, TrackDef } from '../core/types';
import { FALLBACK_LIVERIES, FALLBACK_SPECS } from './fallbackSpecs';
import { createRace, type Entry, type Race } from './race';
import { ROSTER } from './roster';
import { createTrack, type TrackRuntimeEx } from './track';
import { STEP } from './tuning';
import type { Car } from './vehicle';
import { createRecorder, loadGhost } from './ghost';

export { createTrack, STEP, FALLBACK_SPECS, ROSTER };
export { lintTrack } from './lint';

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
