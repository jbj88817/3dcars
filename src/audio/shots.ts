/** One-shots and small loops from the sprite: pooled channels, voice limiting, key-aware pitch. */
import type * as THREE from 'three';
import { SPRITE, SPRITE_FILE, SPRITE_SYNC } from './manifest.gen';
import type { Ear } from './cars';
import { assetUrl, clamp, Knob, semis } from './util';

export interface Shot { gain?: number; pan?: number; rate?: number; delay?: number; ui?: boolean; prio?: number; /** semitones on top of the key */ st?: number; lp?: number }
interface Voice { g: GainNode; p: StereoPannerNode; f: BiquadFilterNode; src: AudioBufferSourceNode | null; name: string; prio: number; end: number; t: number; bus: AudioNode | null }

/** Shortest time between two starts of the same sound, seconds. */
const GAP: Record<string, number> = { wall: 0.1, bump: 0.11, land: 0.08, hop: 0.06, photon: 0.025, photonlo: 0.025, tick: 0.03, uimove: 0.03, rankup: 0.35, rankdown: 0.35, explode: 0.05, pass: 0.3, nearmiss: 0.2 };
const VARIANTS: Record<string, number> = { hop: 2, land: 2, wall: 3, bump: 2, driftstart: 2, pass: 2 };
const MAX = 26, SAME = 4;

export class Shots {
  buffer: AudioBuffer | null = null;
  shift = 0;                       // semitones from C to the current key
  offset = 0;                      // codec delay in seconds
  private v: Voice[] = [];
  private last: Record<string, number> = {}; private rr: Record<string, number> = {};
  private loops: Loop[] = [];
  /** One per person at the screen; positioned sounds are heard from the nearest. */
  ears: Ear[] = [{ x: 0, y: 0, z: 0, rx: 1, ry: 0, rz: 0, fx: 0, fy: 0, fz: -1 }];
  /** Stereo place of each ear. */
  seatPan = [0, 0];

