/** AFTERGLOW GP audio. Music and one-shots are rendered offline by tools/audio; engines and foley run live on the audio thread. */
import type * as THREE from 'three';
import type { AudioEngine, BoostKind, EventBus, RaceState, VehicleState } from '../core/types';
import { Cars, SEAT_PAN, type Ear } from './cars';
import { DspHost } from './host';
import { CUES } from './manifest.gen';
import { Mixer } from './mixer';
import { Music } from './music';
import { Shots, type Loop, type Shot } from './shots';
import { clamp, clamp01, ease, semis } from './util';

/** Seconds a run of near misses stays alive. */
const NEAR_HOLD = 7;
const MAJOR = [0, 2, 4, 7, 9], MINOR = [0, 3, 5, 7, 10];
const BOOST: Record<BoostKind, string> = { pad: 'boostpad', drift1: 'release1', drift2: 'release2', drift3: 'release3', surge: 'boostsurge', slip: 'boostslip', trick: 'trickland', start: 'booststart', comet: '' };

/** Extra handles for the preview page and the measuring tools. */
export interface AudioDebug { ctx: AudioContext | null; mixer: Mixer | null; music: Music | null; shots: Shots | null; cars: Cars | null; cpuMs: number }

/** One person at the screen: what they drive, where they sit in the stereo picture and everything that is counted for them. */
class Seat {
  car = -1; pan = 0; streak = 0; streakT = 0; lockT = 0; lockHot = false; tickT = 0; tickN = 0; shieldWas = 0; gravWas = 0; blockT = 0; lapPending = 0; wallT = 9; near = 0; nearT = 0; last = false;
  constructor(readonly shield: Loop) {}
  reset(car: number, pan: number, grav: number) { this.car = car; this.pan = pan; this.streak = this.streakT = this.lockT = this.tickT = this.tickN = this.shieldWas = this.blockT = this.lapPending = this.near = this.nearT = 0; this.gravWas = grav; this.wallT = 9; this.lockHot = this.last = false; }
}

class Engine implements AudioEngine {
  readonly debug: AudioDebug = { ctx: null, mixer: null, music: null, shots: null, cars: null, cpuMs: 0 };
  private ctx: AudioContext | null = null; private mix!: Mixer; private mus!: Music; private sh!: Shots; private cars!: Cars;
  private up = false; private opening: Promise<void> | null = null;
  private race: RaceState | null = null; private cue: string | null = null; private vol: [number, number, number] = [0.8, 0.7, 0.9]; private paused = false; private intensity = 0.5;
  private rain!: Loop; private sea!: Loop; private space!: Loop; private wind!: Loop; private missile!: Loop; private comet!: Loop;
  private seats: Seat[] = []; private people = 0; private carOf: number[] = []; private wrongT = -1; private lastLap = false; private quietT = 0; private amb = 0;

  // ── lifecycle ──
  unlock(): Promise<void> {
    if (this.opening) { if (this.ctx?.state === 'suspended' && !document.hidden) void this.ctx.resume(); return this.opening; }
    return this.opening = this.open().catch((e) => { this.opening = null; throw e; });
  }
  private async open() {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    // resume() has to be reached synchronously from the gesture
    const ctx = this.ctx = this.ctx ?? new AC({ sampleRate: 48000, latencyHint: 'interactive' });
    const awake = ctx.resume(), host = new DspHost(ctx); await host.load();
    this.mix = new Mixer(ctx, host); this.sh = new Shots(ctx, this.mix.shots, this.mix.ui); this.mus = new Music(ctx, this.mix); this.cars = new Cars(host, this.mix.engines, this.mix.foley);
    this.mus.untilGo = () => { const r = this.race; return r && r.mode !== 'attract' && (r.phase === 'intro' || r.phase === 'countdown') ? Math.max(0, -r.time) : null; };
    // a near miss has its own, better sound
    this.cars.onPass = (pan, gain, k) => { const q = this.seats[k]; if (q && q.nearT < NEAR_HOLD - 0.7) this.play(q, 'pass', { pan, gain: gain * 0.8 }); };
    this.rain = this.sh.loop('rain', this.mix.ambience); this.sea = this.sh.loop('sea', this.mix.ambience); this.space = this.sh.loop('space', this.mix.ambience); this.wind = this.sh.loop('wind', this.mix.ambience);
    this.seats = [new Seat(this.sh.loop('shieldloop')), new Seat(this.sh.loop('shieldloop'))]; this.seat(); this.cars.reset(Math.max(1, this.people)); this.missile = this.sh.loop('missileloop'); this.comet = this.sh.loop('cometloop');
    Object.assign(this.debug, { ctx, mixer: this.mix, music: this.mus, shots: this.sh, cars: this.cars });
    this.mix.volumes(...this.vol); this.mix.setPaused(this.paused);
    document.addEventListener('visibilitychange', () => { if (document.hidden) void ctx.suspend(); else void ctx.resume(); });
    await this.sh.load().then(() => { this.mus.latency = this.sh.offset; }, (e) => console.warn('sound effects:', e));
    this.up = true; this.mus.setIntensity(this.intensity);
    void this.mus.play(this.cue).then(() => this.mus.prefetch(Object.keys(CUES)));
    await awake;
  }

