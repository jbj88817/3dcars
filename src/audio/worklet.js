// AFTERGLOW GP audio-thread DSP: engines, continuous car foley, master limiter.
// Plain JS on purpose: loaded as raw text into an AudioWorklet (and into Node by tools/audio for offline measurement).
// No allocations inside process().

const TAU = Math.PI * 2;
const SR = sampleRate;
const K = (name, def, min, max) => ({ name, defaultValue: def, minValue: min, maxValue: max, automationRate: 'k-rate' });

let seed = 0x2545f491;
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
const noise = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed / 2147483648; };
const smooth = (ms) => 1 - Math.exp(-128 / (SR * ms * 0.001));

const SIN_N = 4096;
const SIN = new Float32Array(SIN_N + 1);
for (let i = 0; i <= SIN_N; i++) SIN[i] = Math.sin((i / SIN_N) * TAU);
/** Sine of a phase in cycles, any non-negative phase. */
const sn = (p) => { const x = (p - Math.floor(p)) * SIN_N; const i = x | 0; const a = SIN[i]; return a + (SIN[i + 1] - a) * (x - i); };
const sat = (x) => { const a = x < -3 ? -3 : x > 3 ? 3 : x; const b = a * a; return (a * (27 + b)) / (27 + 9 * b); };

/** Zero-delay state-variable filter. */
class Svf {
  constructor() { this.a = 0; this.b = 0; this.g = 0.1; this.k = 1; this.d = 1; this.lp = 0; this.bp = 0; this.hp = 0; }
  set(f, q) { const g = Math.tan(Math.PI * Math.min(f, SR * 0.45) / SR); this.g = g; this.k = 1 / q; this.d = 1 / (1 + g * (g + this.k)); }
  run(x) {
    const v3 = x - this.b;
    const v1 = this.d * (this.a + this.g * v3);
    const v2 = this.b + this.g * v1;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b;
    this.lp = v2; this.bp = v1 * this.k; this.hp = x - this.bp - v2;
    return v2;
  }
}

/** Low revs keep their full fundamental, high revs lose up to 10 dB of it. */
const clampDip = (f) => { const x = (f - 120) / 240; return 0.7 * (x < 0 ? 0 : x > 1 ? 1 : x); };

/** PolyBLEP saw, phase kept by the caller in cycles. */
const saw = (p, dt) => {
  let v = 2 * p - 1;
  if (p < dt) { const t = p / dt; v -= t + t - t * t - 1; } else if (p > 1 - dt) { const t = (p - 1) / dt; v -= t * t + t + t + 1; }
  return v;
};

/**
 * Engine characters. cyl: firing offsets over two crank turns (uneven spacing = burble), f0/f1 crank Hz at idle and at the limiter,
 * pipe: two exhaust delays in ms, form: body resonances, turbine: gear-mesh ratios to the crank, mix: [combustion, turbine, sub, air], edge: pulse sharpness.
 */
