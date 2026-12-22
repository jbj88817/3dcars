/** The race: grid, countdown, laps, ranking, contacts, slipstream, items. Fixed step, seeded, no DOM. */
import * as THREE from 'three';
import {
  TrackFlag, type CarSpec, type Difficulty, type EmpState, type EventBus, type GameMode, type ItemBoxState, type ItemId, type Livery,
  type MineState, type MissileState, type PhotonState, type RaceState,
} from '../core/types';
import { clamp, clamp01, createRng, damp, lerp, primeNumbers, smoothstep, type Rng } from '../core/math';
import { autopilot, createDriver, drive, SKILL, type Driver } from './ai';
import type { Ghost, GhostRecorder } from './ghost';
import { EFFORTS, PACE, PAR } from './pace';
import { ROSTER, type Racer } from './roster';
import type { TrackRuntimeEx } from './track';
import { CLASS_TOP, FEEL, GRAVITY, STEP } from './tuning';
import { createCar, giveBoost, interpolateCar, poseAt, record, snap, spinOut, startRespawn, stepCar, type Car, type World } from './vehicle';

export interface Entry { spec: CarSpec; livery: Livery; racer: Racer | null; isPlayer: boolean; name: string; code: string }
export interface RaceOptions {
  track: TrackRuntimeEx; mode: GameMode; difficulty: Difficulty; laps: number; entries: Entry[]; seed: number; bus: EventBus;
  /** AI drives the player's car too. */
  demo?: boolean; introTime?: number; playerIndex?: number; recorder?: GhostRecorder | null; steerAssist?: boolean;
  /** Grid slot per car index; default puts car 0 (the player) last. */
  grid?: number[];
}

interface Mine extends MineState { s: number; x: number }
interface Missile extends MissileState { life: number; back: boolean; V: number }
export interface Race extends RaceState {
  readonly track: TrackRuntimeEx; cars: Car[]; readonly drivers: Driver[]; readonly opts: RaceOptions; readonly rng: Rng;
  /** Advance one fixed step. */
  step(): void;
  /** Write render poses `t` (0..1) between the last two steps. */
  interpolate(t: number): void;
  /** Hand a car over to the autopilot or take it back. */
  setAuto(i: number, on: boolean): void;
  /** Place of each rival in the order of talent, 0 = best: the first two hunt a leader. */
  talent: Int32Array;
  /** Hit a car with a weapon, whatever the odds (tests). `by` -1: nobody. */
  strike(i: number, by: number, item: ItemId): boolean;
  /** Put a car somewhere on the road at a speed. */
  place(i: number, s: number, speed: number, x?: number): void;
  /** Show a recorded run beside the race. */
  attachGhost(g: Ghost): void;
  readonly allDone: boolean;
  /** Finish time, or a fair estimate for cars still running. */
  timeOf(i: number): number;
  steps: number;
}

/** Item odds by race position (first .. last), columns: surge surge3 missile mine aegis emp comet */
const ITEMS: ItemId[] = ['surge', 'surge3', 'missile', 'mine', 'aegis', 'emp', 'comet'];
const ODDS: number[][] = [
  [10, 0, 8, 45, 37, 0, 0],
  [25, 2, 28, 22, 22, 1, 0],
  [33, 7, 32, 12, 13, 3, 0],
  [33, 16, 30, 6, 9, 6, 0],
  [30, 26, 26, 3, 6, 8, 1],
  [22, 39, 19, 0, 3, 11, 6],
  [14, 45, 10, 0, 1, 12, 18],
  [8, 42, 4, 0, 0, 10, 36],
];
const LEN = 4.3;
/**
 * How the rivals pace themselves, see `direct`. Rivals are sorted by talent before the start: the first three are the front group.
 * `late`: seconds each of them aims to finish after the par time of the circuit (`PAR`), at three laps.
 * `wait`: a rival ahead of the person eases off in the first part of the race: from how many metres on, over how many more, how much at most. `chase`: the same for one behind who tries harder.
 * Both fade out between the two shares of the race distance in `fade`. From then on the front group drives for its finishing time, whatever the person does.
 * Somebody more than 2 s faster or 3.5 s slower than the par time moves everybody's plan by the share `answer` (faster, slower) of the rest: a better drive always pays, but wins by three seconds and not by six. Cadet waits longer for beginners.
 * The other four rivals follow their plan too, unless the person is slower than that: then they finish `company` seconds after the time the person is heading for, so nobody is left alone.
 * `hunt`: the two best rivals go after a person who is faster than their plan and mean to finish this many seconds behind, so a leader has company; a mistake lets them through, a clean end does not.
 * `bank`: seconds a rival may fall behind the own plan by waiting (free, then fading). `surge`: nobody drives the rest of the race more than this share quicker than the own average, so no field suddenly finds seconds on the last lap.
 * `ease`: cornering speed given away at effort -1, `motor`: engine.
 */
export interface Direction { late: number[]; hunt: [number, number]; bank: [number, number]; surge: number; wait: [number, number, number]; chase: [number, number, number]; fade: [number, number]; answer: [number, number]; company: [number, number, number, number]; ease: number; motor: number }
export const DIRECTOR: Record<Difficulty, Direction> = {
  cadet: { late: [0, 1.8, 2.4, 3, 4.6, 6, 7.7], hunt: [1.1, 2.1], bank: [0.3, 1.2], surge: 0.014, wait: [0, 40, 0.9], chase: [5, 30, 0.9], fade: [0.4, 0.55], answer: [0.45, 1], company: [-1.4, -0.5, 1, 3], ease: 0.16, motor: 0.05 },
  pro: { late: [0, 1.4, 1.9, 2.3, 3.4, 4.6, 6.1], hunt: [0.35, 1.2], bank: [0, 0.5], surge: 0.014, wait: [5, 45, 0.6], chase: [5, 30, 0.9], fade: [0.4, 0.55], answer: [0.45, 0.45], company: [-1.4, -0.8, 0, 2], ease: 0.17, motor: 0.055 },
  apex: { late: [0, 1.3, 1.7, 2.1, 3.2, 4.3, 5.5], hunt: [0.3, 1.2], bank: [0, 0.4], surge: 0.014, wait: [15, 60, 0.4], chase: [5, 30, 0.9], fade: [0.4, 0.55], answer: [0.45, 0.45], company: [-1, -0.6, -0.3, 0.7], ease: 0.18, motor: 0.06 },
};
/** Seconds the rivals give back for every hit a person takes: luck should not decide what driving has earned. */
export const LUCK = { value: 0.6 };