  setVolumes(master: number, music: number, sfx: number) { this.vol = [master, music, sfx]; if (this.up || this.mix) this.mix?.volumes(master, music, sfx); }
  setPaused(p: boolean) { if (this.paused === p) return; this.paused = p; this.mix?.setPaused(p); }
  music(cue: string | null) { this.cue = cue; if (this.up) void this.mus.play(cue); }
  setIntensity(v: number) { this.intensity = v; if (this.up) this.mus.setIntensity(v); }

  setRace(race: RaceState | null) {
    this.race = race; this.wrongT = -1; this.lastLap = false; this.quietT = 0; this.seat();
    if (!this.up) return;
    this.cars.reset(Math.max(1, this.people));
    // a restart keeps the cue but the final-lap version must not carry over
    if (race && race.mode !== 'attract' && this.mus.playing && this.mus.cue === Music.resolve(race.track.def.music)) void this.mus.play(null).then(() => this.mus.play(this.cue ?? race.track.def.music));
  }

  /** Who is playing? Nobody in attract mode, two in versus. */
  private seat() {
    const r = this.race, two = r?.mode === 'versus' && r.cars.length > 1; this.people = !r || r.mode === 'attract' ? 0 : two ? 2 : 1; this.carOf = [];
    this.seats.forEach((q, k) => { const car = k < this.people ? (k ? (r!.playerIndex === 1 ? 0 : 1) : r!.playerIndex) : -1; q.reset(car, two ? (k ? SEAT_PAN : -SEAT_PAN) : 0, car < 0 ? 0 : r!.cars[car].gravLock); if (car >= 0) this.carOf.push(car); });
    if (this.sh) { this.sh.ears.length = 1; if (two) this.sh.ears.push({ x: 0, y: 0, z: 0, rx: 1, ry: 0, rz: 0, fx: 0, fy: 0, fz: -1 }); this.sh.seatPan = [this.seats[0]?.pan ?? 0, this.seats[1]?.pan ?? 0]; }
  }

  // ── events ──
  private get on() { return this.up && !this.paused && !!this.race; }
  /** The person driving this car, if any. */
  private mine(car: number): Seat | null { for (let k = 0; k < this.people; k++) if (this.seats[k].car === car) return this.seats[k]; return null; }
  /** A sound that belongs to one person: with two of them, on their side and a little lower. */
  private play(q: Seat, name: string, o: Shot = {}) { if (this.people > 1) { o.pan = q.pan + (o.pan ?? 0) * 0.4; o.gain = (o.gain ?? 1) * 0.82; } this.sh.play(name, o); }
  /** Blows and ducks hit both people, so with two they are gentler. */
  private blow(v: number) { this.mix.concuss(this.people > 1 ? v * 0.45 : v); }
  private far(name: string, car: number, gain: number) { const c = this.race!.cars[car]; if (c) this.sh.at(name, c.pos, gain * 0.6, { prio: 0 }); }     // the field is scenery: it must not sit on the music

