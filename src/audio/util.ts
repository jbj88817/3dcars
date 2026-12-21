export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Frame-rate independent approach factor for a time constant in seconds. */
export const ease = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);
export const semis = (n: number) => 2 ** (n / 12);
export const db = (x: number) => 10 ** (x / 20);

/** An AudioParam that is only touched when its target really moves: cheap to drive every frame. */
export class Knob {
  private last = NaN;
  constructor(private p: AudioParam, private ctx: BaseAudioContext, private tau = 0.03, private eps = 0.002) {}
  set(v: number, tau = this.tau) {
    if (Math.abs(v - this.last) <= this.eps * (Math.abs(this.last) + 0.05)) return;
    this.last = v;
    this.p.setTargetAtTime(v, this.ctx.currentTime, tau);
  }
  jump(v: number) { this.last = v; this.p.cancelScheduledValues(0); this.p.setValueAtTime(v, this.ctx.currentTime); }
}

export const assetUrl = (f: string) => `${import.meta.env.BASE_URL}assets/audio/${f}`;
