/** Engines and continuous car sound: virtual gearbox, rival voices with doppler, foley. Allocation-free per frame. */
import { TrackFlag, type RaceState, type VehicleState } from '../core/types';
import type { DspHost, DspNode } from './host';
import { clamp, clamp01, ease, lerp } from './util';

/** Engine character per car (index into PROFILES in worklet.js). Unknown cars pick one from their id. */
const CHARACTER: Record<string, number> = {
  aurelle: 7,   // twelve small cylinders, silk and howl
  hadrian: 2,   // cross-plane thunder
  lancet: 3,    // ten-cylinder scream
  basalto: 5,   // uneven four, desert growl
};
export const characterOf = (id: string) => { const c = CHARACTER[id]; if (c !== undefined) return c; let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return h % 8; };

// upshift points as a fraction of top speed, and where the revs land after each shift
const UP = [0.15, 0.28, 0.42, 0.57, 0.72, 0.87], LOW = [0.1, 0.44, 0.5, 0.55, 0.59, 0.62, 0.64];
const GEARS = UP.length + 1;

class Gearbox {
  gear = 0; rpm = 0.05; load = 0; cut = 0; settle = 0; neutral = 0; private wob = Math.random() * 9;
  shifted = false;
  update(c: VehicleState, dt: number, live: boolean) {
    const v = Math.max(0, c.speed) / Math.max(30, c.topSpeed); this.shifted = false; this.wob += dt;
    const thr = c.cometTime > 0 ? 1 : c.stunTime > 0 || c.respawnTime > 0 ? 0 : clamp01(c.input.throttle * (1 - c.input.brake));
    let target: number, tau: number, load: number;
    if (!live) {
      // on the grid: free revs with inertia, bouncing off the limiter
      target = 0.05 + 0.86 * thr; tau = target > this.rpm ? 0.16 : 0.42;
      load = this.rpm > 0.8 && thr > 0.5 && Math.sin(this.wob * 82) > 0.2 ? 0.05 : 0.15 + 0.75 * thr; this.gear = 0;
    } else {
      while (this.gear < GEARS - 1 && v > UP[this.gear]) { this.gear++; this.cut = 0.075; this.shifted = true; }
      while (this.gear > 0 && v < UP[this.gear - 1] - 0.035) { this.gear--; this.cut = 0.03; }
      const a = this.gear ? UP[this.gear - 1] : 0, b = this.gear < GEARS - 1 ? UP[this.gear] : 1.3;
      const u = clamp01((v - a) / (b - a));
      target = LOW[this.gear] + (0.98 - LOW[this.gear]) * (this.gear ? u : u ** 0.7);
      load = thr; tau = 0.05;
      if (c.drift) { target += 0.05 + 0.02 * Math.sin(this.wob * 7.3); load = Math.max(load, 0.75); }
      if (!c.grounded) { target += 0.13; load *= 0.55; tau = 0.14; }
      if (c.stunTime > 0) { target = 0.22 + 0.06 * Math.sin(this.wob * 31); load = 0.1; tau = 0.2; }
      if (c.empTime > 0) { target *= 0.62 + 0.1 * Math.sin(this.wob * 47); load *= 0.3; tau = 0.09; }
      target += 0.05 * c.boostVis + 0.1 * clamp01((v - 1.3) / 0.7);
      // the road is never flat and the wheel never still: a cruising engine breathes with both
      const work = Math.sin(this.wob * 0.83) * 0.5 + Math.sin(this.wob * 0.37 + 1.3) * 0.5;
      target += 0.022 * work - 0.03 * Math.abs(c.steerVis); load *= 0.86 + 0.14 * work - 0.12 * Math.abs(c.steerVis);
    }
    if (this.cut > 0) { this.cut -= dt; load = 0.04; }
    this.rpm += (Math.min(1.16, target) - this.rpm) * ease(dt, tau);
    this.load += (load - this.load) * ease(dt, 0.03);
  }
}

interface Rival { d: DspNode; car: number; g: number; dop: number; side: number }
const RIVALS = 4;

