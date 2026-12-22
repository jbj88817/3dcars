/** Adaptive music: sample-locked stems, the race start on the downbeat, the final-lap key change. */
import { CUES, type CueMeta } from './manifest.gen';
import type { Mixer } from './mixer';
import { assetUrl, clamp01, ease, Knob, smoothstep } from './util';

/** Final lap: one semitone up, which is also 6 % faster. */
export const LIFT = 2 ** (1 / 12);

/** `rate`: song seconds per real second. The song runs to `to`, then goes on from `from`. */
interface Take { id: string; meta: CueMeta; from: number; to: number; src: AudioBufferSourceNode[]; stems: GainNode[]; out: GainNode; knobs: Knob[]; t0: number; offset: number; rate: number; bufs: AudioBuffer[] }

export class Music {
  private raw = new Map<string, Promise<ArrayBuffer>>();
  private bufs = new Map<string, Promise<AudioBuffer[]>>();
  private high: { id: string; ratio: number; buf: Promise<AudioBuffer | null> } | null = null;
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

  /** Decoded audio is big (a race cue is 140 MB), so only the cue in use stays decoded. */
  private load(id: string) {
    for (const k of this.bufs.keys()) if (k !== id) this.bufs.delete(k);
    let p = this.bufs.get(id);
    if (!p) { p = Promise.all(CUES[id].stems.map(async (f) => this.ctx.decodeAudioData((await this.fetchRaw(f)).slice(0)))); p.catch(() => this.bufs.delete(id)); this.bufs.set(id, p); }
    return p;
  }

  /**
   * Get the final-lap version ready: the cue from its biggest section to the end, a semitone up, looping within itself so the energy never drops back to the verse.
   * All stems are fully open by then, so they are mixed into one stereo buffer (about 20 MB instead of another 140).
   * Raising `playbackRate` would run Chrome's and Safari's linear interpolation over the whole mix, so the decoder resamples instead:
   * decode at rate / LIFT, then label the samples with the context's rate.
   */
  prepareLift() {
    const id = this.want; if (!id || this.high?.id === id || !CUES[id].climax) return;
    const m = CUES[id], sr = this.ctx.sampleRate, low = Math.round(sr / LIFT), a = Math.round((m.climax + this.latency) * low), n = Math.round((m.bars * m.bar - m.climax) * low), xf = Math.round(0.05 * sr);
    const build = async () => {
      const oc = new OfflineAudioContext(2, 1, low), out = this.ctx.createBuffer(2, n, sr), O = [out.getChannelData(0), out.getChannelData(1)];
      for (const f of m.stems) {      // one after the other: at most one full-length stem exists on top of what is playing
        const d = await oc.decodeAudioData((await this.fetchRaw(f)).slice(0));
        if (Math.abs(d.sampleRate - low) > 1) throw new Error(`decoded at ${d.sampleRate}`);
        for (let c = 0; c < 2; c++) {
          const x = d.getChannelData(Math.min(c, d.numberOfChannels - 1)), y = O[c];
          for (let k = 0; k < n; k += 1 << 17) {      // in slices, so no frame notices
            const e = Math.min(n, k + (1 << 17));
            for (let i = k; i < e; i++) { const w = i < n - xf ? 0 : (i - (n - xf)) / xf; y[i] += w ? x[a + i] * (1 - w) + x[a + i - n] * w : x[a + i]; }   // the end melts into the breath before the drop
            await new Promise((ok) => setTimeout(ok));
          }
        }
      }
      return out;
    };
    this.high = { id, ratio: sr / low, buf: build().catch((e) => { console.info('final lap falls back to playbackRate', e); return null; }) };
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
    const token = this.token, t = this.ctx.currentTime, hi = this.high, one = (await hi?.buf) ?? null, m = CUES[id];
    const b = one ? [one] : await this.load(id).catch(() => null);
    if (!b || token !== this.token) return;
    const at = Math.max(this.ctx.currentTime + 0.01, t + delay), old = this.take;
    this.floor = 0.93; this.level = Math.max(this.level, 0.95);
    if (one) this.start(id, b, m.climax, hi!.ratio, 0.004, at, true); else this.start(id, b, m.climax, LIFT, 0.004, at);
    this.stop(old, 0.03, at);
    // the source node holds on to what it plays, the full-length stems can go
    if (one) { this.high = null; this.bufs.delete(id); }
  }

  /** `baked`: one buffer that starts at the climax and already contains the rate change. Times are kept on whole samples so nothing gets interpolated. */
  private start(id: string, b: AudioBuffer[], offset: number, rate: number, fade: number, at = this.ctx.currentTime + 0.02, baked = false) {
    const c = this.ctx, m = CUES[id], out = c.createGain(), sr = c.sampleRate, q = (v: number) => Math.round(v * sr) / sr;
    if (offset < 0) { at -= offset; offset = 0; }
    // song position → position in the buffer
    const base = baked ? m.climax : 0, k = baked ? rate : 1, lat = baked ? 0 : this.latency, pos = (x: number) => q((x - base) / k + lat);
    const from = baked ? m.climax : m.loopStart, to = baked ? m.bars * m.bar : m.loopEnd, p0 = Math.max(0, pos(offset)), l0 = pos(from), l1 = baked ? b[0].duration : l0 + q((to - from) / k);
    at = q(at);
    // closed from the outset: `at` can round one sample past the start of the sources, and that sample would get through at full level
    out.gain.value = 0; out.gain.setValueAtTime(0, at); out.gain.linearRampToValueAtTime(1, at + fade); out.connect(this.mix.music);
    const tk: Take = { id, meta: m, from, to, src: [], stems: [], out, knobs: [], t0: at, offset, rate, bufs: b };
    this.take = tk;
    b.forEach((buf, i) => {
      const s = c.createBufferSource(), g = c.createGain();
      s.buffer = buf; s.loop = true; s.loopStart = l0; s.loopEnd = l1; s.playbackRate.value = rate / k;
      const kn = new Knob(g.gain, c, 0.06); g.gain.value = 0; kn.jump(this.stemGain(i, b.length));
      s.connect(g).connect(out); s.start(at, p0); tk.src.push(s); tk.stems.push(g); tk.knobs.push(kn);
    });
  }
  private stop(t: Take | null, fade: number, at = this.ctx.currentTime) {
    if (!t) return;
    t.out.gain.cancelScheduledValues(at); t.out.gain.setTargetAtTime(0, at, fade / 3);
    for (const s of t.src) s.stop(at + fade * 2 + 0.05);
    const last = t.src[t.src.length - 1]; last.onended = () => { t.out.disconnect(); };
  }

  /** Decoded audio held right now, MB (for the measuring tools). */
  async held() {
    const s = new Set<AudioBuffer>(this.take?.bufs ?? []); for (const p of this.bufs.values()) for (const b of await p.catch(() => [])) s.add(b);
    const h = await this.high?.buf; if (h) s.add(h); let n = 0; for (const b of s) n += b.length * b.numberOfChannels * 4; return n / 1e6;
  }
  /** Song position in seconds. */
  time() {
    const k = this.take; if (!k) return 0;
    const x = k.offset + (this.ctx.currentTime - k.t0) * k.rate;
    return x < k.to ? x : k.from + ((x - k.from) % (k.to - k.from));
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