  bind(bus: EventBus) {
    const on: EventBus['on'] = (k, fn) => bus.on(k, (e) => { if (this.on) fn(e); });
    const ui = (k: 'uiMove' | 'uiSelect' | 'uiBack' | 'uiDenied', name: string) => bus.on(k, () => { if (this.up) this.sh.play(name, { ui: true, prio: 2 }); });
    ui('uiMove', 'uimove'); ui('uiSelect', 'uiselect'); ui('uiBack', 'uiback'); ui('uiDenied', 'uidenied');

    on('countdown', (e) => { this.mix.duck(0.55, 0.22, 0.4); this.sh.play('count', { prio: 3, gain: 0.85 + 0.05 * (3 - e.n) }); });
    on('go', () => { void this.mus.go(); this.mus.push(0.4); this.sh.play('go', { prio: 4 }); this.mix.duck(0.75, 0.15, 0.5); this.quietT = 3; });
    on('lap', (e) => { const q = this.mine(e.car); if (q) q.lapPending = e.best && e.lap > 1 ? 2 : 1; });
    on('finalLap', (e) => {
      const q = this.mine(e.car); if (!q || q.last) return; q.last = true;
      if (this.lastLap) { q.lapPending = 2; return; }     // the other one is already on it: the music has moved, a chime will do
      this.lastLap = true; q.lapPending = 0;
      // the sting is written to land one second in; the music returns there, a semitone higher
      this.sh.play('final', { prio: 5, st: 1 }); this.mix.duck(0.22, 0.86, 0.12); this.blow(0.55); void this.mus.finalLap(1.0);
    });
    on('finish', (e) => {
      const q = this.mine(e.car); if (!q) return; q.lapPending = 0; const two = this.people > 1;
      this.play(q, 'finish', { prio: 5, gain: two || e.rank <= 3 ? 1 : 0.8 }); if (e.rank > 3 && !two) this.blow(0.5); this.mix.duck(two ? 0.5 : 0.3, two ? 1.6 : 3.2, 1.6);
    });
    on('rank', (e) => { const q = this.mine(e.car); if (!q || this.quietT > 0 || this.race!.phase !== 'racing') return; const up = e.to < e.from; this.play(q, up ? 'rankup' : 'rankdown', { prio: 2, gain: up && e.to === 1 ? 1.1 : 0.75, st: up && e.to === 1 ? 5 : 0 }); });

    on('nearMiss', (e) => {
      const q = this.mine(e.car); if (!q) return;
      const c = this.race!.cars, sc = this.scale, i = Math.min(q.near, 9); q.near++; q.nearT = NEAR_HOLD;
      // the closer the shave, the harder the whip; every one in a row climbs a step of the key's pentatonic
      const d = this.sh.range(c[e.other].pos), side = clamp(this.sh.bearing(c[e.other].pos, d) * 2.5, -1, 1);
      this.play(q, 'nearmiss', { prio: 3, st: sc[i % 5] + 12 * Math.floor(i / 5), gain: 0.85 + 0.35 * clamp01(1 - e.gap), pan: side * 0.55 });
      this.mus.push(0.08 + 0.03 * i); if (i >= 3) this.play(q, 'sub', { gain: 0.3 });
    });
    on('driftStart', (e) => { const q = this.mine(e.car); if (q) this.play(q, 'driftstart', { gain: 0.72, pan: e.dir * 0.12 }); });
    on('driftTier', (e) => { const q = this.mine(e.car); if (q) { this.play(q, `tier${e.tier}`, { prio: 3, gain: 0.72 + 0.12 * (e.tier - 1) }); this.mus.push(0.05 * e.tier); } });
    on('boost', (e) => {
      const n = BOOST[e.kind]; if (!n) return; const q = this.mine(e.car);
      if (q) {
        this.play(q, n, { prio: 3 });
        const big = e.kind === 'surge' || e.kind === 'drift3' || e.kind === 'start'; this.mus.push(big ? 0.3 : 0.15);
        if (big) { this.play(q, 'sub', { prio: 2, gain: 0.7 }); this.mix.duck(0.72, 0.1, 0.35); }
      } else this.far(n, e.car, 0.75);
    });
    on('hop', (e) => { const q = this.mine(e.car); if (q) this.play(q, 'hop', { gain: 0.85, rate: 0.97 + Math.random() * 0.06 }); });
    on('jump', (e) => { const q = this.mine(e.car); if (q) this.play(q, 'hop', { gain: 0.8, rate: 0.72 }); });
    on('trick', (e) => { const q = this.mine(e.car); if (q) this.play(q, 'trick', { prio: 2, rate: 0.94 + 0.05 * e.id }); });
    on('land', (e) => {
      const q = this.mine(e.car);
      if (q) { if (e.force > 13) this.play(q, 'landhard', { prio: 2, gain: clamp(0.5 + e.force / 40, 0.6, 1.1) }); else this.play(q, 'land', { prio: 2, gain: clamp(0.3 + e.force / 16, 0.35, 1), rate: 1.06 - e.force * 0.006 }); } else this.far('land', e.car, clamp01(e.force / 18) * 0.7);
    });
    on('wall', (e) => {
      const q = this.mine(e.car);
      if (!q) { if (e.force > 3) this.sh.at('wall', e.pos, clamp01(e.force / 12) * 0.7, { prio: 0 }); return; }
      this.cars.wall(this.seats.indexOf(q), e.force); if (e.force > 4) q.near = 0;
      if (q.wallT > 0.16) this.play(q, 'wall', { prio: 2, gain: clamp(0.16 + e.force / 11, 0.2, 1.1), rate: 1.08 - clamp01(e.force / 14) * 0.2 + Math.random() * 0.05 });
      if (e.force > 9 && q.wallT > 0.16) this.mix.duck(0.7, 0.08, 0.4);
      q.wallT = 0;
    });
    on('bump', (e) => { const a = this.mine(e.a), b = this.mine(e.b), m = a || b, g = clamp(0.25 + e.force / 11, 0.25, 1.05); if (a) a.near = 0; if (b) b.near = 0; this.sh.at('bump', e.pos, m ? g * 1.2 : g * 0.6, { prio: m ? 2 : 0, rate: 0.95 + Math.random() * 0.1 }); });

    on('photon', (e) => {
      const q = this.mine(e.car); if (!q) return;
      if (e.total >= 10 && q.streak >= 0) { this.play(q, 'photonmax', { prio: 2 }); q.streak = -1; q.streakT = 1.5; return; }
      if (q.streakT <= 0 || q.streak < 0) q.streak = 0;
      const sc = this.scale, i = Math.min(q.streak, 11), st = sc[i % 5] + 12 * Math.floor(i / 5);
      this.play(q, st >= 9 ? 'photon' : 'photonlo', { st: st >= 9 ? st - 12 : st, gain: 0.9 }); q.streak++; q.streakT = 1.3;
    });
    on('itemBox', (e) => { const q = this.mine(e.car); if (q) { this.play(q, 'box', { prio: 2 }); q.tickT = 0.09; q.tickN = 0; } else this.far('box', e.car, 0.5); });
    on('itemReady', (e) => { const q = this.mine(e.car); if (q) this.play(q, 'ready', { prio: 3 }); });
    on('itemUse', (e) => {
      const n = e.item === 'missile' ? 'missile' : e.item === 'mine' ? 'mine' : e.item === 'aegis' ? 'shieldup' : e.item === 'emp' ? 'emp' : e.item === 'comet' ? 'comet' : ''; if (!n) return;
      const q = this.mine(e.car);
      if (q) { this.play(q, n, { prio: 4 }); if (n === 'emp' || n === 'comet') { this.mix.duck(0.35, 0.55, 0.9); this.mus.push(0.5); } else if (n === 'missile') this.mix.duck(0.7, 0.1, 0.4); }
      else if (n === 'emp' || n === 'comet') { const c = this.race!.cars[e.car]; this.sh.at(n, c.pos, 1.3, { prio: 2 }); } else this.far(n, e.car, 0.9);
    });
    on('hit', (e) => {
      const q = this.mine(e.car), by = this.mine(e.by);
      if (q) {
        if (e.blocked) { this.play(q, 'shieldblock', { prio: 4 }); q.blockT = 0.5; this.mix.duck(0.5, 0.15, 0.5); return; }
        q.near = 0; this.play(q, e.item === 'emp' ? 'emphit' : 'hit', { prio: 5 }); this.mix.duck(0.3, 0.35, 0.8); this.blow(e.item === 'emp' ? 0.7 : 1);
      } else this.sh.at(e.blocked ? 'shieldblock' : e.item === 'emp' ? 'emphit' : 'hit', e.pos, 0.8, { prio: 1 });
      if (by && by !== q && !e.blocked) this.play(by, 'rankup', { prio: 2, st: 7, gain: 0.9, delay: 0.12 });    // your shot landed
    });
    on('explode', (e) => { this.sh.at('explode', e.pos, 1.15, { prio: 3 }); if (this.sh.range(e.pos) < 40) this.mix.duck(0.45, 0.2, 0.7); });
    on('respawn', (e) => { const q = this.mine(e.car); if (q) { q.near = 0; this.play(q, 'respawn', { prio: 3 }); } });
    on('wrongWay', (e) => { this.wrongT = e.on ? 0 : -1; });
  }

