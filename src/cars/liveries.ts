/**
 * Liveries. The shared `Livery` carries the colours the rest of the game needs; the drawing (flat colour layers wrapped
 * around the body, plus printed decals) lives in DESIGNS, keyed by livery id.
 * Layer space: q = (|x| / half width, y / height, z / half length), z = -1 at the nose, +1 at the tail.
 */
import type { Livery } from '../core/types';

export const LAYERS = 6;
export interface Layer {
  /** Coverage runs where lo < dot(q, dir) + off < hi. */
  dir: [number, number, number]; off?: number; lo: number; hi: number;
  /** Repeating bars inside the band. For halftone, period = dot pitch in metres; for contours, duty = line width. */
  period?: number; duty?: number;
  /** Keep only where dot(q, mask.xyz) + mask.w > 0. */
  mask?: [number, number, number, number];
  /** 0 base, 1 accent, 2 ink, 3 bare carbon */
  color: 0 | 1 | 2 | 3;
  /** 0 band, 2 halftone, 3 contours */
  mode?: 0 | 2 | 3;
  /** Limits on the surface normal's y, e.g. [0.3, 2] = upward faces only. */
  ny?: [number, number];
}
export interface Design {
  ink: string; shift?: string; layers: Layer[];
  /** Race number colours; plate 'none' prints the bare digits. */
  num: { color: 'base' | 'accent' | 'ink'; plate: 'none' | 'disc' | 'slab'; plateColor?: 'base' | 'accent' | 'ink' };
  print: 'accent' | 'ink' | 'base';
  sponsors: [string, string, string];
}

const X: [number, number, number] = [1, 0, 0], Z: [number, number, number] = [0, 0, 1];
/** Centre stripe of half width w (in half-car-widths). */
const spine = (w: number, color: Layer['color'], a = 0): Layer => ({ dir: X, lo: a, hi: a + w, color, ny: [0.18, 2] });
/** Everything behind a raked line. */
const rake = (at: number, k: number, color: Layer['color'], hi = 9): Layer => ({ dir: [0, k, 1], lo: at, hi, color });

