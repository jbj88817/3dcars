/** AI drivers. They only write DriverInput: same steering, same drift, same items as the player. */
import { TrackFlag, type Difficulty, type RaceState } from '../core/types';
import { clamp, clamp01, createRng, damp, lerp, primeNumbers, type Rng } from '../core/math';
import type { Personality } from './roster';
import type { TrackRuntimeEx } from './track';
import { driftBend, lateralLimit, type Car } from './vehicle';
import { BRAKE_REF, FEEL, latScale, STEP } from './tuning';

export interface Driver {
  rng: Rng; who: Personality; skill: number;
  /** Lateral offset from the racing line: current, wanted, until when. */
  off: number; offT: number; offUntil: number;
  /** Overtake / avoidance offset. */
  dodge: number; dodgeT: number;
  drifting: boolean; driftDir: number; wantDrift: boolean; driftWait: number; driftGoal: number;
  mistake: number; mistakeKind: 0 | 1 | 2; nextMistake: number;
  itemAt: number; startHold: number; stuck: number; tick: number; padX: number;
  /** Set by scripted drivers in tests. */
  cfg: { drift: number; pace: number; reaction: number; wobble: number; items: boolean };
  /** Lateral room left by neighbours. */
  nLo: number; nHi: number;
  /** Speed limit while stuck behind a car. */
  follow: number;
  noise: number; noiseV: number; respawnWait: number; line: { x: number; speed: number };
}

/** `top`: engine tune of the AI cars, so beginners can keep up on Cadet. */
export const SKILL: Record<Difficulty, { pace: number; drift: number; mistakes: number; items: number; top: number }> = {
  cadet: { pace: 0.8, drift: 0.22, mistakes: 1.8, items: 0.4, top: 0.965 },
  pro: { pace: 0.93, drift: 0.6, mistakes: 1.1, items: 0.8, top: 0.982 },
  apex: { pace: 0.985, drift: 0.9, mistakes: 0.65, items: 1, top: 0.99 },
};

export function createDriver(seed: number, who: Personality, difficulty: Difficulty): Driver {
  const rng = createRng(seed), sk = SKILL[difficulty];
  const d: Driver = {
    rng, who, skill: sk.pace, off: who.side * 2, offT: who.side * 2, offUntil: 0, dodge: 0, dodgeT: 0,
    drifting: false, driftDir: 0, wantDrift: false, driftWait: 0, driftGoal: 1, mistake: 0, mistakeKind: 0, nextMistake: rng.range(8, 40) / (who.mistakes * sk.mistakes),
    itemAt: 0, startHold: rng.range(0.4, 1.05), stuck: 0, tick: rng.int(6) * 2, padX: NaN,
    cfg: { drift: who.drift * sk.drift, pace: sk.pace * lerp(0.965, 1.0, (who.pace - 0.92) / 0.08), reaction: 0.1, wobble: (1 - who.precision) * 0.8 + (1 - sk.pace), items: true },
    nLo: -999, nHi: 999, follow: 999, noise: 0, noiseV: 0, respawnWait: 0, line: { x: 0, speed: 0 },
  };
  primeNumbers(d.cfg); return primeNumbers(d, ['mistakeKind', 'tick']);
}
/** Line speeds are asked for "as fast as grip allows" and scaled to the car. */
const LINE = 1 / Math.sqrt(latScale(999)), K_OFF = damp(0.9, 2 * STEP), K_DODGE = damp(2.6, 2 * STEP);

const co: [number, number] = [0, 0];