const PROFILES = [
  { cyl: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875], amp: [1, 0.55, 0.88, 0.7, 0.97, 0.48, 0.8, 0.62], f0: 13.5, f1: 62, pipe: [3.1, 4.7], form: [118, 430, 1650], turbine: [19, 27.4, 38.2], mix: [1, 0.55, 0.9, 0.5], edge: 1, rough: 0.1, lv: 0.75 },
  { cyl: [0, 0.1667, 0.3333, 0.5, 0.6667, 0.8333], amp: [1, 0.58, 0.9, 0.5, 0.96, 0.62], f0: 17, f1: 84, pipe: [2.3, 3.4], form: [165, 620, 2300], turbine: [15, 21.6, 29.3], mix: [0.95, 0.6, 0.75, 0.55], edge: 1.35, rough: 0.07, lv: 0.8 },
  { cyl: [0, 0.09, 0.25, 0.34, 0.5, 0.59, 0.75, 0.84], amp: [1, 0.55, 0.9, 0.6, 0.95, 0.52, 0.88, 0.62], f0: 11.5, f1: 52, pipe: [3.7, 5.9], form: [92, 300, 1250], turbine: [23, 31.7, 44], mix: [1.1, 0.42, 1, 0.45], edge: 0.8, rough: 0.14, lv: 0.6 },
  { cyl: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9], amp: [1, 0.55, 0.9, 0.48, 0.96, 0.6, 0.84, 0.5, 0.98, 0.44], f0: 15, f1: 72, pipe: [2.75, 4.3], form: [170, 800, 2700], turbine: [17, 24.8, 33.1], mix: [0.9, 0.62, 0.7, 0.6], edge: 1.6, rough: 0.08, lv: 0.86 },
  { cyl: [0, 0.25, 0.5, 0.75], amp: [1, 0.8, 0.94, 0.86], f0: 19, f1: 92, pipe: [2.9, 5.2], form: [140, 560, 1900], turbine: [12.5, 18.9, 25.2], mix: [0.8, 0.85, 0.7, 0.6], edge: 1.1, rough: 0.12, lv: 0.88 },
  { cyl: [0, 0.31, 0.5, 0.81], amp: [1, 0.78, 0.9, 0.7], f0: 16, f1: 76, pipe: [3.1, 4.6], form: [108, 600, 1500], turbine: [16, 23.3, 35.5], mix: [1, 0.5, 0.95, 0.5], edge: 0.95, rough: 0.16, lv: 0.58 },
  { cyl: [0, 0.3333, 0.6667], amp: [1, 0.88, 0.94], f0: 23, f1: 112, pipe: [2.1, 3.1], form: [210, 860, 2650], turbine: [9.5, 14.2, 20.3], mix: [0.7, 1, 0.6, 0.7], edge: 1.3, rough: 0.08, lv: 0.84 },
  { cyl: [0, 0.0833, 0.1667, 0.25, 0.3333, 0.4167, 0.5, 0.5833, 0.6667, 0.75, 0.8333, 0.9167], amp: [1, 0.42, 0.86, 0.5, 0.97, 0.38, 0.9, 0.46, 0.99, 0.4, 0.84, 0.52], f0: 11.5, f1: 54, pipe: [2.35, 3.6], form: [150, 610, 2900], turbine: [21, 29.5, 41], mix: [0.85, 0.72, 0.75, 0.55], edge: 1.5, rough: 0.07, lv: 1.17 },
];

class EngineProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [K('rpm', 0, 0, 1.3), K('load', 0, 0, 1), K('boost', 0, 0, 1), K('grav', 0, 0, 1), K('gain', 0, 0, 2), K('pan', 0, -1, 1), K('doppler', 1, 0.5, 2), K('air', 1, 0, 1)];
  }

  constructor(o) {
    super();
    const p = (o && o.processorOptions) || {};
    this.detail = p.detail ? 1 : 0;
    this.setProfile(p.profile || 0);
    this.ph = rnd(); this.tp = new Float64Array(3); this.sp = 0;
    this.cur = new Float32Array(8);
    this.primed = false;
    this.jit = new Float32Array(12).fill(1); this.last = new Float32Array(12);
    this.dl = new Float32Array(2048); this.w = 0; this.c1 = 0; this.c2 = 0;
    this.f1 = new Svf(); this.f2 = new Svf(); this.f3 = new Svf(); this.lpf = new Svf(); this.nf = new Svf(); this.bf = new Svf(); this.sf = new Svf(); this.fu = new Svf(); this.fu2 = new Svf();
    this.dcx = 0; this.dcy = 0; this.wander = 0; this.wt = 0; this.flut = 0;
    this.prevLoad = 0; this.crack = 0; this.pop = 0; this.popE = 0;
    this.dR = new Float32Array(1024); this.dw = 0; this.air1 = 0; this.air2 = 0;
    this.port.onmessage = (e) => { if (e.data.profile !== undefined) this.setProfile(e.data.profile); if (e.data.stop) this.dead = true; };
  }

  setProfile(i) { this.p = PROFILES[((i % PROFILES.length) + PROFILES.length) % PROFILES.length]; }

  process(_in, outs, P) {
    if (this.dead) return false;
    const out = outs[0]; const L = out[0]; const R = out[1] || out[0]; const n = L.length;
    const c = this.cur; const p = this.p;
    const tg = [P.rpm[0], P.load[0], P.boost[0], P.grav[0], P.gain[0], P.pan[0], P.doppler[0], P.air[0]];
    return this.render(L, R, n, c, p, tg);
  }

  render(L, R, n, c, p, tg) {
    if (!this.primed) { for (let i = 0; i < 8; i++) c[i] = tg[i]; this.primed = true; }
    // rpm follows quickly, load slower, so throttle blips have a body
    const k0 = smooth(16); const k1 = smooth(28); const k2 = smooth(60);
    const rpm0 = c[0]; const gain0 = c[4]; const pan0 = c[5];
    c[0] += (tg[0] - c[0]) * k0; c[1] += (tg[1] - c[1]) * k1; c[2] += (tg[2] - c[2]) * k2; c[3] += (tg[3] - c[3]) * k2;
    c[4] += (tg[4] - c[4]) * k1; c[5] += (tg[5] - c[5]) * k1; c[6] += (tg[6] - c[6]) * k1; c[7] += (tg[7] - c[7]) * k1;
    if (c[4] < 1e-4 && tg[4] < 1e-4) { L.fill(0); if (R !== L) R.fill(0); return true; }
    // slow random drift and flutter: nothing real holds a perfectly static pitch
    if (--this.wt <= 0) { this.wt = 40 + rnd() * 90; this.wander = noise() * 0.018; }
    this.flut += (this.wander - this.flut) * 0.02;
    const load = c[1]; const boost = c[2]; const grav = c[3];
    const r = Math.min(1.25, c[0]);
    // overrun crackle after a lift at high revs
    const fall = this.prevLoad - load; this.prevLoad += (load - this.prevLoad) * 0.06;
    if (this.detail && fall > 0.12 && r > 0.45) this.crack = Math.min(1, this.crack + fall * 0.25);
    this.crack *= 0.986;

    const span = p.f1 - p.f0;
    const fA = (p.f0 + span * rpm0) * c[6] * (1 + this.flut) * (1 + 0.05 * boost);
    const fB = (p.f0 + span * c[0]) * c[6] * (1 + this.flut) * (1 + 0.05 * boost);
    const nc = p.cyl.length;
    const fire = fB * nc * 0.5 * 2; // crank here is half-speed: one cycle = two turns
    const dop = c[6];
    const open = 0.18 + 0.82 * load;
    const dec = (5 + 9 * p.edge * open + 3 * r);                 // pulse decay per cylinder slot
    const atk = Math.max(0.02, 10 * fB * nc / SR);
    this.f1.set(p.form[0] * (1 + 0.25 * r) * dop, 1.2); this.f2.set(p.form[1] * (1 + 0.2 * r) * dop, 1.2); this.f3.set(p.form[2] * (1 + 0.15 * r) * dop, 1.5);
    const cut = (480 + 3900 * open * (0.35 + 0.65 * r) + 1500 * boost) * (1 - 0.55 * grav) * (0.22 + 0.78 * c[7]);
    this.lpf.set(cut * p.edge ** 0.4 + 200, 0.72);
    this.nf.set((520 + 1900 * r) * dop, 1.1); this.bf.set((300 + 900 * boost + 500 * r), 0.8);
    this.sf.set(Math.min(9000, 1200 + 7000 * c[7]), 0.7);
    // tracking dips on the firing rate and twice that: the growl between the orders carries the sound, not one whistle
    this.fu.set(Math.max(60, fB * nc), 1.6); this.fu2.set(Math.max(120, fB * nc * 2), 2.2); const dip = clampDip(fB * nc);
    const d1 = p.pipe[0] * 0.001 * SR / dop; const d2 = p.pipe[1] * 0.001 * SR / dop;
    const drive = 1.1 + 1.9 * load + 1.2 * boost;
    const gc = p.mix[0] * (0.5 + 0.5 * load) * (1 - 0.5 * grav);
    // turbine: audible as a halo, never a dentist's drill: capped level, softened as it climbs
    const gt = p.mix[1] * (0.012 + 0.05 * r * r) * (0.55 + 0.45 * load + 0.5 * boost + 0.7 * grav);
    const gs = p.mix[2] * (0.34 - 0.12 * r) * (0.6 + 0.4 * load);
    const ga = p.mix[3] * (0.02 + 0.10 * r * open + 0.16 * boost);
    // sub: two octave-related partials of the firing rate cross-fade so there is always weight between 38 and 110 Hz, without octave jumps
    const oct = Math.log2(Math.max(38.01, fire) / 38); const ok = Math.floor(oct); const of = oct - ok;
    const dv1 = 1 / (1 << ok); const dv2 = 2 * dv1; const ga1 = Math.sin(of * Math.PI / 2); const ga2 = Math.cos(of * Math.PI / 2) * 0.8;
    const airK = 0.08 + 0.92 * c[7] * c[7];
    const aL = Math.cos((c[5] + 1) * Math.PI / 4) * 1.4142; const aR = Math.sin((c[5] + 1) * Math.PI / 4) * 1.4142;
    const aL0 = Math.cos((pan0 + 1) * Math.PI / 4) * 1.4142; const aR0 = Math.sin((pan0 + 1) * Math.PI / 4) * 1.4142;
    const nt = this.detail ? 3 : 1;
    const dl = this.dl; const M = 2047;
    const cyl = p.cyl; const amp = p.amp;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const f = fA + (fB - fA) * u;
      this.ph += f / SR; if (this.ph >= 1) this.ph -= 1;
      // combustion: one shaped pressure pulse per cylinder, each with its own weight and cycle-to-cycle variation
      let x = 0;
      for (let j = 0; j < nc; j++) {
        let q = this.ph - cyl[j]; if (q < 0) q += 1;
        if (q < this.last[j]) { this.jit[j] = 1 + noise() * p.rough * (1.6 - load * 0.7); }
        this.last[j] = q;
        const y = q * nc;
        if (y < 1.6) x += amp[j] * this.jit[j] * Math.exp(-y * dec * 0.42) * (y < atk ? y / atk : 1);
      }
      const nz = noise();
      x = x * 1.25 + nz * x * (0.18 + 0.2 * r) * open;
      const dy = x - this.dcx + 0.9965 * this.dcy; this.dcx = x; this.dcy = dy; x = dy;
      // two exhaust paths with reflections
      const w = this.w;
      const r1 = w - d1; const i1 = Math.floor(r1); const e1 = r1 - i1;
      const r2 = w - d2; const i2 = Math.floor(r2); const e2 = r2 - i2;
      const t1 = dl[i1 & M] * (1 - e1) + dl[(i1 + 1) & M] * e1;
      const t2 = dl[i2 & M] * (1 - e2) + dl[(i2 + 1) & M] * e2;
      this.c1 += 0.42 * (t1 - this.c1); this.c2 += 0.34 * (t2 - this.c2);
      dl[w & M] = x - 0.46 * this.c1 - 0.3 * this.c2; this.w = (w + 1) & 0xffff; if (this.w < 2048 && w > 60000) { this.w = 2048 + (this.w & M); }
      const pipe = x * 0.6 + this.c1 * 0.75 + this.c2 * 0.55;
      this.f1.run(pipe); this.f2.run(pipe); this.f3.run(pipe);
      let y = pipe * 0.45 + this.f1.bp * 1.1 + this.f2.bp * (0.6 + 0.5 * open) + this.f3.bp * (0.22 + 0.5 * open * r);
      this.fu.run(y); y -= this.fu.bp * dip; this.fu2.run(y); y -= this.fu2.bp * dip * 0.45;
      y = sat(y * drive * 1.35) / (0.6 + 0.28 * drive);
      y = this.lpf.run(y) * gc;
      // overrun pops
      if (this.crack > 0.03) {
        if (rnd() < 0.0009 * this.crack) { this.popE = 0.35 + 0.65 * rnd(); }
        this.popE *= 0.9955;
        this.pop += (noise() * this.popE - this.pop) * 0.35;
        y += this.pop * 0.9 * gc;
      }
      // turbine halo with slow beating
      let tb = 0;
      for (let j = 0; j < nt; j++) {
        this.tp[j] += (f * p.turbine[j]) / SR; if (this.tp[j] >= 1) this.tp[j] -= 1;
        tb += sn(this.tp[j] + 0.11 * sn(this.ph * 2 + j * 0.3)) * (j === 0 ? 1 : j === 1 ? 0.6 : 0.34);
      }
      this.sp += f * nc / SR; if (this.sp >= 64) this.sp -= 64;
      const sb = (sn(this.sp * dv1) * ga1 + sn(this.sp * dv2) * ga2) * gs;
      this.nf.run(nz);
      const ar = this.nf.bp * ga * (0.55 + Math.min(1.2, x > 0 ? x : 0));
      this.bf.run(noise());
      const jet = this.bf.bp * boost * 0.2;
      let m = y + tb * gt + sb + ar + jet;
      // distance: one more gentle roll-off
      if (c[7] < 0.995) { m = this.sf.run(m); this.air1 += airK * (m - this.air1); m = this.air1; }
      const g = gain0 + (c[4] - gain0) * u;
      m = sat(m * 0.95) * g * p.lv;
      // short decorrelating delay for width on the player car, mids only
      if (this.detail) {
        const dR = this.dR; const dw = this.dw;
        const hi = (y * 0.32 + tb * gt * 0.5 + jet * 0.7) * g;
        dR[dw] = hi; const s = dR[(dw - 331) & 1023]; this.dw = (dw + 1) & 1023;
        L[i] = m + s * 0.55; R[i] = m - s * 0.55;
      } else {
        L[i] = m * (aL0 + (aL - aL0) * u);
        R[i] = m * (aR0 + (aR - aR0) * u);
      }
    }
    return true;
  }
}