export function createRace(o: RaceOptions): Race {
  const { track, bus } = o, rng = createRng(o.seed), L = track.length, laps = o.laps;
  const playerIndex = o.playerIndex ?? 0, solo = o.mode === 'trial';
  const cars = o.entries.map((e, i) => createCar({ id: i, name: e.name, code: e.code, isPlayer: e.isPlayer, carId: e.spec.id, livery: e.livery }, e.spec, o.difficulty));
  const drivers = o.entries.map((e, i) => createDriver((o.seed * 7919 + i * 104729) >>> 0, (e.racer ?? ROSTER[(i * 5) % ROSTER.length]).ai, o.difficulty));
  const F = track.features, world: World = { track, bus, time: 0, live: false };
  const V = () => new THREE.Vector3();

  const boxes: ItemBoxState[] = solo ? [] : F.items.flatMap((r) => r.xs.map((x) => { const pos = V(), up = V(); track.toWorld(r.s, x, 1.15, pos, up); return { pos, up, s: r.s, x, cooldown: 0 }; }));
  const photons: PhotonState[] = F.photons.map((p) => { const pos = V(), up = V(); track.toWorld(p.s, p.x, 0.85 + track.rampHeight(p.s, p.x), pos, up); return { pos, up, s: p.s, x: p.x, cooldown: 0 }; });
  const missiles: Missile[] = Array.from({ length: 12 }, (_, i) => ({ id: i, alive: false, owner: 0, target: -1, pos: V(), quat: new THREE.Quaternion(), s: 0, x: 0, h: 0, life: 0, back: false, V: 0 })); missiles.forEach((m) => primeNumbers(m, ['id', 'owner', 'target']));
  const mines: Mine[] = Array.from({ length: 16 }, (_, i) => ({ id: i, alive: false, owner: 0, pos: V(), up: V(), armed: false, age: 0, s: 0, x: 0 })); mines.forEach((m) => primeNumbers(m, ['id', 'owner']));
  const emps: EmpState[] = Array.from({ length: 4 }, (_, i) => ({ id: i, alive: false, owner: 0, s: 0, age: 0 })); emps.forEach((m) => primeNumbers(m, ['id', 'owner']));
  let empOk = 0; // no new EMP is dealt before this time
  const empHit = emps.map(() => new Uint8Array(cars.length));
  const mPrev = missiles.map(() => new Float64Array(3));
  const pads = F.boosts.map(() => new Float32Array(cars.length));
  const order = cars.map((_, i) => i);
  const intro = o.introTime ?? 0;

  // ── grid ──
  const n = cars.length, slots = o.grid ?? cars.map((_, i) => (i === playerIndex ? n - 1 : i < playerIndex ? i : i - 1));
  cars.forEach((c, i) => {
    const slot = solo ? 0 : slots[i], d = 9 + slot * 7.5, side = slot % 2 ? 1 : -1;
    c.s = track.wrap(track.startS - d); c.x = solo ? 0 : side * Math.min(3.4, track.widthAt(c.s) * 0.18); c.progress = -d; c.safeS = c.s; c.safeX = c.x; c.rank = slot + 1;
    snap(c); interpolateCar(track, c, 1);
    if (!solo && o.mode !== 'attract' && !c.info.isPlayer) c.band = SKILL[o.difficulty].top;
    if (solo && c.info.isPlayer) { c.item = 'surge3'; c.itemCount = 3; }
  });
  order.sort((a, b) => cars[b].progress - cars[a].progress);

  const co: [number, number] = [0, 0], tmpV = V();
  let lastCount = 4, bestLap = Infinity, ghost: Ghost | null = null;

  const race: Race = {
    track, mode: o.mode, difficulty: o.difficulty, laps, phase: intro > 0 ? 'intro' : 'countdown', time: -(intro + 3.2), cars, playerIndex, order, missiles, mines, emps, boxes, photons,
    ghost: null,
    drivers, opts: o, rng, steps: 0, talent: new Int32Array(n),
    get allDone() { return cars.every((c) => c.finished); },
    step, interpolate, setAuto(i, on) { cars[i].autopilot = on; }, place, timeOf, strike: (i, by, item) => strike(cars[i], by, item),
    attachGhost(g) { ghost = g; race.ghost = { pos: V(), quat: new THREE.Quaternion(), carId: g.carId, visible: false }; },
  };

  function place(i: number, s: number, speed: number, x?: number) {
    const c = cars[i], d = track.delta(c.s, s);
    c.s = track.wrap(s); c.progress += d; c.x = x ?? track.line(s, c.p.top).x; c.h = track.rampHeight(c.s, c.x); c.V = speed; c.yaw = 0; c.beta = 0; c.omega = 0; c.vh = 0;
    c.grounded = true; c.drift = 0; c.respawnTime = 0; c.airTime = 0; c.roll = c.pitch = c.heave = c.rollV = c.pitchV = c.heaveV = 0;
    c.gravLock = track.flagsAt(s) & TrackFlag.Grav ? 1 : 0; c.safeS = c.s; c.safeX = c.x;
    if (c.lap === 0 && c.progress >= 0) { c.lap = 1; c.maxLap = 1; }
    snap(c); interpolateCar(track, c, 1);
  }

  function step() {
    const dt = STEP, before = race.time;
    race.time += dt; race.steps++;
    // phases
    if (race.phase === 'intro' && race.time >= -3.2) race.phase = 'countdown';
    if (race.phase === 'countdown') {
      for (let q = 3; q > 0; q--) { const k = q as 1 | 2 | 3; if (before < -k && race.time >= -k && lastCount > k) { lastCount = k; bus.emit('countdown', { n: k }); } }
      if (race.time >= 0) { race.phase = 'racing'; world.live = true; cars.forEach(rocketStart); bus.emit('go', {}); }
    }
    world.time = race.time;
    const live = world.live;

    for (let i = 0; i < n; i++) {
      const c = cars[i];
      if (c.cometTime > 0) autopilot(track, c, 1.12);
      else if (c.finished) autopilot(track, c, 0.8);
      else if (c.autopilot) { if ((race.steps + i) & 1) drive(drivers[i], race, track, c, cars, dt * 2, live); }
      else if (o.steerAssist && live) assist(c);
      if (!live && race.phase === 'countdown') rev(c, dt);
    }
    if (live) direct();
    for (let i = 0; i < n; i++) { const c = cars[i]; stepCar(world, c, dt); afterMove(c, dt); }
    if (live) { contacts(); if (race.steps & 1) nearMisses(); slipstream(dt); }
    itemsStep(dt); if (live) dangers();
    ranking();
    for (let i = 0; i < n; i++) record(cars[i]);
    o.recorder?.sample(cars[playerIndex], race.time);
  }

  // ── start ──
  function rev(c: Car, dt: number) {
    if (c.input.throttle > 0.5) c.startRev += dt; else c.startRev = Math.max(0, c.startRev - dt * 1.6);
    c.overheat = clamp01((c.startRev - 1.5) / 1);
    c.boostVis = clamp01(c.startRev * 0.6) * (0.6 + 0.2 * Math.sin(race.time * 40)) * (c.overheat > 0 && Math.sin(race.time * 23) * Math.sin(race.time * 37) > 0.2 ? 0.15 : 1); // hot: the flame stutters
  }
  /** Throttle down 0.4-0.9 s before GO: perfect. 0.15-1.4 s: good. Held longer: a normal start, a touch slower if the motor got hot. */
  function rocketStart(c: Car) {
    const h = c.startRev; c.topSpeed = c.p.top;
    if (h >= 0.4 && h <= 0.9) { giveBoost(world, c, 'start'); c.V = 14; }
    else if (h >= 0.15 && h <= 1.4) { giveBoost(world, c, 'start', 0.5); c.V = 9; }
    else if (h > 0) { c.V = 6; c.stall = 0.3 * c.overheat; }
    c.overheat = 0;
  }

  function assist(c: Car) {
    const inp = c.input, v = Math.max(15, c.V), s = c.s + v * 0.45, k = track.kappaAt(c.s + v * 0.15);
    track.corridor(s, c.x, co);
    const phi = c.yaw - c.beta, x1 = c.x + v * 0.45 * Math.sin(phi), edge = x1 > co[1] - 3 ? co[1] - 3 - x1 : x1 < co[0] + 3 ? co[0] + 3 - x1 : 0;
    const add = clamp((k * v * v) / c.p.lat, -1, 1) * 0.35 + clamp(edge * 0.16, -0.6, 0.6);
    inp.steer = clamp(inp.steer + (track.isTube(c.s) ? 0 : add), -1, 1);
  }

  /** Where the people are: one car, or the middle between two. */
  function people() { let a = 0, m = 0; for (let i = 0; i < n; i++) if (cars[i].info.isPlayer) { a += cars[i].progress; m++; } return m ? a / m : cars[playerIndex].progress; }
  /** Place in the talent order, 0 = best. Mostly the driver's own pace, a little the day. */
  const talent = race.talent;
  { const day = createRng((o.seed ?? 1) ^ 0x51ed270b), v = cars.map((c, i) => ({ i, p: drivers[i].who.pace + day.range(-0.025, 0.025), me: c.info.isPlayer })); let k = 0; for (const q of v.filter((q) => !q.me).sort((x, y) => y.p - x.p)) talent[q.i] = Math.min(6, k++); }
  // share of a lap's time spent up to each 1/`PARTS` of its length, for somebody driving the line in this class
  const PARTS = 200, clock = new Float64Array(PARTS + 1);
  for (let k = 0; k < PARTS; k++) clock[k + 1] = clock[k] + 1 / Math.min(track.line(track.startS + ((k + 0.5) / PARTS) * L, 200).speed, CLASS_TOP[o.difficulty] * 1.12);
  /** Laps of driving time done at this progress. */
  const done = (p: number) => { const l = Math.floor(p / L), u = (p / L - l) * PARTS, k = Math.min(PARTS - 1, Math.floor(u)); return l + (clock[k] + (clock[k + 1] - clock[k]) * (u - k)) / clock[PARTS]; };
  const goal = (PAR[track.def.id]?.[o.difficulty] ?? track.def.medals[2] * { cadet: 1.26, pro: 1, apex: 0.857 }[o.difficulty]) * (laps / track.def.laps); let luck = 0;
  /** Race time at each effort of `EFFORTS`, for this number of laps. */
  const pace = (PACE[track.def.id]?.[o.difficulty] ?? [1.13, 1.06, 1.015, 0.99, 0.98, 0.97].map((v) => (v * goal * track.def.laps) / laps)).map((v) => (v * laps) / track.def.laps);
  const timeAt = (e: number) => { for (let k = 1; k < EFFORTS.length; k++) if (e <= EFFORTS[k] || k === EFFORTS.length - 1) return lerp(pace[k - 1], pace[k], clamp01((e - EFFORTS[k - 1]) / (EFFORTS[k] - EFFORTS[k - 1]))); return pace[0]; };
  const effortFor = (t: number) => { if (t >= pace[0]) return -1; for (let k = 1; k < pace.length; k++) if (t >= pace[k]) return lerp(EFFORTS[k - 1], EFFORTS[k], (pace[k - 1] - t) / Math.max(0.01, pace[k - 1] - pace[k])); return 1; };
  /** How each rival really does against the table: shares of the race covered and expected so far, with a little weight on "as expected". Car, driver, traffic and hits are all in it. */
  const did = new Float64Array(n), hoped = new Float64Array(n), was = new Float64Array(n);
  /**
   * Race director. Every rival has a finishing time in mind, fixed at the start: somebody who drives better than that wins, somebody who drives worse is dropped.
   * In the first part of the race those near the person wait a little when ahead and try harder when behind, so there is a pack to race in; what they gained or lost by it they
   * have to make up afterwards. It all goes through `effort`: how hard a driver tries in corners, how often they drift for a boost, how soon they fire a surge. `PACE` says which effort
   * gives which pace, so everybody drives an even race instead of sprinting at the end. Nobody gets more engine than the person's car has.
   */
  function direct() {
    if (o.mode === 'attract' || solo || race.time < 4) return;
    const q = DIRECTOR[o.difficulty], base = SKILL[o.difficulty].top, at = people(), own = smoothstep(q.fade[0], q.fade[1], at / (laps * L));
    const mine = done(at), sure = mine > 0.4 * (laps / 3) ? race.time + (race.time / mine) * (laps - mine) : 0, off = sure ? sure - goal - luck : 0; // when the person will finish at this rate
    const plan0 = goal + luck + q.answer[off < 0 ? 0 : 1] * (off - clamp(off, -2, 3.5));
    for (let i = 0; i < n; i++) {
      const c = cars[i], j = talent[i]; if (c.info.isPlayer || c.finished) continue;
      const g = c.progress - at, plan = plan0 + (q.late[j] * laps) / 3, d = drivers[i], left = laps - done(c.progress);
      let T = j < 2 && sure ? Math.min(plan, sure + q.hunt[j]) : j < 3 ? plan : Math.max(plan, sure + q.company[j - 3]); T = Math.max(T, c.maxLap === laps ? c.lapStart / (1 - (1 - q.surge) / laps) : race.time / (1 - ((1 - q.surge) * left) / laps)); // on the last lap the limit stands from its first metre
      const now = 1 - left / laps; did[i] += was[i] ? now - was[i] : 0; was[i] = now; hoped[i] += STEP / timeAt(d.effort); const form = (did[i] + 0.12) / (hoped[i] + 0.12);
      const need = effortFor(((T - race.time) / Math.max(0.05, left)) * laps * form);
      const near = g > 0 ? -clamp01((g - q.wait[0]) / q.wait[1]) * q.wait[2] * (1 - clamp01((race.time + (left * goal) / laps - plan - q.bank[0]) / q.bank[1])) : clamp01((-g - q.chase[0]) / q.chase[1]) * q.chase[2];
      const want = clamp(need + near * (1 - own), -1, 1); d.effort += (want - d.effort) * 0.012; const e = d.effort;
      c.band += (base + (e > 0 ? e * (1 - base) : e * q.motor) - c.band) * 0.008; d.ease = q.ease;
    }
  }

  // ── laps, pads, pickups ──
  /** Over the line. Its own function: the closures in here would cost every car a heap context in every step. */
  function newLap(c: Car, lapNow: number) {
    const i = c.info.id;
    const over = c.progress - (lapNow - 1) * L, tCross = race.time - (c.V > 1 ? over / c.V : 0);
    if (c.maxLap > 0) {
      const lt = tCross - c.lapStart, best = c.lapTimes.every((q) => lt < q);
      c.lapTimes.push(lt);
      if (c.info.isPlayer) bestLap = Math.min(bestLap, lt);
      bus.emit('lap', { car: i, lap: c.maxLap, time: lt, best });
      c.lapStart = tCross;
    } else c.lapStart = 0;                       // the clock starts at GO
    c.maxLap = lapNow; c.lap = Math.min(laps, lapNow);
    if (lapNow === laps && laps > 1) bus.emit('finalLap', { car: i });
    if (lapNow > laps && o.mode !== 'attract') {
      c.finished = true; c.finishTime = tCross; c.lap = laps;
      c.rank = 1 + cars.filter((q) => q !== c && q.finished && q.finishTime < tCross).length;
      bus.emit('finish', { car: i, rank: c.rank, time: tCross });
      if (i === playerIndex) race.phase = 'finished';
    }
  }
  function afterMove(c: Car, dt: number) {
    const i = c.info.id;
    if (!world.live) return;
    // laps
    const lapNow = Math.floor(c.progress / L) + 1;
    if (lapNow > c.maxLap && !c.finished) newLap(c, lapNow);
    // boost pads
    if (c.grounded || c.h < 0.8) for (let b = 0; b < F.boosts.length; b++) {
      const pd = F.boosts[b]; if (pads[b][i] > 0) { pads[b][i] -= dt; continue; }
      let d = c.s - pd.s; if (d > L / 2) d -= L; else if (d < -L / 2) d += L;
      if (Math.abs(d) < pd.len / 2 + 1 && Math.abs(c.x - pd.x) < pd.w / 2 + 0.7 && c.respawnTime === 0) { pads[b][i] = 1; c.stat.pads++; giveBoost(world, c, 'pad'); }
    }
    if (c.respawnTime > 0) return;
    // photons
    if (c.photons < 10) for (let p = 0; p < photons.length; p++) {
      const ph = photons[p]; if (ph.cooldown > 0) continue;
      let d = c.s - ph.s; if (d > L / 2) d -= L; else if (d < -L / 2) d += L; if (d < -2.5 || d > 2.5) continue;
      if (Math.abs(ph.x - c.x) < 1.7 && c.h < 3) { ph.cooldown = 7; c.photons++; bus.emit('photon', { car: i, index: p, total: c.photons }); if (c.photons >= 10) break; }
    }
    // item gates
    for (let b = 0; b < boxes.length; b++) {
      // a box somebody took a moment ago still gives a person theirs: in a tight pack one gate in five came up empty
      const bx = boxes[b]; if (bx.cooldown > 0 && !(c.info.isPlayer && !c.item && c.itemRoll <= 0)) continue;
      let d = c.s - bx.s; if (d > L / 2) d -= L; else if (d < -L / 2) d += L; if (d < -2.8 || d > 2.8 || Math.abs(bx.x - c.x) > 1.75 || c.h > 3.2) continue;
      bx.cooldown = 0.55; bus.emit('itemBox', { car: i, index: b });
      if (!c.item && c.itemRoll <= 0 && c.cometTime <= 0 && !c.finished) c.itemRoll = 1.35;
      break;
    }
    if (c.itemRoll > 0) {
      c.itemRoll -= dt;
      if (c.itemRoll <= 0) { c.itemRoll = 0; c.item = rollItem(c); c.itemCount = c.item === 'surge3' ? 3 : 1; bus.emit('itemReady', { car: i, item: c.item }); }
    }
    // use
    if (c.input.item && c.item && c.itemRoll <= 0 && c.stunTime <= 0 && c.cometTime <= 0 && !c.finished) useItem(c);
    c.input.item = false;
    if (c.cometTime > 0) {
      c.cometTime = Math.max(0, c.cometTime - dt); c.invuln = Math.max(c.invuln, 0.3); c.boostTime = 0.3; c.boostMul = FEEL.boost.comet[1]; c.boostKind = 'comet';
      if (c.cometTime === 0) { c.boostTime = 0.8; c.boostMul = 1.18; }
    }
  }

  function rollItem(c: Car): ItemId {
    const pos = n <= 1 ? 0 : ((c.rank - 1) / (n - 1)) * 7, lead = cars[order[0]].progress - c.progress;
    // far behind counts as a worse place, close behind as a better one
    const eff = clamp(pos + clamp((lead - 260 - pos * 30) / 300, -1.2, 1.5) * (c.rank > 1 ? 1 : 0), c.rank > 1 ? 1 : 0, 7), a = Math.floor(eff), f = eff - a, r0 = ODDS[a], r1 = ODDS[Math.min(7, a + 1)];
    const early = race.time < 14, comet = cars.some((q) => q.cometTime > 0 || q.item === 'comet');
    let sum = 0; const w = ITEMS.map((id, k) => { let v = r0[k] * (1 - f) + r1[k] * f; if (id === 'comet' && (early || comet)) v = 0; if (id === 'emp' && (early || race.time < empOk || cars.some((q) => q.item === 'emp'))) v = 0; sum += v; return v; });
    let r = rng() * sum; for (let k = 0; k < w.length; k++) { r -= w[k]; if (r <= 0) return ITEMS[k]; }
    return 'surge';
  }

  function useItem(c: Car) {
    const item = c.item!, i = c.info.id; c.stat.items++;
    c.itemCount--; if (c.itemCount <= 0) { c.item = null; c.itemCount = 0; }
    bus.emit('itemUse', { car: i, item });
    switch (item) {
      case 'surge': case 'surge3': giveBoost(world, c, 'surge'); break;
      case 'aegis': c.shieldTime = 8; break;
      case 'comet': c.cometTime = 5.6; c.stunTime = 0; c.shieldTime = 0; if (c.drift) c.drift = 0; giveBoost(world, c, 'comet'); break;
      case 'mine': {
        const m = mines.find((q) => !q.alive) ?? mines.reduce((a, b) => (a.age > b.age ? a : b));
        m.alive = true; m.owner = i; m.armed = false; m.age = 0; m.s = track.wrap(c.s - 4.2); m.x = c.x; track.toWorld(m.s, m.x, track.rampHeight(m.s, m.x), m.pos, m.up); break;
      }
      case 'missile': {
        const m = missiles.find((q) => !q.alive); if (!m) break;
        const back = c.input.lookBack; m.alive = true; m.owner = i; m.back = back; m.life = back ? 3 : 7; m.s = track.wrap(c.s + (back ? -4 : 4)); m.x = c.x; m.h = c.h + 0.8; m.V = Math.max(c.V, c.p.top) * 1.3; m.target = -1;
        if (!back && c.rank > 1) m.target = quarry(i);
        mPrev[m.id].set([m.s, m.x, m.h]); poseMissile(m); break;
      }
      case 'emp': { const k = emps.findIndex((q) => !q.alive); if (k < 0) break; const e = emps[k]; e.alive = true; e.owner = i; e.s = c.s; e.age = 0; empOk = race.time + 24; empHit[k].fill(0); empHit[k][i] = 1; break; }
    }
  }

  function poseMissile(m: Missile) { poseAt(track, m.s, m.x, m.h, m.back ? Math.PI : 0, 0, m.pos, m.quat); }
  function boom(m: { pos: THREE.Vector3; up?: THREE.Vector3 }, s: number, x: number, h: number, item: ItemId) { const up = V(), pos = V(); track.toWorld(s, x, h, pos, up); bus.emit('explode', { pos, up, item }); void m; }

  /** The blast sits at the nose: the car comes out of the fire, and the camera behind it does not have to drive through the brightest part. */
  function blast(c: Car, item: ItemId) { const s = track.wrap(c.s + 3 + c.V * 0.06); boom(c, s, c.x, item === 'mine' ? c.h + 0.3 : c.h + 0.8, item); }

  /** A weapon reached a car: shield, invulnerability or spin-out. Returns true if it was consumed. */
  function strike(c: Car, by: number, item: ItemId): boolean {
    if (c.respawnTime > 0) return false;
    const pos = V(); track.toWorld(c.s, c.x, c.h + 0.5, pos);
    if (c.cometTime > 0) return true;
    if (c.shieldTime > 0) { c.shieldTime = 0; c.invuln = Math.max(c.invuln, 0.8); bus.emit('hit', { car: c.info.id, by, item, blocked: true, pos }); return true; }
    if (c.invuln > 0) return false;
    if (item === 'emp') { c.empTime = 2.1; c.boostTime = 0; c.boostKind = null; c.boostMul = 1; c.driftCharge = 0; c.drift = 0; c.linkT = 0; c.invuln = c.empTime + FEEL.hitSafe; c.stat.hits++; if (c.trick) { c.trick = 0; c.trickAngle = 0; } }
    else { const up = item === 'mine' ? 5.6 : 5; if (spinOut(world, c, FEEL.hitTime, FEEL.hitKeep) && c.vh > 0) c.vh = up; }
    if (c.info.isPlayer) luck += LUCK.value * (item === 'emp' ? 0.6 : 1) / Math.max(1, cars.filter((q) => q.info.isPlayer).length);
    c.hitAt = race.time; lastBy[c.info.id] = by; bus.emit('hit', { car: c.info.id, by, item, blocked: false, pos });
    return true;
  }

  function itemsStep(dt: number) {
    for (let b = 0; b < boxes.length; b++) if (boxes[b].cooldown > 0) boxes[b].cooldown = Math.max(0, boxes[b].cooldown - dt);
    for (let p = 0; p < photons.length; p++) if (photons[p].cooldown > 0) photons[p].cooldown = Math.max(0, photons[p].cooldown - dt);
    for (let i = 0; i < n; i++) { const th = cars[i].threats; cars[i].threat = 0; th.missile = th.emp = th.comet = th.mine = 0; }
    for (let k = 0; k < missiles.length; k++) {
      const m = missiles[k]; if (!m.alive) continue;
      m.life -= dt; const q = mPrev[k]; q[0] = m.s; q[1] = m.x; q[2] = m.h;
      const w = track.widthAt(m.s) / 2, tube = track.isTube(m.s);
      if (m.target >= 0) {
        const t = cars[m.target], gap = track.delta(m.s, t.s); if (t.finished || t.respawnTime > 0 && m.life < 6) m.target = -1;
        m.V += (Math.max(t.V + 34, m.V * 0.0 + t.p.top * 1.22) - m.V) * damp(2, dt);
        let ex = t.x - m.x; if (tube) { if (ex > w) ex -= 2 * w; else if (ex < -w) ex += 2 * w; }
        const near = clamp01(1 - gap / 160), rate = 5 + 13 * near;   // late swerves can shake it
        m.x += clamp(ex * 3.2, -rate, rate) * dt;
        const eta = gap / Math.max(6, m.V - t.V); if (gap > 0 && eta < 4 && eta > t.invuln && (t.threat === 0 || eta < t.threat)) { t.threat = t.threats.missile = Math.max(0.02, eta); t.threats.missileX = m.x - t.x; }
      } else if (!m.back) { m.x += clamp((track.line(m.s + 30, 90).x - m.x) * 1.2, -8, 8) * dt; }
      m.s = track.wrap(m.s + (m.back ? -m.V * 0.75 : m.V) * dt);
      if (tube) { if (m.x > w) m.x -= 2 * w; else if (m.x < -w) m.x += 2 * w; } else { track.corridor(m.s, m.x, co); m.x = clamp(m.x, co[0] + 0.5, co[1] - 0.5); }
      const hT = m.target >= 0 && Math.abs(track.delta(m.s, cars[m.target].s)) < 25 ? cars[m.target].h + 0.7 : track.rampHeight(m.s, m.x) + 0.9; m.h += (hT - m.h) * damp(6, dt);
      if (m.life <= 0) { m.alive = false; boom(m, m.s, m.x, m.h, 'missile'); continue; }
      for (let i = 0; i < n; i++) {
        const c = cars[i]; if (i === m.owner && m.life > 6.2) continue;
        let dx = Math.abs(c.x - m.x); if (tube && dx > w) dx = 2 * w - dx;
        if (Math.abs(track.delta(m.s, c.s)) < 2.9 && dx < 1.6 && Math.abs(c.h + 0.6 - m.h) < 2.2 && strike(c, m.owner, 'missile')) { m.alive = false; blast(c, 'missile'); break; }
      }
      if (m.alive) for (let q2 = 0; q2 < mines.length; q2++) { const mi = mines[q2]; if (mi.alive && Math.abs(track.delta(m.s, mi.s)) < 2.6 && Math.abs(mi.x - m.x) < 1.8) { m.alive = false; mi.alive = false; boom(m, m.s, m.x, m.h, 'missile'); break; } }
    }
    for (let k = 0; k < mines.length; k++) {
      const m = mines[k]; if (!m.alive) continue; m.age += dt; if (m.age > 0.7) m.armed = true; if (m.age > 45) { m.alive = false; continue; }
      for (let i = 0; i < n; i++) {
        const c = cars[i]; if (!m.armed && i === m.owner) continue;
        if (Math.abs(track.delta(m.s, c.s)) < 2.8 && Math.abs(c.x - m.x) < 1.75 && c.h < 1.6 && strike(c, m.owner, 'mine')) { m.alive = false; blast(c, 'mine'); break; }
      }
    }
    for (let k = 0; k < emps.length; k++) {
      const e = emps[k]; if (!e.alive) continue;
      e.age += dt; const s0 = e.s; e.s = track.wrap(e.s + 260 * dt); if (e.age > 3) { e.alive = false; continue; }
      for (let i = 0; i < n; i++) {
        const c = cars[i]; if (empHit[k][i] || c.finished) continue;
        const a = track.delta(s0, c.s), eta = a / Math.max(20, 260 - c.V);
        if (a > 0 && eta < 1.6 && eta > c.invuln && (c.threats.emp === 0 || eta < c.threats.emp)) c.threats.emp = Math.max(0.02, eta);
        if (a >= -2 && a < 260 * dt + 2) { empHit[k][i] = 1; strike(c, e.owner, 'emp'); }
      }
    }
  }

  /** Comets coming up from behind and mines on the way. Missiles and shockwaves are noted where they move. */
  function dangers() {
    for (let i = 0; i < n; i++) {
      const c = cars[i], th = c.threats, V1 = Math.max(12, c.V); if (c.finished || c.respawnTime > 0 || c.cometTime > 0) continue;
      for (let j = 0; j < n; j++) {
        const q = cars[j]; if (j === i || q.cometTime <= 0) continue; const gap = track.delta(q.s, c.s) - LEN, eta = gap / Math.max(1, q.V - c.V);
        if (gap > 0 && q.V - c.V > 3 && eta < 2.6 && eta < q.cometTime && eta > c.invuln && (th.comet === 0 || eta < th.comet)) { th.comet = Math.max(0.02, eta); th.cometX = q.x - c.x; }
      }
      for (let k = 0; k < mines.length; k++) {
        const m = mines[k]; if (!m.alive) continue; const gap = track.delta(c.s, m.s) - 2.5, eta = gap / V1, x = m.x - c.x - V1 * eta * Math.sin(c.yaw - c.beta) * 0.5;
        if (gap > 0 && eta < 1.5 && eta > c.invuln && Math.abs(x) < 2.4 && (th.mine === 0 || eta < th.mine)) { th.mine = Math.max(0.02, eta); th.mineX = m.x - c.x; }
      }
    }
  }
  /** Whom a homing missile goes for: the next car ahead that is fair game. Somebody who was just hit, or has one coming already, is passed over. */
  function quarry(i: number): number {
    let first = -1; const c = cars[i];
    for (let p = order.indexOf(i) - 1; p >= 0; p--) {
      const j = order[p], q = cars[j]; if (q.finished || q.progress - c.progress > 260) break; if (first < 0) first = j;
      if (q.invuln > 0.5 || race.time - q.hitAt < FEEL.hitSafe + 1 || (i === lastBy[j] && race.time - q.hitAt < 20) || (q.info.isPlayer && !c.info.isPlayer && race.time - q.hitAt < SKILL[o.difficulty].mercy) || missiles.some((m) => m.alive && m.target === j)) continue;
      return j;
    }
    return c.info.isPlayer ? first : -1;
  }
  /** Who hit each car last. */
  const lastBy = new Int32Array(n).fill(-1);

  // ── contacts ──
  function contacts() {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = cars[i], b = cars[j];
      const ds = track.delta(a.s, b.s); if (ds > LEN || ds < -LEN) continue;
      if (a.respawnTime > 0 || b.respawnTime > 0 || Math.abs(a.h - b.h) > 1.3) continue;
      let dx = b.x - a.x; if (track.isTube(a.s)) { const w = track.widthAt(a.s); if (dx > w / 2) dx -= w; else if (dx < -w / 2) dx += w; }
      const wx = a.p.halfW + b.p.halfW + 0.12, lx = a.p.halfL + b.p.halfL; const px = wx - Math.abs(dx), ps = lx - Math.abs(ds);
      if (px <= 0 || ps <= 0) continue;
      touchAt[i] = touchAt[j] = race.time;
      const comet = a.cometTime > 0 ? 1 : b.cometTime > 0 ? 2 : 0;
      if (comet) { const v = comet === 1 ? b : a, by = comet === 1 ? i : j; strike(v, by, 'comet'); if (v.stunTime > 0) v.x += Math.sign((comet === 1 ? dx : -dx) || 1) * 0.1; continue; }
      const ma = a.p.mass, mb = b.p.mass, ia = mb / (ma + mb), ib = ma / (ma + mb);
      let force: number;
      if (px * 1.6 < ps) { // side to side
        const n1 = Math.sign(dx || 1), va = a.V * Math.sin(a.yaw - a.beta), vb = b.V * Math.sin(b.yaw - b.beta), rel = (va - vb) * n1;
        a.x -= n1 * px * ia * 0.6; b.x += n1 * px * ib * 0.6;
        const push = Math.max(0, rel) * 1.25 + 1.6; force = Math.max(0, rel);
        shove(a, -n1 * push * ia); shove(b, n1 * push * ib);
      } else { // nose to tail
        const back = ds > 0 ? a : b, front = ds > 0 ? b : a, ibk = ds > 0 ? ia : ib, ifr = ds > 0 ? ib : ia, rel = Math.max(0, back.V - front.V);
        back.s = track.wrap(back.s - ps * ibk * 0.7); front.s = track.wrap(front.s + ps * ifr * 0.7); back.progress -= ps * ibk * 0.7; front.progress += ps * ifr * 0.7;
        back.V -= rel * 1.15 * ibk; front.V += rel * 1.15 * ifr; force = rel;
        const n1 = Math.sign(dx || (rng() - 0.5)); shove(back, (ds > 0 ? -1 : 1) * n1 * 0.8); 
      }
      if (force > 1.2 && race.time - (bumpAt[i * n + j] ?? -1) > 0.25) {
        bumpAt[i * n + j] = race.time; const pos = V(); track.toWorld(a.s + ds / 2, a.x + dx / 2, a.h + 0.5, pos); bus.emit('bump', { a: i, b: j, force, pos });
      }
    }
  }
  const bumpAt = new Float64Array(n * n).fill(-1);

  // ── near misses ──
  const passGap = new Float32Array(n * n).fill(99), nearAt = new Float64Array(n).fill(-9), touchAt = new Float64Array(n).fill(-9);
  /** A clean, close, fast pass earns a push. Judged when the passing car's tail clears, so a late touch spoils it. */
  function nearMisses() {
    for (let i = 0; i < n; i++) {
      const c = cars[i]; if (c.respawnTime > 0 || c.stunTime > 0 || c.finished || c.cometTime > 0) continue;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const o2 = cars[j], k = i * n + j, ds = track.delta(o2.s, c.s);
        if (ds < -7 || ds > 12 || o2.respawnTime > 0) { passGap[k] = 99; continue; }
        if (ds > -LEN && ds < LEN) {
          let dx = Math.abs(c.x - o2.x); if (track.isTube(c.s)) dx = Math.min(dx, track.widthAt(c.s) - dx);
          const gap = dx - c.p.halfW - o2.p.halfW; if (c.V - o2.V > FEEL.nearSpeed) passGap[k] = Math.min(passGap[k], gap); else if (ds < 0) passGap[k] = 99;
        } else if (ds >= LEN && passGap[k] < 90) {
          const gap = passGap[k]; passGap[k] = 99;
          if (gap > 0 && gap < FEEL.nearGap && race.time - nearAt[i] > 1.2 && race.time - touchAt[i] > 0.6) {
            nearAt[i] = race.time; c.boostTime = Math.max(c.boostTime, FEEL.nearTime); c.boostMul = Math.max(c.boostMul, 1.08); c.boostKind ??= 'slip';
            if (c.V < c.p.cls * FEEL.vCap) c.V += FEEL.nearKick; bus.emit('nearMiss', { car: i, other: j, gap });
          }
        }
      }
    }
  }
  /** Change lateral velocity by dv without turning the nose much. */
  function shove(c: Car, dv: number) { const phi = c.yaw - c.beta, V1 = Math.max(12, Math.abs(c.V)), nphi = clamp(phi + dv / V1, -0.7, 0.7); c.beta = clamp(c.yaw + (nphi - phi) * 0.35 - nphi, -0.8, 0.8); c.yaw = nphi + c.beta; c.rollV += dv * 0.12; }

  function slipstream(dt: number) {
    for (let i = 0; i < n; i++) {
      const c = cars[i]; let q = 0;
      if (c.V > c.p.top * 0.62 && c.grounded && c.stunTime <= 0) for (let j = 0; j < n; j++) {
        if (j === i) continue; const o2 = cars[j], g = track.delta(c.s, o2.s); if (g < 4 || g > 38 || o2.V < c.p.top * 0.55) continue;
        const e = Math.abs(o2.x - c.x); if (e < 2.4) q = Math.max(q, (1 - e / 2.4) ** 0.5 * (1 - (g - 4) / 60));
      }
      if (q > 0.15) { c.slipstream = Math.min(1, c.slipstream + (dt * q) / 1.5); if (c.slipstream >= 1) c.slipReady = 0.8; }
      else {
        // slingshot when pulling out with a full charge
        if (c.slipReady > 0 && c.boostTime < 0.3) { c.slipReady = 0; c.slipstream = 0; giveBoost(world, c, 'slip'); }
        c.slipstream = Math.max(0, c.slipstream - dt * 1.5);
      }
      if (c.slipReady > 0 && c.slipstream < 1) c.slipReady = Math.max(0, c.slipReady - dt);
    }
  }

  function ranking() {
    // insertion sort: nearly sorted, no allocation
    for (let i = 1; i < n; i++) { const v = order[i]; let j = i - 1; while (j >= 0 && ahead(v, order[j])) { order[j + 1] = order[j]; j--; } order[j + 1] = v; }
    for (let i = 0; i < n; i++) {
      const c = cars[order[i]], r = i + 1;
      if (c.rank !== r) { const from = c.rank; c.rank = r; if (world.live) { if (r < from && !c.finished) c.stat.overtakes++; bus.emit('rank', { car: order[i], from, to: r }); } }
    }
  }
  function ahead(a: number, b: number) {
    const A = cars[a], B = cars[b];
    if (A.finished !== B.finished) return A.finished;
    return A.finished ? A.finishTime < B.finishTime : A.progress > B.progress;
  }

  function timeOf(i: number) {
    const c = cars[i]; if (c.finished) return c.finishTime;
    const avg = c.progress > 200 ? c.progress / Math.max(1, race.time) : c.p.top * 0.6;
    return race.time + (laps * L - c.progress) / Math.max(20, avg);
  }

  function interpolate(t: number) {
    for (let i = 0; i < n; i++) interpolateCar(track, cars[i], t);
    for (let k = 0; k < missiles.length; k++) { const m = missiles[k]; if (!m.alive) continue; const q = mPrev[k]; const s = q[0] + track.delta(q[0], m.s) * t; let dx = m.x - q[1]; if (Math.abs(dx) > 8) dx = 0; poseAt(track, s, q[1] + dx * t, q[2] + (m.h - q[2]) * t, m.back ? Math.PI : 0, 0, m.pos, m.quat); }
    if (race.ghost && ghost) ghost.pose(track, Math.max(0, race.time - (1 - t) * STEP), race.ghost);
  }
  void GRAVITY; void tmpV; void startRespawn;
  return race;
}