const DESIGNS: Record<string, Design> = {
  signal: {
    ink: '#14110f', num: { color: 'ink', plate: 'disc', plateColor: 'accent' }, print: 'accent', sponsors: ['HALDEN OPTICS', 'TIDEWORKS', 'NINE MILE'],
    layers: [spine(0.17, 1), spine(0.018, 1, 0.20), { dir: [0, 1, 0.10], lo: -1, hi: 0.20, color: 2 }],
  },
  pelagic: {
    ink: '#062129', num: { color: 'accent', plate: 'disc', plateColor: 'ink' }, print: 'accent', sponsors: ['PELAGIC', 'KITE FREIGHT', 'AXIOM COFFEE'],
    layers: [{ dir: [0, -0.75, 1], lo: 0.34, hi: 0.44, color: 1 }, { dir: [0, -0.75, 1], lo: 0.265, hi: 0.305, color: 1 }, { dir: [0, -0.75, 1], lo: 0.22, hi: 0.234, color: 1 }, { dir: [0, 1, 0.05], lo: -1, hi: 0.17, color: 2 }],
  },
  marshal: {
    ink: '#0c2a1e', num: { color: 'base', plate: 'disc', plateColor: 'accent' }, print: 'accent', sponsors: ['ORBITAL RUBBER', 'MARSHAL & CO', 'SOLSTICE'],
    layers: [{ dir: X, lo: 0.11, hi: 0.30, color: 1, ny: [0.18, 2] }, { dir: X, lo: 0.335, hi: 0.355, color: 1, ny: [0.18, 2] }, { dir: [0, 1, 0.10], lo: -1, hi: 0.27, color: 1 }, { dir: [0, 1, 0.10], lo: 0.295, hi: 0.315, color: 1 }],
  },
  oxblood: {
    ink: '#1b0509', shift: '#7a1650', num: { color: 'accent', plate: 'none' }, print: 'accent', sponsors: ['LUMEN & SONS', 'NINE MILE', 'HALDEN OPTICS'],
    layers: [{ dir: X, lo: 0.0, hi: 0.028, color: 1, ny: [0.18, 2] }, { dir: [0, 1, 0.12], lo: 0.235, hi: 0.252, color: 1 }, { dir: [0, 1, 0.12], lo: -1, hi: 0.225, color: 2 }],
  },
  cirrus: {
    ink: '#f2d230', num: { color: 'ink', plate: 'none' }, print: 'accent', sponsors: ['CIRRUS AIR', 'TIDEWORKS', 'AXIOM COFFEE'],
    layers: [{ dir: [0, -0.9, 1], lo: -9, hi: -0.62, color: 1 }, { dir: [0, -0.9, 1], lo: -0.60, hi: -0.545, color: 2 }, { dir: [0, -0.9, 1], lo: -0.525, hi: -0.49, color: 1 }, { dir: X, lo: 0, hi: 0.13, color: 1, ny: [0.18, 2] }, { dir: [0, 1, 0.08], lo: -1, hi: 0.19, color: 1 }],
  },
  ochre: {
    ink: '#f1e7cf', num: { color: 'accent', plate: 'slab', plateColor: 'ink' }, print: 'accent', sponsors: ['DUNE RADIO', 'KITE FREIGHT', 'ORBITAL RUBBER'],
    layers: [{ dir: Z, lo: -9, hi: -0.42, color: 1, mask: [0.55, 0, -1, -0.62] }, { dir: X, lo: 0, hi: 0.20, color: 1, ny: [0.18, 2] }, { dir: X, lo: 0.225, hi: 0.242, color: 2, ny: [0.18, 2] }, { dir: [0, 1, 0], lo: -1, hi: 0.23, color: 1 }, { dir: [0, 1, 0], lo: 0.25, hi: 0.264, color: 2 }],
  },
  midnight: {
    ink: '#e8483a', num: { color: 'accent', plate: 'none' }, print: 'accent', sponsors: ['MIDNIGHT OIL', 'LUMEN & SONS', 'PELAGIC'],
    layers: [{ dir: [0.55, 0, 1], lo: 0.40, hi: 1.7, period: 0.14, duty: 0.09, color: 1, ny: [0.42, 2] }, { dir: X, lo: 0.0, hi: 0.05, color: 2, ny: [0.18, 2] }, { dir: [0, 1, 0.1], lo: -1, hi: 0.2, color: 1 }, { dir: [0, 1, 0.1], lo: 0.222, hi: 0.236, color: 2 }],
  },
  verdigris: {
    ink: '#17302a', num: { color: 'accent', plate: 'none' }, print: 'accent', sponsors: ['FERN & FORGE', 'SOLSTICE', 'NINE MILE'],
    layers: [{ dir: Z, lo: -2, hi: 2, duty: 0.10, color: 2, mode: 3 }, { dir: [0, 1, 0.08], lo: -1, hi: 0.2, color: 2 }],
  },
  hazard: {
    ink: '#16181b', num: { color: 'ink', plate: 'slab', plateColor: 'accent' }, print: 'ink', sponsors: ['HAZARD CREW', 'ORBITAL RUBBER', 'DUNE RADIO'],
    layers: [{ dir: [0.62, 0, 1], lo: 0.52, hi: 1.24, period: 0.24, duty: 0.5, color: 2 }, { dir: [0.62, 0, 1], lo: 0.46, hi: 0.49, color: 1 }, { dir: [0, 1, 0], lo: -1, hi: 0.2, color: 2 }],
  },
  coral: {
    ink: '#5a1f2c', shift: '#ffc0d0', num: { color: 'accent', plate: 'none' }, print: 'accent', sponsors: ['CORAL BAY', 'CIRRUS AIR', 'AXIOM COFFEE'],
    layers: [{ dir: [0, 1, 0.30], lo: -2, hi: 0.36, color: 1 }, { dir: [0, 1, 0.30], lo: 0.385, hi: 0.405, color: 1 }, { dir: [0, 1, 0.05], lo: -1, hi: 0.17, color: 2 }],
  },
  weave: {
    ink: '#c9341f', num: { color: 'accent', plate: 'none' }, print: 'accent', sponsors: ['HALDEN OPTICS', 'ORBITAL RUBBER', 'SOLSTICE'],
    layers: [{ dir: X, lo: 0.0, hi: 0.045, color: 1, ny: [0.18, 2] }, { dir: [0, -0.6, 1], lo: 0.70, hi: 0.735, color: 2 }, { dir: [0, -0.6, 1], lo: 0.75, hi: 0.765, color: 2 }],
  },
  scarab: {
    ink: '#07140f', shift: '#5a3bb0', num: { color: 'accent', plate: 'none' }, print: 'accent', sponsors: ['LUMEN & SONS', 'FERN & FORGE', 'MIDNIGHT OIL'],
    layers: [{ dir: X, lo: 0.17, hi: 0.19, color: 1, ny: [0.18, 2] }, { dir: [0, 1, 0.10], lo: -1, hi: 0.21, color: 3 }, { dir: [0, 1, 0.10], lo: 0.21, hi: 0.225, color: 1 }],
  },
  quicksilver: {
    ink: '#101214', num: { color: 'accent', plate: 'none' }, print: 'accent', sponsors: ['QUICKSILVER', 'CIRRUS AIR', 'HALDEN OPTICS'],
    layers: [{ dir: X, lo: 0.0, hi: 0.10, color: 1, ny: [0.18, 2] }, { dir: X, lo: 0.125, hi: 0.137, color: 1, ny: [0.18, 2] }, { dir: [0, 1, 0.08], lo: -1, hi: 0.2, color: 3 }],
  },
  laurel: {
    ink: '#f4efe2', num: { color: 'accent', plate: 'none' }, print: 'accent', sponsors: ['CHAMPION', 'SOLSTICE', 'LUMEN & SONS'],
    layers: [{ dir: X, lo: 0.0, hi: 0.12, color: 1, ny: [0.18, 2] }, { dir: X, lo: 0.145, hi: 0.16, color: 2, ny: [0.18, 2] }, { dir: [0, 1, 0.10], lo: -1, hi: 0.23, color: 3 }],
  },
  greenflash: {
    ink: '#f3f6e4', num: { color: 'accent', plate: 'slab', plateColor: 'ink' }, print: 'accent', sponsors: ['KITE FREIGHT', 'HAZARD CREW', 'CIRRUS AIR'],
    layers: [{ dir: [0, 0.35, -1], lo: 0.02, hi: 1.02, period: 0.062, color: 1, mode: 2 }, { dir: [0, 1, 0.06], lo: -1, hi: 0.25, color: 1 }, { dir: [0, 1, 0.06], lo: 0.27, hi: 0.283, color: 1 }],
  },
  wisteria: {
    ink: '#f6efe0', num: { color: 'accent', plate: 'disc', plateColor: 'ink' }, print: 'accent', sponsors: ['FERN & FORGE', 'CORAL BAY', 'LUMEN & SONS'],
    layers: [{ dir: [0.55, 0, -1], lo: 0.62, hi: 9, color: 1 }, { dir: [0.55, 0, -1], lo: 0.555, hi: 0.585, color: 2 }, { dir: [0.55, 0, -1], lo: 0.44, hi: 0.52, color: 1 }, { dir: X, lo: 0, hi: 0.035, color: 2, ny: [0.18, 2] }, { dir: [0, 1, 0.10], lo: -1, hi: 0.23, color: 1 }],
  },
  dazzle: {
    ink: '#e6168f', num: { color: 'base', plate: 'disc', plateColor: 'ink' }, print: 'ink', sponsors: ['MIDNIGHT OIL', 'QUICKSILVER', 'DUNE RADIO'],
    layers: [{ dir: [1.1, 0, 1], lo: -1.2, hi: -0.02, period: 0.20, duty: 0.5, color: 1 }, { dir: [-0.9, 0.5, 1], lo: 0.02, hi: 9, period: 0.25, duty: 0.5, color: 1 }, { dir: [0.25, 1, 0.35], lo: 0.30, hi: 0.86, period: 0.14, duty: 0.5, color: 1, mask: [0.8, 0, 0.5, -0.62], ny: [-2, 0.55] }, { dir: [0, 1, 0], lo: -1, hi: 0.19, color: 1 }],
  },
};