/** Called every second step with dt = 2 steps; the controls hold in between. */
export function drive(d: Driver, race: RaceState, track: TrackRuntimeEx, c: Car, cars: Car[], dt: number, live: boolean) {
  const inp = c.input, t = race.time;
  inp.item = false; inp.lookBack = false; inp.respawn = false; inp.brake = 0;
  if (!live) { // rocket start: press the throttle a personal moment before GO
    inp.throttle = t > -d.startHold ? 1 : 0; inp.steer = 0; inp.drift = false; return;
  }
  if (c.respawnTime > 0 || c.stunTime > 0) { inp.throttle = 1; inp.steer = 0; inp.drift = false; d.drifting = false; return; }

  const V = Math.max(8, c.V), scale = Math.sqrt(c.p.lat / 60);
  d.tick += 2;

  // ── slow decisions, 15 Hz, staggered between cars ──
  if (d.tick % 8 === 0) decide(d, race, track, c, cars);
  d.off += (d.offT - d.off) * K_OFF;
  d.dodge += (d.dodgeT - d.dodge) * K_DODGE;
  // small human wander
  d.noiseV += ((d.rng() - 0.5) * 18.4 * d.cfg.wobble - d.noise * 1.4 - d.noiseV * 1.1) * dt; d.noise += d.noiseV * dt;

  // ── where to be: follow the racing line plus personal offsets ──
  const lead = V * 0.13, sL = c.s + lead, off = d.off + d.dodge + d.noise;
  let tx = track.line(sL, 200).x + off, slope = track.lineSlope(sL);
  const airborne = (track.flagsAt(c.s + V * 0.3) & TrackFlag.Gap) !== 0;
  track.corridor(c.s + V * 0.35, tx, co); let lo = co[0], hi = co[1]; track.corridor(sL, c.x, co); lo = Math.max(lo, co[0]); hi = Math.min(hi, co[1]);
  const m = 2.2;
  if (hi - lo > 2 * m) { const q = clamp(tx, lo + m, hi - m); if (q !== tx) slope *= 0.4; tx = q; } else tx = (lo + hi) / 2;
  if (tx > d.nHi || tx < d.nLo) { tx = d.nHi < d.nLo ? (d.nHi + d.nLo) / 2 : clamp(tx, d.nLo, d.nHi); tx = clamp(tx, lo + 1.4, hi - 1.4); slope *= 0.3; }
  const phi = c.yaw - c.beta;
  let ex = tx - (c.x + lead * Math.sin(phi));
  if (track.isTube(c.s) && track.isTube(sL)) { const w = track.widthAt(c.s); if (ex > w / 2) ex -= w; else if (ex < -w / 2) ex += w; }
  if (airborne) { ex *= 0.3; slope *= 0.3; }
  const wantPhi = clamp(Math.atan(slope) + Math.atan(ex / Math.max(12, V * 0.55)), -0.55, 0.55);
  // turn rate: curvature of the path ahead, plus steering the velocity onto the wanted direction
  const omega = track.lineCurvature(sL) * V + (wantPhi - phi) * 4.6;
  const lat = lateralLimit(track, c), demand = (omega * V) / lat;

  // ── speed ──
  const sq = scale * d.cfg.pace * (1 + (c.drift ? 0.12 : 0));
  let vt = 999;
  const bd = c.p.brake * 0.8;
  for (let q = 0; q < 7; q++) {
    const a = q * q * 3.2 + V * 0.04, lim = track.line(c.s + a, 999).speed * LINE * sq;
    vt = Math.min(vt, Math.sqrt(lim * lim + 2 * bd * a));
  }
  // running wide: the bend at the real position needs less speed than the line did
  const kHere = track.kappaAt(c.s + V * 0.1), kx = Math.abs(kHere) / Math.max(0.5, 1 - kHere * c.x);
  if (kx > 1 / 260) vt = Math.min(vt, Math.sqrt((lat * (c.drift ? 1.25 : 0.97)) / kx) * lerp(0.96, 1, clamp01(1 - Math.abs(ex) / 5)));
  if (Math.abs(demand) > 1.15 && Math.abs(ex) > 2.5) vt = Math.min(vt, V * 0.97);
  if (d.mistake > 0) { d.mistake -= dt; if (d.mistakeKind === 0) vt *= 1.22; }
  vt = Math.min(vt, Math.max(20, d.follow));
  inp.throttle = V > vt * 1.015 ? 0 : 1;
  inp.brake = V > vt * 1.045 ? clamp01((V / vt - 1.03) * 9) : 0;

  // ── drifting ──
  let steer = clamp(demand / (1 + FEEL.brakeTurn * inp.brake), -1, 1);
  if (d.driftWait > 0) d.driftWait -= dt;
  if (d.drifting) {
    const dir = d.driftDir, need = (demand * dir) / (FEEL.driftLat * c.p.drift);
    if (c.drift === dir) {
      steer = dir * invBend(need);
      const tier = Math.floor(c.driftCharge), ending = Math.abs(cornerAhead(track, c.s + V * 0.35, V, 0.5)) < 0.3 || cornerAhead(track, c.s, V, 0.9) * dir < 0.15;
      if ((need < FEEL.driftWide * 0.9 && c.driftTime > 0.25) || (ending && tier >= 1) || (tier >= 3 && need < 0.75) || (ending && need < 0.3)) { d.drifting = false; d.driftWait = d.rng.range(0.25, 0.7); }
    } else if (c.drift === 0) {
      steer = dir * Math.max(0.35, Math.abs(steer)); d.stuck += dt;
      if (d.stuck > 0.5) { d.drifting = false; d.driftWait = 0.8; }
    } else d.drifting = false;
    inp.drift = d.drifting;
  } else {
    inp.drift = false;
    if (d.driftWait <= 0 && c.grounded && !c.drift && c.empTime === 0 && V > 30) {
      const turn = cornerAhead(track, c.s + V * 0.12, V, 1.1);
      if (Math.abs(turn) > 0.34 && Math.sign(demand) === Math.sign(turn) && Math.abs(demand) > 0.3) {
        if (d.rng() < d.cfg.drift) { d.drifting = true; d.driftDir = Math.sign(turn); d.stuck = 0; inp.drift = true; steer = d.driftDir * Math.max(0.4, Math.abs(steer)); }
        else d.driftWait = d.rng.range(0.8, 1.6);
      }
    }
  }
  if (d.mistake > 0 && d.mistakeKind === 1) steer *= 0.45;
  if (d.mistake > 0 && d.mistakeKind === 2) steer = clamp(steer + d.driftDir * 0.25 + Math.sin(t * 9) * 0.35, -1, 1);
  inp.steer = steer;

  // tricks over jumps
  if (!c.grounded && c.hopT === 0 && c.airTime > 0.25 && c.trick === 0 && c.h > 1.2 && d.cfg.drift > 0.3) {
    if (((d.tick + c.info.id * 7) >> 3) % 6 === 0) { inp.drift = !c.driftHeld; inp.steer = d.rng() < 0.5 ? steer : d.rng.sign(); }
  }
  // stuck: ask the drone for help
  if (c.V < 5) { d.respawnWait += dt; if (d.respawnWait > 1.6) { inp.respawn = true; d.respawnWait = 0; } } else d.respawnWait = 0;
}

