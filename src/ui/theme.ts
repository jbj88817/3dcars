/** The one accent colour. It follows the current track and is corrected for contrast before it is used on dark or light grounds. */
import type { TrackDef } from '../core/types';

export type RGB = [number, number, number];
export function parseHex(h: string): RGB {
  let s = h.replace('#', '');
  if (s.length === 3) s = [...s].map((c) => c + c).join('');
  const n = parseInt(s.slice(0, 6), 16);
  return Number.isNaN(n) ? [255, 179, 92] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const toHex = (c: RGB) => '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const lum = (c: RGB) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export function contrast(a: RGB, b: RGB): number {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** Move `c` towards `to` until it reads on `ground`. */
export function ensure(c: RGB, ground: RGB, to: RGB, ratio: number): RGB {
  for (let t = 0; t <= 1; t += 0.05) { const m = mix(c, to, t); if (contrast(m, ground) >= ratio) return m; }
  return to;
}

const INK: RGB = [12, 14, 17], PAPER: RGB = [246, 241, 231], WHITE: RGB = [255, 255, 255];

export interface Theme { accent: string; hot: string; onAccent: string; ink: string; paper: string; second: string; inkRgb: string; accentRgb: string }

/** Two circuits glow orange. The interface leads with the other colour of the second one, so every place has its own accent. */
const LEAD: Record<string, 'secondary'> = { shinkai: 'secondary' };

export function themeOf(def: TrackDef | undefined): Theme {
  const t = def?.theme ?? { primary: '#ffb35c', secondary: '#e4633a', ink: '#0d0f12', paper: '#f6f1e7' };
  let ink = parseHex(t.ink), paper = parseHex(t.paper);
  if (lum(ink) > lum(paper)) [ink, paper] = [paper, ink];
  // The interface ink stays near-black with only a tint of the track, so photos behind it keep their colour.
  while (lum(ink) > 0.012) ink = mix(ink, INK, 0.25);
  paper = ensure(paper, ink, WHITE, 13);
  const swap = !!def && LEAD[def.id] === 'secondary', lead = swap ? t.secondary : t.primary, other = swap ? t.primary : t.secondary;
  const accent = ensure(parseHex(lead), ink, PAPER, 5.5);
  const onAccent = contrast(accent, ink) >= contrast(accent, paper) ? ink : paper;
  return {
    accent: toHex(accent), hot: toHex(mix(accent, WHITE, 0.72)), onAccent: toHex(onAccent),
    ink: toHex(ink), paper: toHex(paper), second: toHex(ensure(parseHex(other), ink, PAPER, 4.5)),
    inkRgb: ink.map(Math.round).join(' '), accentRgb: accent.map(Math.round).join(' '),
  };
}

export function applyTheme(el: HTMLElement, t: Theme): void {
  const s = el.style;
  s.setProperty('--accent', t.accent); s.setProperty('--hot', t.hot); s.setProperty('--on-accent', t.onAccent);
  s.setProperty('--ink', t.ink); s.setProperty('--paper', t.paper); s.setProperty('--second', t.second);
  s.setProperty('--ink-rgb', t.inkRgb); s.setProperty('--accent-rgb', t.accentRgb);
}