/**
 * Rules for the list: seen from 60 m behind, no two may share both a body colour and a lamp colour, and only Signal Seven wears
 * red lamps (red otherwise means braking). `node tools/blender/cars/liveries.mjs` measures it.
 */
export const liveries: Livery[] = [
  { id: 'signal', name: 'Signal Seven', base: '#d0180e', accent: '#f3ead6', glow: '#ff3018', finish: 'gloss', number: 7 },
  { id: 'pelagic', name: 'Pelagic Works', base: '#07838f', accent: '#efe6cc', glow: '#1ef2d6', finish: 'metallic', number: 31 },
  { id: 'marshal', name: 'Ivory Marshal', base: '#ebe4d2', accent: '#0f4a33', glow: '#3dff7a', finish: 'gloss', number: 4 },
  { id: 'cirrus', name: 'Cirrus', base: '#8fc3ea', accent: '#152a4d', glow: '#fff08c', finish: 'satin', number: 18 },
  { id: 'ochre', name: 'Ochre Works', base: '#f0b400', accent: '#17150f', glow: '#ffc800', finish: 'gloss', number: 22 },
  { id: 'hazard', name: 'Hazard Crew', base: '#ff6a00', accent: '#f4f1ea', glow: '#ff8a14', finish: 'satin', number: 66 },
  { id: 'midnight', name: 'Midnight Oil', base: '#1838a8', accent: '#c8d3e2', glow: '#4672ff', finish: 'metallic', number: 12 },
  { id: 'coral', name: 'Coral Bay', base: '#f58398', accent: '#fff1dd', glow: '#ff6fa6', finish: 'pearl', number: 51 },
  { id: 'greenflash', name: 'Green Flash', base: '#a4dc12', accent: '#12150d', glow: '#b4ff24', finish: 'gloss', number: 40, unlock: { stars: 3 } },
  { id: 'verdigris', name: 'Verdigris', base: '#74ab96', accent: '#f1ead8', glow: '#ff9c62', finish: 'satin', number: 9, unlock: { stars: 8 } },
  { id: 'oxblood', name: 'Oxblood', base: '#4c0820', accent: '#d58a52', glow: '#ffc45e', finish: 'pearl', number: 88, unlock: { stars: 10 } },
  { id: 'weave', name: 'Bare Weave', base: '#15171a', accent: '#e9ecef', glow: '#f2f6ff', finish: 'carbon', number: 1, unlock: { stars: 15 } },
  { id: 'wisteria', name: 'Wisteria', base: '#b08fe6', accent: '#2a1546', glow: '#dc8cff', finish: 'satin', number: 73, unlock: { stars: 18 } },
  { id: 'scarab', name: 'Scarab', base: '#07754c', accent: '#e2c069', glow: '#9a5cff', finish: 'pearl', number: 27, unlock: { stars: 21 } },
  { id: 'dazzle', name: 'Dazzle', base: '#eceae4', accent: '#0e1013', glow: '#ff28b4', finish: 'gloss', number: 14, unlock: { stars: 24 } },
  { id: 'quicksilver', name: 'Quicksilver', base: '#dfe3e6', accent: '#15181c', glow: '#1492ff', finish: 'chrome', number: 3, unlock: { stars: 28 } },
  { id: 'laurel', name: 'Laurel', base: '#dc9a30', accent: '#1a1612', glow: '#ffe6b4', finish: 'chrome', number: 1, unlock: { stars: 36 } },
];

/** Designs for ids we do not know (other modules may invent liveries) fall back to a plain spine stripe. */
export function designOf(l: Livery): Design {
  return DESIGNS[l.id] ?? { ink: '#101214', layers: [spine(0.14, 1)], num: { color: 'accent', plate: 'none' }, print: 'accent', sponsors: ['HALDEN OPTICS', 'TIDEWORKS', 'NINE MILE'] };
}
