/** AFTERGLOW GP audio. Music and one-shots are rendered offline by tools/audio; engines and foley run live on the audio thread. */
import type * as THREE from 'three';
import type { AudioEngine, BoostKind, EventBus, RaceState } from '../core/types';
import { Cars } from './cars';
import { DspHost } from './host';
import { CUES } from './manifest.gen';
import { Mixer } from './mixer';
import { Music } from './music';
import { Shots, type Loop } from './shots';
import { clamp, clamp01, ease, semis } from './util';

const MAJOR = [0, 2, 4, 7, 9], MINOR = [0, 3, 5, 7, 10];
const BOOST: Record<BoostKind, string> = { pad: 'boostpad', drift1: 'release1', drift2: 'release2', drift3: 'release3', surge: 'boostsurge', slip: 'boostslip', trick: 'trickland', start: 'booststart', comet: '' };

/** Extra handles for the preview page and the measuring tools. */
export interface AudioDebug { ctx: AudioContext | null; mixer: Mixer | null; music: Music | null; shots: Shots | null; cars: Cars | null; cpuMs: number }

class Engine implements AudioEngine {
  readonly debug: AudioDebug = { ctx: null, mixer: null, music: null, shots: null, cars: null, cpuMs: 0 };
  private ctx: AudioContext | null = null; private mix!: Mixer; private mus!: Music; private sh!: Shots; private cars!: Cars;
  private up = false; private opening: Promise<void> | null = null;
  private race: RaceState | null = null; private cue: string | null = null; private vol: [number, number, number] = [0.8, 0.7, 0.9]; private paused = false; private intensity = 0.5;
  private rain!: Loop; private sea!: Loop; private space!: Loop; private wind!: Loop; private shield!: Loop; private missile!: Loop; private comet!: Loop;
  private streak = 0; private streakT = 0; private lockT = 0; private lockHot = false; private tickT = 0; private tickN = 0; private shieldWas = 0; private gravWas = 0; private blockT = 0; private wrongT = -1; private lapPending = 0; private lastLap = false; private quietT = 0; private amb = 0; private wallT = 9;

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
    this.cars.onPass = (pan, gain) => this.sh.play('pass', { pan, gain: gain * 0.8 });
    this.rain = this.sh.loop('rain', this.mix.ambience); this.sea = this.sh.loop('sea', this.mix.ambience); this.space = this.sh.loop('space', this.mix.ambience); this.wind = this.sh.loop('wind', this.mix.ambience);
    this.shield = this.sh.loop('shieldloop'); this.missile = this.sh.loop('missileloop'); this.comet = this.sh.loop('cometloop');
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
    this.race = race; this.streak = 0; this.lockT = 0; this.lockHot = false; this.tickT = 0; this.shieldWas = 0; this.gravWas = race ? race.cars[race.playerIndex].gravLock : 0; this.wrongT = -1; this.lapPending = 0; this.lastLap = false; this.quietT = 0; this.wallT = 9;
    if (!this.up) return;
    this.cars.reset();
    // a restart keeps the cue but the final-lap version must not carry over
    if (race && race.mode !== 'attract' && this.mus.playing && this.mus.cue === Music.resolve(race.track.def.music)) void this.mus.play(null).then(() => this.mus.play(this.cue ?? race.track.def.music));
  }

  // ── events ──
  private get on() { return this.up && !this.paused && !!this.race; }
  /** 1 = the player, 0 = somebody else. */
  private mine(car: number) { return !!this.race && this.race.mode !== 'attract' && car === this.race.playerIndex; }
  private far(name: string, car: number, gain: number) { const c = this.race!.cars[car]; if (c) this.sh.at(name, c.pos, gain, { prio: 0 }); }

  bind(bus: EventBus) {
    const on: EventBus['on'] = (k, fn) => bus.on(k, (e) => { if (this.on) fn(e); });
    const ui = (k: 'uiMove' | 'uiSelect' | 'uiBack' | 'uiDenied', name: string) => bus.on(k, () => { if (this.up) this.sh.play(name, { ui: true, prio: 2 }); });
    ui('uiMove', 'uimove'); ui('uiSelect', 'uiselect'); ui('uiBack', 'uiback'); ui('uiDenied', 'uidenied');

    on('countdown', (e) => { this.mix.duck(0.55, 0.22, 0.4); this.sh.play('count', { prio: 3, gain: 0.85 + 0.05 * (3 - e.n) }); });
    on('go', () => { void this.mus.go(); this.mus.push(0.4); this.sh.play('go', { prio: 4 }); this.mix.duck(0.75, 0.15, 0.5); this.quietT = 3; });
    on('lap', (e) => { if (this.mine(e.car)) this.lapPending = e.best && e.lap > 1 ? 2 : 1; });
    on('finalLap', (e) => {
      if (!this.mine(e.car) || this.lastLap) return;
      this.lastLap = true; this.lapPending = 0;
      // the sting is written to land one second in; the music returns there, a semitone higher
      this.sh.play('final', { prio: 5, st: 1 }); this.mix.duck(0.22, 0.86, 0.12); this.mix.concuss(0.55); void this.mus.finalLap(1.0);
    });
    on('finish', (e) => { if (!this.mine(e.car)) return; this.lapPending = 0; this.sh.play('finish', { prio: 5, gain: e.rank <= 3 ? 1 : 0.8 }); if (e.rank > 3) this.mix.concuss(0.5); this.mix.duck(0.3, 3.2, 1.6); });
    on('rank', (e) => { if (!this.mine(e.car) || this.quietT > 0 || this.race!.phase !== 'racing') return; const gain_ = e.to < e.from; this.sh.play(gain_ ? 'rankup' : 'rankdown', { prio: 2, gain: gain_ && e.to === 1 ? 1.25 : 1, st: gain_ && e.to === 1 ? 5 : 0 }); });

    on('driftStart', (e) => { if (this.mine(e.car)) this.sh.play('driftstart', { gain: 0.9, pan: e.dir * 0.12 }); });
    on('driftTier', (e) => { if (this.mine(e.car)) { this.sh.play(`tier${e.tier}`, { prio: 3 }); this.mus.push(0.05 * e.tier); } });
    on('boost', (e) => {
      const n = BOOST[e.kind]; if (!n) return;
      if (this.mine(e.car)) {
        this.sh.play(n, { prio: 3 });
        const big = e.kind === 'surge' || e.kind === 'drift3' || e.kind === 'start'; this.mus.push(big ? 0.3 : 0.15);
        if (big) { this.sh.play('sub', { prio: 2, gain: 0.7 }); this.mix.duck(0.6, 0.12, 0.45); }
      } else this.far(n, e.car, 0.75);
    });
    on('hop', (e) => { if (this.mine(e.car)) this.sh.play('hop', { rate: 0.97 + Math.random() * 0.06 }); });
    on('jump', (e) => { if (this.mine(e.car)) this.sh.play('hop', { gain: 0.8, rate: 0.72 }); });
    on('trick', (e) => { if (this.mine(e.car)) this.sh.play('trick', { prio: 2, rate: 0.94 + 0.05 * e.id }); });
    on('land', (e) => {
      if (this.mine(e.car)) { if (e.force > 13) this.sh.play('landhard', { prio: 2, gain: clamp(0.5 + e.force / 40, 0.6, 1.1) }); else this.sh.play('land', { prio: 2, gain: clamp(0.3 + e.force / 16, 0.35, 1), rate: 1.06 - e.force * 0.006 }); } else this.far('land', e.car, clamp01(e.force / 18) * 0.7);
    });
    on('wall', (e) => {
      if (!this.mine(e.car)) { if (e.force > 3) this.sh.at('wall', e.pos, clamp01(e.force / 12) * 0.7, { prio: 0 }); return; }
      this.cars.wall(e.force);
      if (this.wallT > 0.16) this.sh.play('wall', { prio: 2, gain: clamp(0.16 + e.force / 11, 0.2, 1.1), rate: 1.08 - clamp01(e.force / 14) * 0.2 + Math.random() * 0.05 });
      if (e.force > 9 && this.wallT > 0.16) this.mix.duck(0.7, 0.08, 0.4);
      this.wallT = 0;
    });
    on('bump', (e) => { const m = this.mine(e.a) || this.mine(e.b), g = clamp(0.25 + e.force / 11, 0.25, 1.05), o = { prio: m ? 2 : 0, rate: 0.95 + Math.random() * 0.1 }; this.sh.at('bump', e.pos, m ? g * 1.2 : g * 0.6, o); });

    on('photon', (e) => {
      if (!this.mine(e.car)) return;
      if (e.total >= 10 && this.streak >= 0) { this.sh.play('photonmax', { prio: 2 }); this.streak = -1; this.streakT = 1.5; return; }
      if (this.streakT <= 0 || this.streak < 0) this.streak = 0;
      const sc = this.mus.meta.minor ? MINOR : MAJOR, i = Math.min(this.streak, 11), st = sc[i % 5] + 12 * Math.floor(i / 5);
      this.sh.play(st >= 9 ? 'photon' : 'photonlo', { st: st >= 9 ? st - 12 : st, gain: 0.9 }); this.streak++; this.streakT = 1.3;
    });
    on('itemBox', (e) => { if (this.mine(e.car)) { this.sh.play('box', { prio: 2 }); this.tickT = 0.09; this.tickN = 0; } else this.far('box', e.car, 0.5); });
    on('itemReady', (e) => { if (this.mine(e.car)) this.sh.play('ready', { prio: 3 }); });
    on('itemUse', (e) => {
      const n = e.item === 'missile' ? 'missile' : e.item === 'mine' ? 'mine' : e.item === 'aegis' ? 'shieldup' : e.item === 'emp' ? 'emp' : e.item === 'comet' ? 'comet' : ''; if (!n) return;
      if (this.mine(e.car)) { this.sh.play(n, { prio: 4 }); if (n === 'emp' || n === 'comet') { this.mix.duck(0.35, 0.55, 0.9); this.mus.push(0.5); } else if (n === 'missile') this.mix.duck(0.7, 0.1, 0.4); }
      else if (n === 'emp' || n === 'comet') { const c = this.race!.cars[e.car]; this.sh.at(n, c.pos, 1.3, { prio: 2 }); } else this.far(n, e.car, 0.9);
    });
    on('hit', (e) => {
      if (this.mine(e.car)) {
        if (e.blocked) { this.sh.play('shieldblock', { prio: 4 }); this.blockT = 0.5; this.mix.duck(0.5, 0.15, 0.5); return; }
        this.sh.play(e.item === 'emp' ? 'emphit' : 'hit', { prio: 5 }); this.mix.duck(0.3, 0.35, 0.8); this.mix.concuss(e.item === 'emp' ? 0.7 : 1);
      } else {
        if (this.mine(e.by) && !e.blocked) this.sh.play('rankup', { prio: 2, st: 7, gain: 0.9, delay: 0.12 });    // your shot landed
        this.sh.at(e.blocked ? 'shieldblock' : e.item === 'emp' ? 'emphit' : 'hit', e.pos, 0.8, { prio: 1 });
      }
    });
    on('explode', (e) => { this.sh.at('explode', e.pos, 1.15, { prio: 3 }); const l = this.sh.listener, d = Math.hypot(e.pos.x - l.x, e.pos.y - l.y, e.pos.z - l.z); if (d < 40) this.mix.duck(0.45, 0.2, 0.7); });
    on('respawn', (e) => { if (this.mine(e.car)) this.sh.play('respawn', { prio: 3 }); });
    on('wrongWay', (e) => { this.wrongT = e.on ? 0 : -1; });
  }

  // ── frame ──
  update(dt: number, cam: THREE.Camera) {
    if (!this.up) return;
    const t0 = performance.now(), sh = this.sh, m = cam.matrixWorld.elements, L = sh.listener, race = this.race;
    dt = Math.min(dt, 0.1);
    L.rx = m[0]; L.ry = m[1]; L.rz = m[2]; L.fx = -m[8]; L.fy = -m[9]; L.fz = -m[10]; L.x = m[12]; L.y = m[13]; L.z = m[14];
    this.mix.update(dt); this.mus.update(dt); sh.shift = this.mus.keyShift;
    if (!race || race.mode === 'attract') { this.cars.silence(); this.ambience(dt, null, 0); this.shield.set(0); this.missile.set(0); this.comet.set(0); this.mix.tunnel(0); }
    else if (!this.paused) this.drive(dt, race);
    this.debug.cpuMs += (performance.now() - t0 - this.debug.cpuMs) * 0.05;
  }

  private drive(dt: number, race: RaceState) {
    const p = race.cars[race.playerIndex], sh = this.sh, id = race.track.def.id;
    this.quietT -= dt; this.streakT -= dt; this.blockT -= dt; this.wallT += dt;
    // charge tone sits on the root of the key, somewhere between E3 and D#4
    this.cars.update(dt, race, sh.listener, 164.81 * semis(((this.mus.meta.root + 8) % 12) + (this.mus.lifted ? 1 : 0)), id.startsWith('shinkai'));
    this.mix.tunnel(this.cars.tunnel);
    if (race.laps > 1 && p.lap === race.laps - 1 && race.time > 8) this.mus.prepareLift();
    if (this.lapPending) { sh.play(this.lapPending === 2 ? 'lapbest' : 'lap', { prio: 3 }); this.lapPending = 0; this.mix.duck(0.7, 0.2, 0.6); }

    // incoming missile: beeps close up, then a solid tone
    if (p.threat > 0 && p.respawnTime <= 0) {
      this.lockT -= dt;
      if (p.threat < 0.42) { if (!this.lockHot) { this.lockHot = true; sh.play('locksolid', { prio: 4, gain: 1.1 }); } } else { this.lockHot = false; if (this.lockT <= 0) { this.lockT = clamp(p.threat * 0.17, 0.085, 0.5); sh.play('lock', { prio: 4, gain: 0.95, rate: 1 + 0.12 * clamp01(1 - p.threat / 3) }); } }
    } else { this.lockT = 0; this.lockHot = false; }

    // roulette: a mallet walking the scale, slowing as it settles
    if (p.itemRoll > 0) {
      this.tickT -= dt;
      if (this.tickT <= 0) { const u = 1 - clamp01(p.itemRoll / 1.35), sc = this.mus.meta.minor ? MINOR : MAJOR, k = (this.tickN * 3) % 7; this.tickN++; this.tickT = 0.052 + 0.13 * u * u; sh.play('tick', { st: sc[k % 5] + (k > 4 ? 12 : 0), gain: 0.75 + 0.25 * u, pan: this.tickN & 1 ? 0.25 : -0.25 }); }
    }

    // shield: glassy hum, flickering out in its last second and a half
    const s = p.shieldTime; this.shield.set(s > 0 ? (s < 1.5 && Math.sin(s * 26) < 0 ? 0.25 : 0.9) : 0, 0, 20000, semis(sh.shift), dt);
    if (this.shieldWas > 0 && s <= 0 && this.blockT <= 0) sh.play('shielddown', { prio: 2 }); this.shieldWas = s;

    // grav-lock: the clunk lands as the rotors finish folding
    if (this.gravWas < 0.08 && p.gravLock >= 0.08) sh.play('gravon', { prio: 2 }); else if (this.gravWas > 0.9 && p.gravLock <= 0.9) sh.play('gravoff', { prio: 2 }); this.gravWas = p.gravLock;

    if (this.wrongT >= 0) { if (this.wrongT === 0 || this.wrongT > 1.7) { sh.play('wrong', { prio: 3 }); this.wrongT = 0; } this.wrongT += dt; }

    // nearest live missile and nearest comet as moving sources
    const l = sh.listener; let bd = 90, bp = 0;
    for (let i = 0; i < race.missiles.length; i++) { const q = race.missiles[i]; if (!q.alive) continue; const x = q.pos.x - l.x, y = q.pos.y - l.y, z = q.pos.z - l.z, d = Math.sqrt(x * x + y * y + z * z); if (d < bd) { bd = d; bp = (x * l.rx + y * l.ry + z * l.rz) / Math.max(1, d); } }
    this.missile.set(bd < 90 ? 0.9 / (1 + (bd / 12) ** 1.4) : 0, bp * 0.8, 14000 / (1 + bd / 30), 1, dt);
    let cg = 0, cp = 0;
    for (let i = 0; i < race.cars.length; i++) { const c = race.cars[i]; if (c.cometTime <= 0) continue; if (i === race.playerIndex) { cg = 0.75 * Math.min(1, c.cometTime * 2); cp = 0; break; } const x = c.pos.x - l.x, y = c.pos.y - l.y, z = c.pos.z - l.z, d = Math.sqrt(x * x + y * y + z * z), g = 0.8 / (1 + (d / 16) ** 1.4); if (d < 150 && g > cg) { cg = g; cp = (x * l.rx + y * l.ry + z * l.rz) / Math.max(1, d); } }
    this.comet.set(cg, cp * 0.8, 20000, 1, dt);
    this.ambience(dt, id, this.cars.tunnel);
  }

  private ambience(dt: number, id: string | null, tunnel: number) {
    this.amb += ((id ? 1 : 0) - this.amb) * ease(dt, 0.4);
    const open = 1 - tunnel, k = this.amb;
    this.rain.set(id?.startsWith('shinkai') ? k * (0.25 + 0.75 * open) : 0, 0, 1200 + 16000 * open * open, 1, dt);
    this.sea.set(id?.startsWith('meridian') ? k * open * (1 - 0.6 * clamp01(this.cars.speed)) : 0, 0, 20000, 1, dt);
    this.space.set(id?.startsWith('perihelion') ? k * 0.8 : 0, 0, 20000, 1, dt);
    // the cave keeps a hollow draught; at speed the car's own wind takes over
    this.wind.set(id?.startsWith('boreal') ? k * (0.45 + 0.55 * open) * (1 - 0.35 * clamp01(this.cars.speed)) : 0, 0, 700 + 14000 * open * open, 1 - 0.12 * tunnel, dt);
  }
}

export function createAudio(): AudioEngine { return new Engine(); }
/** Same engine, with its internals exposed for the preview page. */
export function createDebugAudio(): AudioEngine & { debug: AudioDebug } { return new Engine(); }
