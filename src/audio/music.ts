/** Adaptive music: sample-locked stems, the race start on the downbeat, the final-lap key change. */
import { CUES, type CueMeta } from './manifest.gen';
import type { Mixer } from './mixer';
import { assetUrl, clamp01, ease, Knob, smoothstep } from './util';

/** Final lap: one semitone up, which is also 6 % faster. */
export const LIFT = 2 ** (1 / 12);

/** `rate`: song seconds per real second. */
interface Take { id: string; meta: CueMeta; src: AudioBufferSourceNode[]; stems: GainNode[]; out: GainNode; knobs: Knob[]; t0: number; offset: number; rate: number; bufs: AudioBuffer[] }

export class Music {
  private raw = new Map<string, Promise<ArrayBuffer>>();
  private bufs = new Map<string, Promise<AudioBuffer[]>>();
  private order: string[] = [];
  private high: { id: string; ratio: number; bufs: Promise<AudioBuffer[] | null> } | null = null;
  private want: string | null = null;
  private take: Take | null = null;
  private level = 0.5; private target = 0.5; private boost = 0; private floor = 0; private token = 0; private drift = 0;
  /** Seconds the codec shifted the material, measured on the effects sprite. */
  latency = 0;
  /** Set while a race intro is running: returns seconds until GO, or null. */
  untilGo: () => number | null = () => null;

  constructor(private ctx: AudioContext, private mix: Mixer) {}

  static resolve(cue: string | null): string | null { return cue === null ? null : CUES[cue] ? cue : 'meridian'; }
  get cue() { return this.want; }
  get playing() { return !!this.take; }
  get lifted() { return !!this.take && this.take.rate > 1.001; }
  get meta(): CueMeta { return CUES[this.want ?? 'title'] ?? CUES.title; }
  /** Semitones to add to effects written in C so they sit in the current key. */
  get keyShift() { return ((this.meta.root + 6) % 12) - 6 + (this.lifted ? 1 : 0); }

  private fetchRaw(file: string) {
    let p = this.raw.get(file);
    if (!p) { p = fetch(assetUrl(file)).then((r) => { if (!r.ok) throw new Error(`${file}: ${r.status}`); return r.arrayBuffer(); }); p.catch(() => this.raw.delete(file)); this.raw.set(file, p); }
    return p;
  }
  /** Download every cue in the background, one after the other. Decoding waits until a cue is needed. */
  async prefetch(ids: string[]) { for (const id of ids) for (const f of CUES[id].stems) { try { await this.fetchRaw(f); } catch { return; } } }

  private load(id: string) {
    let p = this.bufs.get(id);
    this.order = this.order.filter((x) => x !== id); this.order.push(id);
    if (!p) {
      p = Promise.all(CUES[id].stems.map(async (f) => this.ctx.decodeAudioData((await this.fetchRaw(f)).slice(0))));
      p.catch(() => this.bufs.delete(id)); this.bufs.set(id, p);
      // decoded audio is big: keep the current cue and one more
      while (this.order.length > 2) this.bufs.delete(this.order.shift()!);
    }
    return p;
  }

  /**
   * Get the final-lap version ready. Raising `playbackRate` would run Chrome's and Safari's linear interpolation over the
   * whole mix, so the decoder resamples instead: decode at rate / LIFT, then label the samples with the context's rate.
   */
  prepareLift() {
    const id = this.want; if (!id || this.high?.id === id || !CUES[id].climax) return;
    const sr = this.ctx.sampleRate, low = Math.round(sr / LIFT);
    const bufs = (async () => {
      const oc = new OfflineAudioContext(2, 1, low);
      return Promise.all(CUES[id].stems.map(async (f) => {
        const d = await oc.decodeAudioData((await this.fetchRaw(f)).slice(0));
        if (Math.abs(d.sampleRate - low) > 1) throw new Error(`decoded at ${d.sampleRate}`);
        const b = this.ctx.createBuffer(d.numberOfChannels, d.length, sr);
        for (let c = 0; c < d.numberOfChannels; c++) b.copyToChannel(d.getChannelData(c), c);
        return b;
      }));
    })().catch((e) => { console.info('final lap falls back to playbackRate', e); return null; });
    this.high = { id, ratio: sr / low, bufs };
  }

  async play(cue: string | null) {
    const id = Music.resolve(cue);
    if (id === this.want && (this.take || id === null)) return;
    this.want = id; const token = ++this.token; if (this.high?.id !== id) this.high = null;
    if (!id) { this.stop(this.take, 0.5); this.take = null; return; }
    const old = this.take;
    if (old && old.id !== id) { this.stop(old, 0.55); this.take = null; }
    this.floor = 0;
    let b: AudioBuffer[];
    try { b = await this.load(id); } catch (e) { console.warn('music', id, e); return; }
    if (token !== this.token) return;
    const m = CUES[id], go = this.untilGo();
    // race intro: enter so that the first downbeat of the loop lands on GO
    // (a negative offset waits: the fly-over can be longer than the musical intro)
    const off = go !== null && m.intro > 0 ? m.intro - go + 0.02 : 0;
    this.start(id, b, off, 1, go !== null && go > 0.3 && off > 0 ? 0.35 : 0.012); this.drift = 0;
  }