  constructor(private ctx: AudioContext, private world: AudioNode, private ui: AudioNode) {
    for (let i = 0; i < MAX + 6; i++) {
      const g = ctx.createGain(), p = ctx.createStereoPanner(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = 0.4;
      f.connect(g).connect(p); this.v.push({ g, p, f, src: null, name: '', prio: 0, end: 0, t: 0, bus: null });
    }
  }

  async load() {
    const r = await fetch(assetUrl(SPRITE_FILE)); if (!r.ok) throw new Error(`sprite ${r.status}`);
    const b = await this.ctx.decodeAudioData(await r.arrayBuffer());
    // find the sync click: decoders differ in how much codec delay they leave in
    const d = b.getChannelData(0), n = Math.floor(0.14 * b.sampleRate); let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i]));
    let i = 0; while (i < n && Math.abs(d[i]) < pk * 0.5) i++;
    this.offset = pk > 0.2 && i < n ? i / b.sampleRate - SPRITE_SYNC : 0;
    this.buffer = b;
  }

  play(name: string, o: Shot = {}): void {
    const b = this.buffer; if (!b) return;
    const now = this.ctx.currentTime, gap = GAP[name] ?? 0.04;
    if (!o.delay && now - (this.last[name] ?? -9) < gap) return;
    const gain = o.gain ?? 1; if (gain < 0.012) return;
    this.last[name] = now;
    let key = name; const nv = VARIANTS[name];
    if (nv) { const k = this.rr[name] = ((this.rr[name] ?? 0) + 1) % nv; key = name + (k + 1); }
    const m = SPRITE[key]; if (!m) return;
    const v = this.grab(name, o.prio ?? 1, now); if (!v) return;
    const rate = (o.rate ?? 1) * (m.k ? semis(this.shift + (o.st ?? 0)) : semis(o.st ?? 0));
    const src = this.ctx.createBufferSource(), at = now + (o.delay ?? 0);
    src.buffer = b; src.playbackRate.value = rate; src.connect(v.f);
    v.g.gain.cancelScheduledValues(0); v.g.gain.setValueAtTime(gain, now); v.p.pan.value = clamp(o.pan ?? 0, -1, 1); v.f.frequency.value = o.lp ?? 20000;
    const bus = o.ui ? this.ui : this.world; if (v.bus !== bus) { v.p.disconnect(); v.p.connect(bus); v.bus = bus; }
    src.start(at, m.t + this.offset, m.d);
    v.src = src; v.name = name; v.prio = o.prio ?? 1; v.t = now; v.end = at + m.d / rate;
    src.onended = () => { if (v.src === src) v.src = null; src.disconnect(); };
  }

  /** Free channel, or the least important old one. The victim fades in 8 ms on its own channel. */
  private grab(name: string, prio: number, now: number): Voice | null {
    let free: Voice | null = null, busy = 0, same = 0, oldSame: Voice | null = null, worst: Voice | null = null;
    for (const v of this.v) {
      if (!v.src) { free ??= v; continue; }
      if (v.prio < 0) continue;
      busy++;
      if (v.name === name) { same++; if (!oldSame || v.t < oldSame.t) oldSame = v; }
      if (!worst || v.prio < worst.prio || (v.prio === worst.prio && v.end < worst.end)) worst = v;
    }
    if (same >= SAME && oldSame) this.kill(oldSame, now);
    else if (busy >= MAX && worst) { if (worst.prio > prio) return null; this.kill(worst, now); }
    return free;
  }
  private kill(v: Voice, now: number) { v.prio = -1; v.g.gain.cancelScheduledValues(0); v.g.gain.setTargetAtTime(0, now, 0.006); try { v.src?.stop(now + 0.04); } catch { /* already ended */ } }
  cut(name: string) { const now = this.ctx.currentTime; for (const v of this.v) if (v.src && v.name === name) this.kill(v, now); }

  /** Distance from the nearest ear; `who` says which one. */
  who = 0;
  range(p: { x: number; y: number; z: number }) {
    let best = 1e9; this.who = 0;
    for (let k = 0; k < this.ears.length; k++) { const l = this.ears[k], x = p.x - l.x, y = p.y - l.y, z = p.z - l.z, d = Math.sqrt(x * x + y * y + z * z); if (d < best) { best = d; this.who = k; } }
    return best;
  }
  /** -1..1, where a point sits for the nearest ear. */
  bearing(p: { x: number; y: number; z: number }, d: number) { const l = this.ears[this.who]; return ((p.x - l.x) * l.rx + (p.y - l.y) * l.ry + (p.z - l.z) * l.rz) / Math.max(d, 1); }

  /** World-positioned one-shot, relative to the nearest listener. */
  at(name: string, p: THREE.Vector3, gain = 1, o: Shot = {}) {
    const d = this.range(p), side = this.bearing(p, d), two = this.ears.length > 1;
    if (d > 190) return;
    o.gain = gain / (1 + (d / 16) ** 1.35); o.pan = clamp(side * Math.min(1, d / 5), -1, 1) * (two ? 0.4 : 0.85) + this.seatPan[this.who];
    o.lp = 20000 / (1 + (d / 38) ** 1.3); this.play(name, o);
  }

  loop(name: string, bus: AudioNode = this.world) { const l = new Loop(this.ctx, this, name, bus); this.loops.push(l); return l; }
}

/** A sprite loop that starts on first use and then only changes level. */
export class Loop {
  private src: AudioBufferSourceNode | null = null; private g: GainNode; private p: StereoPannerNode; private f: BiquadFilterNode; private kg: Knob; private kp: Knob; private kf: Knob; private quiet = 0;
  constructor(private ctx: AudioContext, private bank: Shots, private name: string, bus: AudioNode) {
    this.g = ctx.createGain(); this.g.gain.value = 0; this.p = ctx.createStereoPanner(); this.f = ctx.createBiquadFilter(); this.f.type = 'lowpass'; this.f.frequency.value = 20000;
    this.f.connect(this.g).connect(this.p).connect(bus); this.kg = new Knob(this.g.gain, ctx, 0.05); this.kp = new Knob(this.p.pan, ctx, 0.04, 0.01); this.kf = new Knob(this.f.frequency, ctx, 0.1, 0.02);
  }
  set(gain: number, pan = 0, lp = 20000, rate = 1, dt = 0.016) {
    if (gain > 0.003) {
      this.quiet = 0;
      if (!this.src && this.bank.buffer) {
        const m = SPRITE[this.name], s = this.ctx.createBufferSource(), o = this.bank.offset;
        s.buffer = this.bank.buffer; s.loop = true; s.loopStart = m.t + o; s.loopEnd = m.t + m.d + o; s.connect(this.f); s.start(0, m.t + o + Math.random() * m.d * 0.8); this.src = s;
      }
      if (this.src) this.src.playbackRate.value = rate;
    } else if (this.src && (this.quiet += dt) > 1.5) { this.src.stop(); this.src.disconnect(); this.src = null; }
    this.kg.set(gain); this.kp.set(pan); this.kf.set(lp);
  }
}