export class Cars {
  private me: DspNode; private foley: DspNode; private riv: Rival[] = [];
  private box: Gearbox[] = []; private dist = new Float32Array(64); private taken = new Uint8Array(64);
  private scrape = 0; private calm = 0; private pick = 0; private lx = NaN; private ly = 0; private lz = 0; private vx = 0; private vy = 0; private vz = 0;
  private profile = -1;
  /** Reported to the owner: a rival swept past, with its side and closing speed. */
  onPass: (pan: number, gain: number) => void = () => {};
  tunnel = 0; wet = 0; speed = 0;

  constructor(host: DspHost, engines: AudioNode, foley: AudioNode) {
    this.me = host.create('ag-engine', { detail: 1, profile: 0 }); this.me.node.connect(engines);
    this.foley = host.create('ag-foley'); this.foley.node.connect(foley);
    for (let i = 0; i < RIVALS; i++) { const d = host.create('ag-engine', { detail: 0, profile: i }); d.node.connect(engines); this.riv.push({ d, car: -1, g: 0, dop: 1, side: 0 }); }
  }

  reset() { this.box = []; this.scrape = 0; this.calm = 0; this.profile = -1; this.lx = NaN; for (const r of this.riv) { r.car = -1; r.g = 0; } }
  wall(force: number) { this.scrape = Math.max(this.scrape, clamp01(0.25 + force * 0.16)); }
  shiftedNow = false;

  silence() { this.me.p.gain.value = 0; this.foley.p.gain.value = 0; for (const r of this.riv) r.d.p.gain.value = 0; }