  private get scale() { return this.mus.meta.minor ? MINOR : MAJOR; }

  // ── frame ──
  update(dt: number, cam: THREE.Camera) {
    if (!this.up) return;
    const t0 = performance.now(), sh = this.sh, m = cam.matrixWorld.elements, L = sh.ears[0], race = this.race;
    dt = Math.min(dt, 0.1);
    L.rx = m[0]; L.ry = m[1]; L.rz = m[2]; L.fx = -m[8]; L.fy = -m[9]; L.fz = -m[10]; L.x = m[12]; L.y = m[13]; L.z = m[14];
    if (this.people > 1 && race) this.follow(sh.ears[1], race.cars[this.seats[1].car]);
    this.mix.update(dt); this.mus.update(dt); sh.shift = this.mus.keyShift;
    if (!race || !this.people) { this.cars.silence(); this.ambience(dt, null, 0); for (const q of this.seats) q.shield.set(0); this.missile.set(0); this.comet.set(0); this.mix.tunnel(0); }
    else if (!this.paused) this.drive(dt, race);
    this.debug.cpuMs += (performance.now() - t0 - this.debug.cpuMs) * 0.05;
  }

  /** The app hands over one camera; the second player listens from a chase position behind their car. */
  private follow(L: Ear, c: VehicleState) {
    const q = c.quat, v = c.vel, V = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
    if (V > 3) { L.fx = v.x / V; L.fy = v.y / V; L.fz = v.z / V; }
    const ux = 2 * (q.x * q.y - q.w * q.z), uy = 1 - 2 * (q.x * q.x + q.z * q.z), uz = 2 * (q.y * q.z + q.w * q.x);
    L.rx = L.fy * uz - L.fz * uy; L.ry = L.fz * ux - L.fx * uz; L.rz = L.fx * uy - L.fy * ux;
    L.x = c.pos.x - L.fx * 6 + ux * 2; L.y = c.pos.y - L.fy * 6 + uy * 2; L.z = c.pos.z - L.fz * 6 + uz * 2;
  }

