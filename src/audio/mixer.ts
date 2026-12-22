/** The desk: buses, ducking, the tunnel, the pause blanket and the master limiter. */
import { DspHost } from './host';
import { clamp01, db, Knob } from './util';

export class Mixer {
  readonly music: GainNode;     // music enters here
  readonly engines: GainNode;   // player and rival engines
  readonly foley: GainNode;     // wind, road, tyres
  readonly shots: GainNode;     // world one-shots
  readonly ambience: GainNode;
  readonly ui: GainNode;        // never filtered by pause
  readonly master: GainNode;
  readonly out: GainNode;       // final node, useful for capture
  private duckG: GainNode; private musicVol: GainNode; private worldVol: GainNode; private uiVol: GainNode;
  private musicLp: BiquadFilterNode; private worldLp: BiquadFilterNode; private worldGate: GainNode; private tunnelSend: GainNode;
  private kDuck: Knob; private kMusicLp: Knob; private kWorldLp: Knob; private kWorldGate: Knob; private kTunnel: Knob; private kMusicPause: Knob; private musicPause: GainNode;
  private duckNow = 1; private duckHold = 0; private duckTo = 1; private duckRel = 0.5;
  private muffle = 0;
  readonly limit: AudioNode; readonly enginesOut: BiquadFilterNode;
  paused = false;

  constructor(readonly ctx: AudioContext, host: DspHost) {
    const g = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const lp = () => { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = 0.5; return f; };
    this.music = g(); this.duckG = g(); this.musicLp = lp(); this.musicPause = g(); this.musicVol = g();
    this.engines = g(); this.foley = g(); this.shots = g(); this.ambience = g(); this.ui = g();
    this.worldLp = lp(); this.worldGate = g(); this.worldVol = g(); this.uiVol = g();
    this.master = g(); this.out = g();
    this.music.connect(this.duckG).connect(this.musicLp).connect(this.musicPause).connect(this.musicVol).connect(this.master);
    const world = g();
    // room for the tune: the engines give way between about 900 Hz and 4 kHz, their growl below stays whole
    const dip = this.enginesOut = ctx.createBiquadFilter(); dip.type = 'peaking'; dip.frequency.value = 1900; dip.Q.value = 0.6; dip.gain.value = -4.5; this.engines.connect(dip);
    for (const b of [dip, this.foley, this.shots, this.ambience]) b.connect(world);
    world.connect(this.worldLp).connect(this.worldGate).connect(this.worldVol).connect(this.master);
    this.ui.connect(this.uiVol).connect(this.master);
    // tunnel: short, bright concrete tube on engines, foley and effects
    this.tunnelSend = g(0);
    const conv = ctx.createConvolver(); conv.buffer = tunnelIr(ctx);
    for (const b of [dip, this.foley, this.shots]) b.connect(this.tunnelSend);
    this.tunnelSend.connect(conv).connect(this.worldLp);
    // held on purpose: WebKit can collect a worklet node that nothing refers to
    this.limit = host.limiter(db(-1.5)); this.master.connect(this.limit).connect(this.out).connect(ctx.destination);
    this.kDuck = new Knob(this.duckG.gain, ctx, 0.03); this.kMusicLp = new Knob(this.musicLp.frequency, ctx, 0.09, 0.01); this.kMusicPause = new Knob(this.musicPause.gain, ctx, 0.12);
    this.kWorldLp = new Knob(this.worldLp.frequency, ctx, 0.08, 0.01); this.kWorldGate = new Knob(this.worldGate.gain, ctx, 0.09); this.kTunnel = new Knob(this.tunnelSend.gain, ctx, 0.12);
  }

  volumes(master: number, music: number, sfx: number) {
    // slider position to gain: gentle taper, real zero at zero
    const t = this.ctx.currentTime, c = (v: number) => clamp01(v) ** 1.2;
    this.master.gain.setTargetAtTime(c(master), t, 0.04);
    this.musicVol.gain.setTargetAtTime(c(music) * 1.45, t, 0.04);
    this.worldVol.gain.setTargetAtTime(c(sfx) * 1.25, t, 0.04);
    this.uiVol.gain.setTargetAtTime(c(sfx) * 1.25, t, 0.04);
  }

  /** Pull the music down for a moment. `to` is the gain while held. */
  duck(to: number, hold: number, release = 0.6) {
    if (to > this.duckTo && this.duckHold > 0) return;
    this.duckTo = to; this.duckHold = hold; this.duckRel = release;
  }
  /** A blow to the head: everything musical goes under water, then surfaces. */
  concuss(amount: number) { this.muffle = Math.max(this.muffle, amount); }

  tunnel(v: number) { this.kTunnel.set(v * 0.5); }

  update(dt: number) {
    if (this.duckHold > 0) { this.duckHold -= dt; this.duckNow += (this.duckTo - this.duckNow) * (1 - Math.exp(-dt / 0.035)); } else this.duckNow += (1 - this.duckNow) * (1 - Math.exp(-dt / this.duckRel));
    this.kDuck.set(this.duckNow);
    this.muffle = Math.max(0, this.muffle - dt * 1.1);
    this.kMusicLp.set(this.paused ? 520 : this.muffle > 0 ? 20000 * 0.03 ** Math.min(1, this.muffle * 1.4) : 20000);
  }

  setPaused(p: boolean) {
    this.paused = p;
    this.kMusicLp.set(p ? 520 : 20000, p ? 0.07 : 0.16); this.kMusicPause.set(p ? 0.62 : 1);
    this.kWorldLp.set(p ? 260 : 20000, p ? 0.05 : 0.12); this.kWorldGate.set(p ? 0 : 1, p ? 0.14 : 0.08);
  }
}

function tunnelIr(ctx: BaseAudioContext) {
  const sr = ctx.sampleRate, n = Math.floor(sr * 1.5), b = ctx.createBuffer(2, n, sr);
  let s = 12345; const r = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return s / 2147483648; };
  let e = 0;
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let lp = 0, hp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, k = 0.62 * Math.exp(-t * 2.4) + 0.06;             // the tail darkens
      lp += k * (r() - lp); hp += 0.02 * (lp - hp);
      d[i] = (lp - hp) * Math.exp(-t * 4.6) * Math.min(1, t / 0.004);
    }
    // flutter between hard walls about 11 m apart
    for (let j = 1; j < 9; j++) { const i = Math.floor(sr * (0.0105 * j + (c ? 0.0017 : 0))); d[i] += 0.55 * 0.72 ** j * (j % 2 ? 1 : -1); d[i + 1] += 0.35 * 0.72 ** j; }
    for (let i = 0; i < n; i++) e += d[i] * d[i];
  }
  const g = 1 / Math.sqrt(e / 2);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] *= g; }
  return b;
}
