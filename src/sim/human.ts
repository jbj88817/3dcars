/**
 * A person at the keyboard, for the race lab only. Port of the outside critic's browser driver (shots/critic/driver.mjs): sees the road some frames late,
 * aims with a wandering error, taps the arrow keys in pulses, drifts by holding Shift through the bend, fires items a moment after getting them.
 * Everything goes through the same key ramp as the game, at 60 frames per second.
 */
import { clamp, createRng } from '../core/math';
import { keySteer } from './keys';
import type { Race } from './race';

/** `noise`: metres of aim error. `react`: frames of delay. `hold`: seconds before GO at which the throttle goes down (3 = held through the countdown, negative = late). `bend`: the gentlest bend they slide through, curvature in 1/m. `dare`: m/s above the speed of the line at which they brake. */
export interface HumanStyle { noise: number; react: number; drift: boolean; items: boolean; hold: number; bend: number; dare: number }
export const HUMANS = {
  /** First evening with the game. */ beginner: { noise: 3, react: 5, drift: false, items: true, hold: 3, bend: 0.0085, dare: 14 },
  /** Plays racing games. */ decent: { noise: 1.2, react: 2, drift: true, items: true, hold: 0.95, bend: 0.0085, dare: 14 },
  /** Knows the circuits: holds the line, hardly ever brakes, and slides through every bend down to a radius of 180 m. */ expert: { noise: 0.4, react: 0, drift: true, items: true, hold: 0.6, bend: 0.0055, dare: 40 },
} satisfies Record<string, HumanStyle>;

/** Port of the second reviewer's browser driver (shots/judge/drv.mjs): never lifts, holds long slides, touches walls 20 to 50 times a race. `lat`: seconds of delay, `noise`: metres, `drift`, `items`: share taken, `err`: how often the wrong key is held. */
export interface SloppyStyle { sloppy: true; lat: number; noise: number; drift: number; items: number; err: number }
export const SLOPPY = {
  sloppyBeginner: { sloppy: true, lat: 0.24, noise: 2.6, drift: 0.35, items: 0.5, err: 0.03 },
  sloppyDecent: { sloppy: true, lat: 0.15, noise: 1.3, drift: 0.8, items: 0.85, err: 0.012 },
  sloppyGood: { sloppy: true, lat: 0.09, noise: 0.6, drift: 1, items: 1, err: 0.003 },
} satisfies Record<string, SloppyStyle>;

export function createSloppy(race: Race, car: number, o: SloppyStyle, seed: number) {
  const rng = createRng(seed ^ 0x2545f491), c = race.cars[car], T = race.track, inp = c.input, n = T.count, seen: { t: number; lx: number; ks: number[] }[] = [];
  const at = (a: Float64Array, s: number) => a[((Math.floor(s / T.ds) % n) + n) % n], log: { s: number; t: number; charge: number }[] = [];
  let now = 0, steer = 0, key = 0, shift = false, dr = 0, t0 = 0, busy = 0, off = 0, offT = 0, use = true, wrong = 0, wdir = 0, itT = 0;
  return { log, frame() {
    now += 1 / 60; inp.throttle = 1; inp.brake = 0; const V = Math.max(20, c.V);
    const ks = [0, 1, 2, 3, 4, 5].map((i) => at(T.lineK, c.s + V * 0.2 * i)); seen.push({ t: now, lx: at(T.lineX, c.s + V * 0.45), ks }); while (seen.length > 1 && now - seen[1].t >= o.lat) seen.shift();
    if (race.phase !== 'countdown' && now >= busy) {
      const v = seen[0];
      if (now > offT) { off = (rng() - 0.5) * 2 * o.noise; offT = now + 0.6 + rng() * 0.9; use = rng() < o.drift; if (rng() < o.err * 4) { wrong = now + 0.35; wdir = rng() < 0.5 ? -1 : 1; } }
      let u = (Math.atan((v.lx + off - c.x) / (c.V * 0.45)) - c.yaw) * 2.2 + ((v.ks[1] + v.ks[2]) / 2) * c.V * 0.75;
      const kk = (v.ks[1] + v.ks[2] + v.ks[3] + v.ks[4] + v.ks[5]) / 5, tight = Math.abs(kk) > 0.0055 && Math.sign(v.ks[1] || kk) === Math.sign(kk) && Math.abs(v.ks[1]) > 0.004;
      if (!dr && tight && use && c.grounded && c.V > 38) { dr = key = Math.sign(kk); shift = true; t0 = now; busy = now + 0.13; }
      else if (dr && (((v.ks[1] + v.ks[2] + v.ks[3]) / 3) * dr < 0.0025 || c.stunTime > 0)) { log.push({ s: c.s, t: now - t0, charge: c.driftCharge }); dr = 0; shift = false; }
      else if (dr) { key = u * dr > 0.35 ? dr : u * dr < -0.05 ? -dr : 0; busy = now + 0.03; }
      if (!dr) { if (wrong > now) u = wdir; key = u > 0.16 ? 1 : u < -0.16 ? -1 : 0; }
      if (c.item && c.itemRoll <= 0) { if (!itT) itT = now + 0.4 + rng() * 3.5; else if (now > itT) { itT = 0; if (rng() < o.items) inp.item = true; } } else itT = 0;
    }
    steer = keySteer(steer, key, 1 / 60); inp.steer = clamp(steer, -1, 1); inp.drift = shift;
  } };
}