/** Mean share of the lateral limit the racing line asks for between s and s + V·T. Signed, + = right. */
function cornerAhead(track: TrackRuntimeEx, s: number, V: number, T: number): number {
  let k = 0; for (let i = 0; i < 6; i++) k += track.lineCurvature(s + V * T * (i / 5));
  return ((k / 6) * V * V) / (60 * latScale(V));
}
/** Steering that bends a drift by `need` × lateral limit. */
const invBend = (need: number) => {
  const mid = driftBend(0);
  return need < mid ? clamp((need - mid) / (mid - FEEL.driftWide), -1, 0) : clamp((need - mid) / (FEEL.driftTight - mid), 0, 1);
};

function decide(d: Driver, race: RaceState, track: TrackRuntimeEx, c: Car, cars: Car[]) {
  const t = race.time, V = Math.max(20, c.V), rng = d.rng;
  // personal line, changes every few seconds so nobody runs on rails
  if (t > d.offUntil) {
    const w = track.widthAt(c.s + V) * 0.5;
    d.offT = clamp(d.who.side * 1.6 + rng.range(-1, 1) * (1.2 + (1 - d.who.precision) * 5), -w * 0.4, w * 0.4);
    if (Math.abs(track.lineCurvature(c.s + V * 0.8)) > 1 / 120) d.offT *= 0.45;
    d.offUntil = t + rng.range(2, 6);
  }
  // mistakes
  d.nextMistake -= 8 / 120;
  if (d.nextMistake <= 0) {
    d.mistake = rng.range(0.35, 0.8); d.mistakeKind = rng.int(3) as 0 | 1 | 2;
    d.nextMistake = rng.range(30, 90) / Math.max(0.1, d.who.mistakes * (d.skill < 0.9 ? 1.6 : 1));
  }
  // traffic
  let dodge = 0, best = 1e9; d.follow = 999; d.nLo = -999; d.nHi = 999;
  const w = track.widthAt(c.s) * 0.5;
  for (let i = 0; i < cars.length; i++) {
    const o = cars[i]; if (o === c || o.respawnTime > 0) continue;
    const gap = track.delta(c.s, o.s), side = o.x - c.x;
    if (gap > 0 && gap < 12 + Math.max(0, c.V - o.V) * 1.1) {
      // tucked in behind somebody: match the speed instead of punting them (the aggressive ones wait longer)
      if (Math.abs(side) < 2.1 && gap < 9 + (c.V - o.V) * 0.35) d.follow = Math.min(d.follow, o.V + lerp(0.5, 6, d.who.aggression) + (gap - 5) * 0.8);
      if (Math.abs(side) < 2.9 && gap < best) {
        best = gap;
        const left = o.x + w, right = w - o.x, inside = Math.sign(track.lineCurvature(c.s + V * 0.7)) || 1;
        const prefer = Math.abs(left - right) < 3 ? inside : right > left ? 1 : -1;
        const slow = c.V - o.V > -1 || d.who.aggression > 0.6;
        dodge = slow ? o.x + prefer * 3.1 - (track.line(c.s + 20, 200).x + d.off) : 0;
      }
    }
    // side by side: that part of the road is taken. Hard racers leave less room.
    const cl = c.V - o.V, a0 = gap > 0 ? 5.6 + Math.max(0, cl) * 0.45 : 5.6 + Math.max(0, -cl) * 0.35;
    if (Math.abs(gap) < a0 && !track.isTube(c.s)) {
      const need = c.p.halfW + o.p.halfW + lerp(0.95, 0.25, d.who.aggression), drift = (o.V * Math.sin(o.yaw - o.beta)) * 0.12;
      if (Math.abs(side) > 1.5) { if (side > 0) d.nHi = Math.min(d.nHi, o.x + Math.min(0, drift) - need); else d.nLo = Math.max(d.nLo, o.x + Math.max(0, drift) + need); }
    }
  }
  // mines ahead
  for (let i = 0; i < race.mines.length; i++) if (race.mines[i].alive) {
    const mi = race.mines[i], ms = (mi as unknown as { s: number; x: number }), gap = track.delta(c.s, ms.s);
    if (gap > 4 && gap < V * 0.8 && Math.abs(ms.x - c.x) < 2.6 && best > gap) { dodge = (c.x >= ms.x ? 1 : -1) * 3.2; best = gap; }
  }
  // item gates and boost pads worth a detour
  if (best > 1e8) {
    d.padX = NaN;
    const bs = track.features.boosts, bx = race.boxes; for (let i = 0; i < bs.length; i++) { const b = bs[i], g = track.delta(c.s, b.s); if (g > 8 && g < V * 1.3 && Math.abs(b.x - c.x) < 7) { d.padX = b.x; dodge = b.x - (track.line(b.s, 200).x + d.off); } }
    if (Number.isNaN(d.padX) && bx.length && !c.item && c.itemRoll <= 0) for (let i = 0; i < bx.length; i++) {
      const b = bx[i]; if (b.cooldown > 0) continue; const g = track.delta(c.s, b.s);
      if (g > 6 && g < V * 1.1) { const e = b.x - c.x; if (Math.abs(e) < best && Math.abs(e) < 6) { best = Math.abs(e); dodge = b.x - (track.line(b.s, 200).x + d.off); } }
    }
  }
  d.dodgeT = clamp(dodge, -9, 9);
  if (d.cfg.items) useItem(d, race, track, c, cars);
}

