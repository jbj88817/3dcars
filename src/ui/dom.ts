/** Small DOM helpers. Hot-path writers only touch the DOM when a value really changed. */

export type Refs = Record<string, HTMLElement>;

/** Parse one root element from HTML and collect every `data-r="name"` inside it. */
export function tpl(html: string): { el: HTMLElement; r: Refs } {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  const el = t.content.firstElementChild as HTMLElement;
  const r: Refs = {};
  if (el.dataset.r) r[el.dataset.r] = el;
  el.querySelectorAll<HTMLElement>('[data-r]').forEach((n) => { r[n.dataset.r!] = n; });
  return { el, r };
}

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]);

/** Text node writer with a cached value. */
export class Txt {
  private node: Text; private v: string;
  constructor(readonly el: Element, initial = '') { this.node = document.createTextNode(initial); this.v = initial; el.replaceChildren(this.node); }
  set(v: string) { if (v !== this.v) { this.v = v; this.node.nodeValue = v; } }
}
/** Class toggle with a cached value. */
export class Flag {
  private v = false;
  constructor(readonly el: Element, readonly cls: string) {}
  set(v: boolean) { if (v !== this.v) { this.v = v; this.el.classList.toggle(this.cls, v); } }
  get on() { return this.v; }
}
/** Style property writer, quantised so tiny changes do not touch the DOM. */
export class Num {
  private q = NaN;
  constructor(readonly el: HTMLElement | SVGElement, readonly prop: string, readonly step: number, readonly fmt: (v: number) => string = String) {}
  set(v: number) { const q = Math.round(v / this.step); if (q !== this.q) { this.q = q; this.el.style.setProperty(this.prop, this.fmt(+(q * this.step).toFixed(4))); } }
}

/** Restart a CSS animation class. */
export function kick(el: Element, cls: string) {
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
}

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const p2 = (n: number) => (n < 10 ? '0' + n : '' + n);
const p3 = (n: number) => (n < 10 ? '00' + n : n < 100 ? '0' + n : '' + n);
/** 1:42.317, or a dash when there is no time yet. */
export function fmtTime(t: number | undefined | null): string {
  if (t == null || !isFinite(t) || t <= 0) return '–';
  const ms = Math.round(t * 1000);
  return `${Math.floor(ms / 60000)}:${p2(Math.floor(ms / 1000) % 60)}.${p3(ms % 1000)}`;
}
/** Live clock, hundredths, for values that are always shown. */
export function fmtClock(t: number): string {
  const cs = Math.max(0, Math.floor(t * 100));
  return `${Math.floor(cs / 6000)}:${p2(Math.floor(cs / 100) % 60)}.${p2(cs % 100)}`;
}
/** +0.482 / −0.120 with a real minus sign. */
export function fmtDelta(d: number, digits = 3): string {
  const a = Math.abs(d), sign = d < 0 ? '−' : '+';
  if (a < 60) return sign + a.toFixed(digits);
  const m = Math.floor(a / 60);
  return `${sign}${m}:${(a - m * 60).toFixed(digits).padStart(digits + 3, '0')}`;
}
export function ordinal(n: number): string {
  const t = n % 100;
  if (t > 10 && t < 14) return 'th';
  return ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
}
export const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

/** Count a number up with an ease-out. Returns a cancel function. */
export function countTo(from: number, to: number, ms: number, delay: number, write: (v: number) => void): () => void {
  let raf = 0, t0 = 0;
  write(from);
  const step = (now: number) => {
    if (!t0) t0 = now;
    const t = clamp((now - t0 - delay) / ms, 0, 1);
    write(lerp(from, to, 1 - (1 - t) ** 3));
    if (t < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => { cancelAnimationFrame(raf); write(to); };
}