  /** Everything that is timed or counted for one person. */
  private person(q: Seat, p: VehicleState, dt: number) {
    q.streakT -= dt; q.blockT -= dt; q.wallT += dt; if ((q.nearT -= dt) <= 0) q.near = 0;
    if (q.lapPending) { this.play(q, q.lapPending === 2 ? 'lapbest' : 'lap', { prio: 3 }); q.lapPending = 0; this.mix.duck(0.7, 0.2, 0.6); }

    // incoming missile: beeps close up, then a solid tone
    if (p.threat > 0 && p.respawnTime <= 0) {
      q.lockT -= dt;
      if (p.threat < 0.42) { if (!q.lockHot) { q.lockHot = true; this.play(q, 'locksolid', { prio: 4, gain: 1.1 }); } } else { q.lockHot = false; if (q.lockT <= 0) { q.lockT = clamp(p.threat * 0.17, 0.085, 0.5); this.play(q, 'lock', { prio: 4, gain: 0.95, rate: 1 + 0.12 * clamp01(1 - p.threat / 3) }); } }
    } else { q.lockT = 0; q.lockHot = false; }

    // roulette: a mallet walking the scale, slowing as it settles
    if (p.itemRoll > 0) {
      q.tickT -= dt;
      if (q.tickT <= 0) { const u = 1 - clamp01(p.itemRoll / 1.35), sc = this.scale, k = (q.tickN * 3) % 7; q.tickN++; q.tickT = 0.052 + 0.13 * u * u; this.play(q, 'tick', { st: sc[k % 5] + (k > 4 ? 12 : 0), gain: 0.5 + 0.25 * u, pan: q.tickN & 1 ? 0.25 : -0.25 }); }
    }

    // shield: glassy hum, flickering out in its last second and a half
    const s = p.shieldTime; q.shield.set(s > 0 ? (s < 1.5 && Math.sin(s * 26) < 0 ? 0.25 : 0.9) : 0, q.pan, 20000, semis(this.sh.shift), dt);
    if (q.shieldWas > 0 && s <= 0 && q.blockT <= 0) this.play(q, 'shielddown', { prio: 2 }); q.shieldWas = s;

    // grav-lock: the clunk lands as the rotors finish folding
    if (q.gravWas < 0.08 && p.gravLock >= 0.08) this.play(q, 'gravon', { prio: 2, gain: 0.8 }); else if (q.gravWas > 0.9 && p.gravLock <= 0.9) this.play(q, 'gravoff', { prio: 2, gain: 0.8 }); q.gravWas = p.gravLock;
  }