function useItem(d: Driver, race: RaceState, track: TrackRuntimeEx, c: Car, cars: Car[]) {
  if (!c.item || c.itemRoll > 0) { d.itemAt = 0; return; }
  const t = race.time, rng = d.rng;
  if (d.itemAt === 0) d.itemAt = t + rng.range(0.6, 2.2) + d.who.hoard * rng.range(0, 7);
  const lastLap = c.lap >= race.laps, V = Math.max(20, c.V);
  let ahead = 1e9, behind = 1e9;
  for (let i = 0; i < cars.length; i++) if (cars[i] !== c) { const o = cars[i], g = o.progress - c.progress; if (g > 0) ahead = Math.min(ahead, g); else behind = Math.min(behind, -g); }
  const ready = t > d.itemAt || lastLap;
  let use = false;
  switch (c.item) {
    case 'surge': case 'surge3': {
      const straight = Math.abs(track.lineCurvature(c.s + V * 0.5)) * V * V < 26 && Math.abs(track.lineCurvature(c.s + V * 1.2)) * V * V < 40;
      use = ready && straight && c.boostTime < 0.15 && c.grounded; break;
    }
    case 'missile': use = ready && c.rank > 1 && ahead > 14 && ahead < 170 && Math.abs(track.kappaAt(c.s + V)) < 1 / 80; if (c.rank === 1 && behind < 60 && ready) { use = true; c.input.lookBack = true; } break;
    case 'mine': use = c.threat > 0 && c.threat < 0.9 || (ready && behind > 6 && behind < 70); break;
    case 'aegis': use = c.threat > 0 && c.threat < 1.6 || (ready && t > d.itemAt + 8 + d.who.hoard * 10); break;
    case 'emp': use = ready && c.rank > 1 && ahead < 320; break;
    case 'comet': use = t > d.itemAt - d.who.hoard * 6 || lastLap; break;
  }
  if (use) { c.input.item = true; d.itemAt = t + (c.item === 'surge3' ? rng.range(1.8, 3.5) : 0); if (c.item !== 'surge3') d.itemAt = 0; }
}