/** Everything else the player's car says continuously. */
class FoleyProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [K('speed', 0, 0, 1.4), K('ground', 1, 0, 1), K('wet', 0, 0, 1), K('slip', 0, 0, 1), K('charge', 0, 0, 3), K('drift', 0, 0, 1), K('note', 220, 40, 2000), K('grav', 0, 0, 1),
      K('scrape', 0, 0, 1), K('stream', 0, 0, 1), K('boost', 0, 0, 1), K('gain', 0, 0, 2), K('emp', 0, 0, 1)];
  }

  constructor() {
    super();
    this.c = new Float32Array(13); this.t = new Float32Array(13); this.primed = false;
    const F = () => new Svf();
    this.wl = F(); this.wr = F(); this.wh = F(); this.rl = F(); this.rr = F(); this.hs = F(); this.s1 = F(); this.s2 = F(); this.sl = F(); this.cf = F(); this.cg = F();
    this.gf = F(); this.sc1 = F(); this.sc2 = F(); this.sc3 = F(); this.st = F(); this.bl = F(); this.br = F(); this.rot = F();
    this.pk = new Float32Array(6); this.gust = 0; this.gt = 0; this.gc = 0; this.gust2 = 0;
    this.p = new Float64Array(12); this.grain = 0; this.grainE = 0; this.cr = 0; this.crE = 0; this.sj = 0; this.fr = 0;
    this.nHz = 220;
    this.port.onmessage = (e) => { if (e.data.stop) this.dead = true; };
  }

  process(_in, outs, P) {
    if (this.dead) return false;
    const t = this.t;
    t[0] = P.speed[0]; t[1] = P.ground[0]; t[2] = P.wet[0]; t[3] = P.slip[0]; t[4] = P.charge[0]; t[5] = P.drift[0]; t[6] = P.note[0]; t[7] = P.grav[0];
    t[8] = P.scrape[0]; t[9] = P.stream[0]; t[10] = P.boost[0]; t[11] = P.gain[0]; t[12] = P.emp[0];
    return this.render(outs[0][0], outs[0][1] || outs[0][0], outs[0][0].length);
  }

  render(L, R, n) {
    const c = this.c; const t = this.t;
    if (!this.primed) { for (let i = 0; i < 13; i++) c[i] = t[i]; this.primed = true; }
    const g0 = c[11]; const dr0 = c[5]; const sc0 = c[8]; const sl0 = c[3];
    const ka = smooth(40); const kf = smooth(18);
    for (let i = 0; i < 13; i++) c[i] += (t[i] - c[i]) * (i === 8 || i === 3 || i === 1 || i === 5 ? kf : ka);
    if (c[11] < 1e-4 && t[11] < 1e-4) { L.fill(0); if (R !== L) R.fill(0); return true; }
    const v = Math.min(1.35, c[0]);
    if (--this.gt <= 0) { this.gt = 60 + rnd() * 200; this.gc = noise(); }
    this.gust += (this.gc - this.gust) * 0.012; this.gust2 += (this.gust - this.gust2) * 0.02;
    const gu = 1 + this.gust * 0.35;
    // wind: broadband rush with a separate, quieter ear-level hiss
    const v2 = v * v;
    this.wl.set((260 + 1150 * v2) * (1 + 0.25 * this.gust), 0.75); this.wr.set((260 + 1150 * v2) * (1 + 0.25 * this.gust2 + 0.05), 0.75);
    this.wh.set(2600 + 2600 * v, 0.6);
    const gW = 0.42 * v2 * gu * (1 - 0.25 * c[7]) * (1 + 0.5 * (1 - c[1]) * v); const gWh = 0.05 * v2 * v;
    // road
    const road = c[1] * (1 - c[7]) * v;
    this.rl.set(120 + 210 * v, 0.9); this.rr.set(128 + 220 * v, 0.9); this.hs.set(4200, 0.5);
    const gR = 0.75 * road; const gWet = 0.11 * c[2] * road * (0.4 + v);
    // tyres searing light into the road: two moving friction resonances plus sizzle
    const f1 = 620 + 420 * v + 90 * this.gust + 120 * c[4]; this.s1.set(f1, 5.5); this.s2.set(f1 * 1.92, 6.5); this.sl.set(3400 + 900 * c[4], 0.7);
    // charge tone: root → fifth → octave → octave and fifth, with colour and pulse per tier
    const q = c[4]; const tier = Math.min(3, Math.floor(q + 0.02)); const frac = Math.min(1, q - tier + 0.0001);
    const ratio = tier === 0 ? 1 : tier === 1 ? 1.49831 : tier === 2 ? 2 : 2.99661;
    this.nHz += (c[6] * ratio - this.nHz) * smooth(22);
    const hz = this.nHz * (1 + 0.012 * frac);
    const trem = tier === 0 ? 5 + 3 * frac : tier === 1 ? 8 + 3 * frac : tier === 2 ? 12 + 4 * frac : 18;
    const bright = 0.25 + 0.25 * tier + 0.2 * frac;
    this.cf.set(Math.min(9000, hz * (1.5 + 5.5 * bright)), 1.4 + 0.5 * tier);
    this.cg.set(hz * 2 * (1 + 0.5 * frac), 7);
    const gC = 0.17 + 0.05 * tier + 0.05 * frac;
    const tremD = 0.18 + 0.12 * tier;
    const dt = hz / SR;
    // grav rotors
    this.gf.set((230 + 620 * v) * (1 + 0.3 * this.gust2), 1.6); this.rot.set(700 + 1500 * v, 1.4);
    const gG = 0.11 * c[7] * (1 + 0.35 * this.gust); const gRot = 0.30 * c[7] * v;
    // wall scrape
    this.sc1.set(1750 + 700 * v, 3.2); this.sc2.set(3350 + 900 * v, 4.5); this.sc3.set(420, 1.2);
    // slipstream: a clean pitched rush that climbs as it charges
    const stq = c[9]; this.st.set(480 * Math.pow(2, 1.35 * stq), 7 + 9 * stq); const gSt = 2.4 * stq * (0.4 + 0.6 * stq);
    this.bl.set(420 + 1500 * c[10], 0.7); this.br.set(460 + 1500 * c[10], 0.7); const gB = 0.42 * c[10];
    const p = this.p; const pk = this.pk;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const a = noise(); const b = noise();
      // cheap pink-ish tilt
      pk[0] += 0.05 * (a - pk[0]); pk[1] += 0.05 * (b - pk[1]); pk[2] += 0.3 * (a - pk[2]); pk[3] += 0.3 * (b - pk[3]);
      const pa = pk[0] * 2.4 + pk[2] * 0.8 + a * 0.12; const pb = pk[1] * 2.4 + pk[3] * 0.8 + b * 0.12;
      let l = 0; let r = 0;
      this.wl.run(pa); this.wr.run(pb); l += this.wl.bp * gW; r += this.wr.bp * gW;
      this.wh.run(a); l += this.wh.bp * gWh; r += (this.wh.bp * 0.6 + b * 0.12) * gWh;
      this.rl.run(pa); this.rr.run(pb); l += (this.rl.bp * 1.0 + this.rl.lp * 0.25) * gR; r += (this.rr.bp * 1.0 + this.rr.lp * 0.25) * gR;
      if (gWet > 1e-4) { this.hs.run(b); l += this.hs.bp * gWet; r += (this.hs.bp * 0.5 + a * 0.4) * gWet; }
      const sl = sl0 + (c[3] - sl0) * u;
      if (sl > 0.002) {
        this.sj += (a - this.sj) * 0.06;
        const x = a * 0.75 + this.sj * 2.2; this.s1.run(x); this.s2.run(x); this.sl.run(b);
        if (rnd() < 0.0011 * sl * (1 + q)) this.crE = 1; this.crE *= 0.982;
        const y = (this.s1.bp * 0.62 + this.s2.bp * 0.30 + this.sl.bp * 0.20 + b * this.crE * 0.5) * sl;
        l += y * 0.62; r += y * 0.62 + this.sl.bp * sl * 0.05;
      }
      const dr = dr0 + (c[5] - dr0) * u;
      if (dr > 0.002) {
        p[0] += dt; if (p[0] >= 1) p[0] -= 1; p[1] += dt * 1.006; if (p[1] >= 1) p[1] -= 1; p[2] += dt * 0.994; if (p[2] >= 1) p[2] -= 1; p[3] += dt * 0.5; if (p[3] >= 1) p[3] -= 1;
        p[4] += trem / SR; if (p[4] >= 1) p[4] -= 1;
        const s0 = sn(p[0]) * 0.8 + sn(p[3]) * 0.4; const sw = (saw(p[0], dt) + saw(p[1], dt) + saw(p[2], dt)) * 0.32;
        const mixS = Math.min(1, 0.12 + 0.3 * tier + 0.1 * frac);
        let y = s0 * (1 - mixS) + sw * mixS + a * 0.10;
        this.cf.run(y); this.cg.run(b); y = sat((this.cf.lp + this.cg.bp * 0.10) * (1 + 0.5 * tier));
        y *= gC * dr * (1 - tremD + tremD * sn(p[4])) * (c[1] * 0.6 + 0.4);
        const wd = (saw(p[1], dt) - saw(p[2], dt)) * 0.10 * mixS * gC * dr;
        l += y + wd; r += y - wd;
      }
      if (c[7] > 0.003) {
        p[5] += 55.0 / SR; if (p[5] >= 1) p[5] -= 1; p[6] += 82.6 / SR; if (p[6] >= 1) p[6] -= 1; p[7] += 110.7 / SR; if (p[7] >= 1) p[7] -= 1; p[8] += (17 + 46 * v) / SR; if (p[8] >= 1) p[8] -= 1;
        const h = saw(p[5], 55 / SR) * 0.5 + saw(p[6], 82.6 / SR) * 0.35 + saw(p[7], 110.7 / SR) * 0.4;
        this.gf.run(h); const chop = 0.5 + 0.5 * sn(p[8]); this.rot.run(pa);
        const y = this.gf.lp * gG; const z = this.rot.bp * gRot * chop * chop;
        l += y + z; r += y + this.rot.bp * gRot * (1 - chop) * (1 - chop);
      }
      const sc = sc0 + (c[8] - sc0) * u;
      if (sc > 0.002) {
        if (rnd() < 0.018 + 0.05 * v) this.grain = 0.35 + 0.65 * rnd(); this.grainE += (this.grain - this.grainE) * 0.05; this.grain *= 0.9982;
        const x = a * this.grainE; this.sc1.run(x); this.sc2.run(x); this.sc3.run(pa);
        const y = sat((this.sc1.bp * 1.5 + this.sc2.bp * 1.0 + this.sc3.bp * 0.8 + x * 0.35) * 1.5) * sc * 0.55; l += y; r += y * 0.92 + this.sc2.bp * sc * 0.12;
      }
      if (gSt > 1e-3) { this.st.run(pa * 0.5 + a * 0.3); const y = this.st.bp * gSt; l += y; r += y * 0.75 + pb * 0.05 * gSt; }
      if (gB > 1e-3) { this.bl.run(pa); this.br.run(pb); l += sat(this.bl.bp * 1.6) * gB; r += sat(this.br.bp * 1.6) * gB; }
      if (c[12] > 0.003) { if (rnd() < 0.0016) this.fr = 0.3 + rnd(); this.fr *= 0.997; const y = noise() * this.fr * this.fr * c[12] * 0.14; l += y; r -= y * 0.6; }
      const g = g0 + (c[11] - g0) * u;
      L[i] = l * g; R[i] = r * g;
    }
    return true;
  }
}