  update(dt: number, race: RaceState, L: { x: number; y: number; z: number; rx: number; ry: number; rz: number; fx: number; fy: number; fz: number }, noteHz: number, wetTrack: boolean) {
    const cars = race.cars, n = Math.min(cars.length, 64), p = cars[race.playerIndex], live = race.phase === 'racing' || race.phase === 'finished';
    while (this.box.length < n) this.box.push(new Gearbox());
    for (let i = 0; i < n; i++) this.box[i].update(cars[i], dt, live);

    // ── player ──
    const b = this.box[race.playerIndex], e = this.me.p, prof = characterOf(p.info.carId);
    if (prof !== this.profile) { this.profile = prof; this.me.send({ profile: prof }); }
    this.shiftedNow = b.shifted;
    const v = Math.max(0, p.speed) / Math.max(30, p.topSpeed); this.speed = v;
    const flags = race.track.flagsAt(p.s), tun = flags & TrackFlag.Tunnel ? 1 : 0; this.tunnel += (tun - this.tunnel) * ease(dt, 0.14);
    this.wet += ((flags & TrackFlag.Wet || (wetTrack && !tun) ? 1 : 0) - this.wet) * ease(dt, 0.3);
    // ears adapt: a held note steps back by about 5 dB, any change brings it forward again
    const busy = b.cut > 0 || p.drift !== 0 || p.boostVis > 0.3 || !p.grounded || p.input.throttle < 0.5 ? 1 : 0;
    this.calm += ((busy ? 0 : 1) - this.calm) * ease(dt, busy ? 0.12 : 3.2);
    const done = p.finished ? 0.55 : 1, gone = p.respawnTime > 0 ? 0.25 : 1;
    e.rpm.value = b.rpm; e.load.value = b.load; e.boost.value = p.boostVis; e.grav.value = p.gravLock;
    e.gain.value = 0.30 * done * gone * (1 - 0.46 * this.calm) * (1 + 0.15 * this.tunnel);

    this.scrape = Math.max(0, this.scrape - dt * 5.5);
    const f = this.foley.p, slide = p.grounded && p.respawnTime <= 0 ? clamp01(Math.abs(p.slip) / 16) : 0;
    f.speed.value = v < 1 ? v : 1.4 - 0.4 * Math.exp((1 - v) * 1.5); f.ground.value = p.grounded ? 1 : 0; f.wet.value = this.wet; f.slip.value = p.drift ? 0.3 + 0.6 * slide : slide > 0.22 ? slide * 0.7 : 0;
    f.charge.value = p.driftCharge; f.drift.value = p.drift && p.grounded ? 1 : 0; f.note.value = noteHz; f.grav.value = p.gravLock; f.scrape.value = clamp01(this.scrape);
    f.stream.value = p.slipstream; f.boost.value = p.boostVis; f.emp.value = p.empTime > 0 ? 1 : 0; f.gain.value = 0.27 * (p.finished ? 0.7 : 1);

    // ── rivals ──
    // listener velocity, smoothed; teleports are ignored
    if (this.lx === this.lx && dt > 0) {
      const ax = (L.x - this.lx) / dt, ay = (L.y - this.ly) / dt, az = (L.z - this.lz) / dt, k = ease(dt, 0.12);
      if (ax * ax + ay * ay + az * az < 250 * 250) { this.vx += (ax - this.vx) * k; this.vy += (ay - this.vy) * k; this.vz += (az - this.vz) * k; }
    }
    this.lx = L.x; this.ly = L.y; this.lz = L.z;
    for (let i = 0; i < n; i++) { const c = cars[i].pos, x = c.x - L.x, y = c.y - L.y, z = c.z - L.z; this.dist[i] = i === race.playerIndex ? 1e9 : Math.sqrt(x * x + y * y + z * z); }
    this.pick -= dt;
    if (this.pick <= 0) { this.pick = 0.12; this.assign(n, cars); }
    for (const r of this.riv) {
      const q = r.d.p;
      if (r.car < 0 || r.car >= n) { r.g += (0 - r.g) * ease(dt, 0.05); q.gain.value = r.g; continue; }
      const c = cars[r.car], bx = this.box[r.car], d = Math.max(1, this.dist[r.car]);
      const x = (c.pos.x - L.x) / d, y = (c.pos.y - L.y) / d, z = (c.pos.z - L.z) / d;
      const side = x * L.rx + y * L.ry + z * L.rz, front = x * L.fx + y * L.fy + z * L.fz;
      const closing = (this.vx - c.vel.x) * x + (this.vy - c.vel.y) * y + (this.vz - c.vel.z) * z;    // >0: getting nearer
      // exaggerated a little: at these speeds the real shift hides behind your own engine
      r.dop += (clamp(1 + closing / 240, 0.72, 1.4) - r.dop) * ease(dt, 0.05);
      const near = 0.52 / (1 + (d / 8.5) ** 1.55), g = d > 170 ? 0 : near * (front < 0 ? 0.85 : 1) * (c.finished ? 0.6 : 1) * (live ? 1 : 0.55);
      r.g += (g - r.g) * ease(dt, 0.05);
      q.rpm.value = bx.rpm; q.load.value = Math.max(0.12, bx.load); q.boost.value = c.boostVis; q.grav.value = c.gravLock; q.gain.value = r.g; q.pan.value = clamp(side * Math.min(1, d / 4) * 0.9, -1, 1); q.doppler.value = r.dop;
      q.air.value = (1 / (1 + (d / 45) ** 1.4)) * (front < -0.2 ? 0.75 : 1);
      // crossed from ahead to behind (or back) close by at speed: a pass
      const fs = front > 0.12 ? 1 : front < -0.12 ? -1 : 0;
      if (fs && r.side && fs !== r.side && d < 11 && live && v > 0.3) this.onPass(clamp(side * 1.2, -1, 1), clamp01(0.35 + Math.abs(closing) / 40) * lerp(1, 0.4, clamp01(d / 11)));
      if (fs) r.side = fs;
    }
  }

  /** Nearest rivals keep their voice; a newcomer must be clearly closer to steal one. */
  private assign(n: number, cars: VehicleState[]) {
    this.taken.fill(0);
    for (const r of this.riv) { if (r.car >= 0 && r.car < n && this.dist[r.car] < 180) this.taken[r.car] = 1; else r.car = -1; }
    for (let guard = 0; guard < RIVALS; guard++) {
      let best = -1; for (let i = 0; i < n; i++) if (!this.taken[i] && this.dist[i] < 160 && (best < 0 || this.dist[i] < this.dist[best])) best = i;
      if (best < 0) return;
      let slot: Rival | null = null;
      for (const r of this.riv) if (r.car < 0) { slot = r; break; } else if (!slot || this.dist[r.car] > this.dist[slot.car]) slot = r;
      if (!slot || (slot.car >= 0 && this.dist[slot.car] < this.dist[best] * 1.25 + 2)) return;
      if (slot.car >= 0) this.taken[slot.car] = 0;
      if (slot.g > 0.02) { slot.car = -1; return; }     // let it fade first, take over on the next pass
      slot.car = best; slot.side = 0; this.taken[best] = 1; slot.d.send({ profile: characterOf(cars[best].info.carId) });
    }
  }
}