/** Comet autopilot and post-finish cruise: clean line, no tactics. */
export function autopilot(track: TrackRuntimeEx, c: Car, pace: number) {
  const inp = c.input, V = Math.max(8, c.V), look = clamp(9 + V * 0.3, 14, 50), L = track.line(c.s + look, 200);
  let ex = L.x - c.x;
  if (track.isTube(c.s)) { const w = track.widthAt(c.s); if (ex > w / 2) ex -= w; else if (ex < -w / 2) ex += w; }
  const phi = c.yaw - c.beta, kap = 0.5 * (track.kappaAt(c.s + V * 0.1) + track.kappaAt(c.s + V * 0.2));
  const omega = (kap * V) / Math.max(0.4, 1 - kap * c.x) + (clamp(Math.atan2(ex, look * 0.7), -0.6, 0.6) - phi) * 5;
  inp.steer = clamp((omega * V) / lateralLimit(track, c), -1, 1);
  let vt = 999;
  for (let q = 0; q < 6; q++) { const a = q * q * 4, lim = track.line(c.s + a, 999).speed * LINE * Math.sqrt(c.p.ls) * pace; vt = Math.min(vt, Math.sqrt(lim * lim + 70 * a)); }
  inp.throttle = V > vt ? 0 : 1; inp.brake = V > vt * 1.05 ? 0.8 : 0; inp.drift = false; inp.item = false; inp.respawn = false; inp.lookBack = false;
}