  private drive(dt: number, race: RaceState) {
    const sh = this.sh, id = race.track.def.id, two = this.people > 1;
    this.quietT -= dt;
    // charge tone sits on the root of the key, somewhere between E3 and D#4
    this.cars.update(dt, race, this.carOf, sh.ears, 164.81 * semis(((this.mus.meta.root + 8) % 12) + (this.mus.lifted ? 1 : 0)), id.startsWith('shinkai'));
    this.mix.tunnel(this.cars.tunnel);
    let lap = 0; for (let k = 0; k < this.people; k++) { const p = race.cars[this.seats[k].car]; if (p.lap > lap) lap = p.lap; this.person(this.seats[k], p, dt); }
    if (race.laps > 1 && lap === race.laps - 1 && race.time > 8) this.mus.prepareLift();

    if (this.wrongT >= 0) { if (this.wrongT === 0 || this.wrongT > 1.7) { sh.play('wrong', { prio: 3 }); this.wrongT = 0; } this.wrongT += dt; }

    // nearest live missile and nearest comet as moving sources
    let bd = 90, bp = 0;
    for (let i = 0; i < race.missiles.length; i++) { const q = race.missiles[i]; if (!q.alive) continue; const d = sh.range(q.pos); if (d < bd) { bd = d; bp = sh.bearing(q.pos, d) * (two ? 0.4 : 0.8) + sh.seatPan[sh.who]; } }
    this.missile.set(bd < 90 ? 0.9 / (1 + (bd / 12) ** 1.4) : 0, bp, 14000 / (1 + bd / 30), 1, dt);
    let cg = 0, cp = 0;
    for (let i = 0; i < race.cars.length; i++) {
      const c = race.cars[i]; if (c.cometTime <= 0) continue; const q = this.mine(i);
      if (q) { cg = 0.75 * Math.min(1, c.cometTime * 2); cp = q.pan; break; }
      const d = sh.range(c.pos), g = 0.8 / (1 + (d / 16) ** 1.4); if (d < 150 && g > cg) { cg = g; cp = sh.bearing(c.pos, d) * (two ? 0.4 : 0.8) + sh.seatPan[sh.who]; }
    }
    this.comet.set(cg, cp, 20000, 1, dt);
    this.ambience(dt, id, this.cars.tunnel);
  }

  private ambience(dt: number, id: string | null, tunnel: number) {
    this.amb += ((id ? 1 : 0) - this.amb) * ease(dt, 0.4);
    const open = 1 - tunnel, k = this.amb;
    this.rain.set(id?.startsWith('shinkai') ? k * (0.19 + 0.56 * open) : 0, 0, 1200 + 16000 * open * open, 1, dt);
    this.sea.set(id?.startsWith('meridian') ? k * open * (1 - 0.6 * clamp01(this.cars.speed)) : 0, 0, 20000, 1, dt);
    this.space.set(id?.startsWith('perihelion') ? k * 0.8 : 0, 0, 20000, 1, dt);
    // the cave keeps a hollow draught; at speed the car's own wind takes over
    this.wind.set(id?.startsWith('boreal') ? k * (0.45 + 0.55 * open) * (1 - 0.35 * clamp01(this.cars.speed)) : 0, 0, 700 + 14000 * open * open, 1 - 0.12 * tunnel, dt);
  }
}

export function createAudio(): AudioEngine { return new Engine(); }
/** Same engine, with its internals exposed for the preview page. */
export function createDebugAudio(): AudioEngine & { debug: AudioDebug } { return new Engine(); }