  /** GO: if the intro is already running to time this is a no-op, otherwise jump to the downbeat. */
  async go() {
    const id = this.want; if (!id) return;
    const m = CUES[id]; this.floor = 0;
    if (this.take && Math.abs(this.time() - m.intro) < 0.045 && this.take.rate === 1) return;
    const token = this.token, t = this.ctx.currentTime, b = await this.load(id).catch(() => null);
    if (!b || token !== this.token) return;
    const old = this.take, late = this.ctx.currentTime - t;
    this.start(id, b, m.intro + late, 1, 0.012); this.stop(old, 0.07);
  }

  /** Lift into the biggest section, `delay` seconds from now. */
  async finalLap(delay: number) {
    const id = this.want; if (!id || !this.take || !CUES[id].climax) return;
    this.prepareLift();
    const token = this.token, t = this.ctx.currentTime, hi = this.high; let b = (await hi?.bufs) ?? null; const clean = !!b;
    if (!b) b = await this.load(id).catch(() => null);
    if (!b || token !== this.token) return;
    const at = Math.max(this.ctx.currentTime + 0.01, t + delay), old = this.take;
    this.floor = 0.93; this.level = Math.max(this.level, 0.95);
    this.start(id, b, CUES[id].climax, clean ? hi!.ratio : LIFT, 0.004, at, clean); this.stop(old, 0.03, at);
    // the source nodes hold on to what they play; a decoded cue is over 100 MB
    if (clean) { this.high = null; this.bufs.delete(id); this.order = this.order.filter((x) => x !== id); }
  }

  /** `baked`: the buffers already contain the rate change. Times are kept on whole samples so nothing gets interpolated. */
  private start(id: string, b: AudioBuffer[], offset: number, rate: number, fade: number, at = this.ctx.currentTime + 0.02, baked = false) {
    const c = this.ctx, m = CUES[id], out = c.createGain(), sr = c.sampleRate, k = baked ? rate : 1, q = (v: number) => Math.round(v * sr) / sr;
    if (offset < 0) { at -= offset; offset = 0; }
    at = q(at); offset = q(Math.max(0, offset / k + this.latency)) * k - this.latency * k;
    const from = q(m.loopStart / k + this.latency), to = from + q((m.loopEnd - m.loopStart) / k);
    out.gain.setValueAtTime(0, at); out.gain.linearRampToValueAtTime(1, at + fade); out.connect(this.mix.music);
    const tk: Take = { id, meta: m, src: [], stems: [], out, knobs: [], t0: at, offset, rate, bufs: b };
    this.take = tk;
    b.forEach((buf, i) => {
      const s = c.createBufferSource(), g = c.createGain();
      s.buffer = buf; s.loop = true; s.loopStart = from; s.loopEnd = to; s.playbackRate.value = rate / k;
      const kn = new Knob(g.gain, c, 0.06); g.gain.value = 0; kn.jump(this.stemGain(i, b.length));
      s.connect(g).connect(out); s.start(at, q(Math.max(0, offset / k + this.latency))); tk.src.push(s); tk.stems.push(g); tk.knobs.push(kn);
    });
  }
  private stop(t: Take | null, fade: number, at = this.ctx.currentTime) {
    if (!t) return;
    t.out.gain.cancelScheduledValues(at); t.out.gain.setTargetAtTime(0, at, fade / 3);
    for (const s of t.src) s.stop(at + fade * 2 + 0.05);
    const last = t.src[t.src.length - 1]; last.onended = () => { t.out.disconnect(); };
  }

  /** Song position in seconds. */
  time() {
    const k = this.take; if (!k) return 0;
    const x = k.offset + (this.ctx.currentTime - k.t0) * k.rate, m = k.meta;
    return x < m.loopEnd ? x : m.loopStart + ((x - m.loopStart) % (m.loopEnd - m.loopStart));
  }
  /** Pitch-class bitmask of the chord sounding now. */
  chordMask() {
    const m = this.meta; let bar = this.time() / m.bar; if (bar >= m.bars) bar -= m.bars - m.introBars;
    let v = 0xfff; for (let i = 0; i < m.chords.length && m.chords[i][0] <= bar + 0.02; i++) v = m.chords[i][2];
    return v;
  }

  private stemGain(i: number, n: number) { return n === 1 || i === 0 ? 1 : i === 1 ? smoothstep(0.2, 0.46, this.level) : smoothstep(0.55, 0.84, this.level); }
  setIntensity(v: number) { this.target = clamp01(v); }
  /** A short push from the action (boosts, comet), on top of what the game asks for. */
  push(v: number) { this.boost = Math.max(this.boost, v); }

  /** Skipped or stalled fly-over: move the intro so that its downbeat still lands on GO. */
  private follow(dt: number) {
    const k = this.take, go = k && k.rate === 1 && k.meta.intro > 0 ? this.untilGo() : null;
    if (!k || go === null || go < 0.5 || Math.abs(this.time() - (k.meta.intro - go)) < 0.05) { this.drift = 0; return; }
    if ((this.drift += dt) < 0.15) return;
    this.drift = 0; this.start(k.id, k.bufs, k.meta.intro - go + 0.02, 1, 0.1); this.stop(k, 0.12);
  }

  update(dt: number) {
    this.follow(dt);
    this.boost *= Math.exp(-dt / 1.4);
    const t = Math.min(1, Math.max(this.floor, this.target + this.boost));
    // layers arrive within a beat and leave over a couple of bars
    this.level += (t - this.level) * ease(dt, t > this.level ? 0.35 : 2.2);
    const k = this.take; if (k) for (let i = 1; i < k.knobs.length; i++) k.knobs[i].set(this.stemGain(i, k.knobs.length));
  }
}