/** Stereo-linked look-ahead brick wall. Input is delayed 3 ms; reduction is smoothed so it never clicks. */
class LimiterProcessor extends AudioWorkletProcessor {
  constructor(o) {
    super();
    this.ceil = (o && o.processorOptions && o.processorOptions.ceiling) || 0.84;
    this.N = 256; this.look = 144;
    this.l = new Float32Array(this.N); this.r = new Float32Array(this.N); this.w = 0;
    this.need = new Float32Array(this.N).fill(1);
    this.env = 1; this.avg = new Float32Array(64).fill(1); this.ai = 0; this.sum = 64; this.pl = 0; this.pr = 0;
    this.rel = 1 - Math.exp(-1 / (SR * 0.09)); this.min = 1; this.mi = 0; this.gr = 1; this.cnt = 0;
  }

  process(ins, outs) {
    const I = ins[0]; const O = outs[0];
    if (!I || !I.length) return true;
    const a = I[0]; const b = I[1] || I[0]; const x = O[0]; const y = O[1] || O[0]; const M = this.N - 1; const need = this.need;
    for (let i = 0; i < a.length; i++) {
      const u = a[i]; const v = b[i]; const w = this.w;
      this.l[w] = u; this.r[w] = v;
      // sample peak plus the midpoint estimate, which catches most inter-sample overs
      let pk = Math.abs(u); let q = Math.abs(v); if (q > pk) pk = q;
      q = Math.abs(u + this.pl) * 0.62; if (q > pk) pk = q; q = Math.abs(v + this.pr) * 0.62; if (q > pk) pk = q;
      this.pl = u; this.pr = v;
      const nd = pk > this.ceil ? this.ceil / pk : 1;
      need[w] = nd;
      // sliding minimum over the look-ahead (rescans only when the old minimum leaves)
      if (nd <= this.min) { this.min = nd; this.mi = w; } else if (((w - this.mi) & M) >= this.look) {
        let mn = 2; let k = w; for (let j = 0; j < this.look; j++) { const z = need[(w - j) & M]; if (z < mn) { mn = z; k = (w - j) & M; } } this.min = mn; this.mi = k;
      }
      const t = this.min; this.env = t < this.env ? t : this.env + (t - this.env) * this.rel;
      this.sum += this.env - this.avg[this.ai]; this.avg[this.ai] = this.env; this.ai = (this.ai + 1) & 63;
      if (this.ai === 0) { let s = 0; for (let j = 0; j < 64; j++) s += this.avg[j]; this.sum = s; }
      const g = this.sum * 0.015625;
      const d = (w - this.look + 32) & M;
      x[i] = this.l[d] * g; y[i] = this.r[d] * g;
      this.w = (w + 1) & M;
    }
    return true;
  }
}

registerProcessor('ag-engine', EngineProcessor);
registerProcessor('ag-foley', FoleyProcessor);
registerProcessor('ag-limiter', LimiterProcessor);