interface Seen { s: number; x: number; yaw: number; V: number; lx: number; look: number; lv: number; ks: Float64Array; gr: boolean; dc: number }

export function createHuman(race: Race, car: number, o: HumanStyle, seed: number) {
  const rng = createRng(seed ^ 0x3c6ef372), c = race.cars[car], T = race.track, inp = c.input, q: Seen[] = [], n = T.count;
  const at = (a: Float64Array, s: number) => a[((Math.floor(s / T.ds) % n) + n) % n];
  const isles = T.features.islands;
  /** Nobody steers across a traffic island: once it is close, stay on the side the car is on. */
  const beside = (lx: number) => { for (const i of isles) { const a = T.delta(c.s, i.s0), b = T.delta(c.s, i.s1); if (a < Math.max(40, c.V * 0.6) && b > 0 && b < 1500) { const side = c.x > i.x ? 1 : -1, edge = i.x + side * (i.w / 2 + 2); return side > 0 ? Math.max(lx, edge) : Math.min(lx, edge); } } return lx; };
  let nx = 0, tn = 0, duty = 0, steer = 0, dr = 0, dt0 = 0, itT = 0, shift = false, now = 0;
  const log: { s: number; t: number; charge: number }[] = [];
  /** Call before every second sim step. */
  return { log, frame() {
    now += 1 / 60; const V = c.speed, look = Math.max(14, V * 0.42), ks = new Float64Array(17); for (let i = 0; i < 17; i++) ks[i] = at(T.lineK, c.s + i * 10);
    q.push({ s: c.s, x: c.x, yaw: c.yaw, V, lx: beside(at(T.lineX, c.s + look)), look, lv: at(T.lineV, c.s + V * 0.8), ks, gr: c.grounded, dc: c.driftCharge }); if (q.length > o.react + 1) q.shift();
    const d = q[0]; if (now > tn) { tn = now + 0.6 + rng() * 0.9; nx = (rng() * 2 - 1) * o.noise; }
    inp.throttle = race.phase !== 'racing' && race.time < -o.hold ? 0 : o.hold < 0 && race.time < -o.hold ? 0 : 1;
    const err = d.lx + nx - d.x, ye = Math.atan2(err, d.look) - d.yaw, kNow = d.ks[1]; let kmax = 0; for (let i = 0; i < 9; i++) if (Math.abs(d.ks[i]) > Math.abs(kmax)) kmax = d.ks[i];
    let u = ye * 7 + kNow * d.V * 0.35; inp.brake = d.V > d.lv + o.dare && !shift && d.gr ? 1 : 0;
    if (o.drift) {
      if (!dr && Math.abs(kmax) > o.bend && Math.abs(kNow) > o.bend * 0.7 && d.gr && d.V > 45) { dr = Math.sign(kNow); dt0 = now; shift = true; }
      if (dr) {
        const T0 = now - dt0, end = (Math.abs(d.ks[2]) < 0.004 && T0 > 0.35) || T0 > 5 || d.ks[2] * dr < 0;
        if (end) { log.push({ s: c.s, t: T0, charge: c.driftCharge }); shift = false; dr = 0; } else u = ye * 6 + dr * 0.35;
      }
    }
    const mag = Math.min(1, Math.abs(u)); duty += mag; let on = false; if (duty >= 0.6) { on = true; duty = Math.min(0.5, duty - 1); } if (mag < 0.08) on = false;
    steer = keySteer(steer, on ? Math.sign(u) : 0, 1 / 60); inp.steer = clamp(steer, -1, 1); inp.drift = shift;
    if (o.items && c.item && c.itemRoll <= 0 && !itT) itT = now + 0.5 + rng() * 2.5; if (itT && now > itT) { inp.item = true; itT = 0; }
  } };
}
