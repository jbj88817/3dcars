/**
 * Printed graphics: race numbers and original sponsor marks, drawn once per car+livery into one atlas.
 * Atlas (v down): 0..0.4 top view, 0.4..0.7 right side, 0.7..1 left side; u runs nose → tail over 2 * L metres.
 */
import * as THREE from 'three';
import type { Livery } from '../core/types';
import expanded from '@fontsource/special-gothic-expanded-one/files/special-gothic-expanded-one-latin-400-normal.woff2?url';
import condensed from '@fontsource/special-gothic-condensed-one/files/special-gothic-condensed-one-latin-400-normal.woff2?url';
import { designOf } from './liveries';

const L = 2.7, W = 1.1, H = 1.6;
const NUM = 'AGCarNumber', TXT = 'AGCarText';

let fonts: Promise<void> | null = null;
export function loadDecalFonts(): Promise<void> {
  return fonts ??= (async () => {
    const f = [new FontFace(NUM, `url(${expanded})`), new FontFace(TXT, `url(${condensed})`)];
    await Promise.all(f.map((x) => x.load().then((y) => document.fonts.add(y), () => {})));
  })();
}

/** Where a car wants its graphics. Metres in car space (three.js axes: z < 0 is the nose). */
export interface DecalLayout {
  /** Race numbers seen from above: size = digit height, dir 1 reads from behind, -1 from the front. */
  top?: { x: number; z: number; size: number; dir?: 1 | -1 }[];
  side?: { z: number; y: number; size: number }[];
  /** Side graphics start this far from the centre line (metres), so an inner hull stays clean. */
  sideFrom?: number;
  topText?: { x: number; z: number; size: number; dir?: 1 | -1 | 90 | -90; s: 0 | 1 | 2 }[];
  sideText?: { z: number; y: number; size: number; s: 0 | 1 | 2; slant?: number }[];
}

type Ctx = CanvasRenderingContext2D;

// The atlas stores masks, not colours: red = digits, green = number plate, blue = lettering. The shader tints them, which
// keeps edges clean through mipmapping.
const DIGIT = '#f00', PLATE = '#0f0', TEXT = '#00f';

function number(c: Ctx, n: string, size: number, l: Livery) {
  const d = designOf(l);
  c.font = `${size * 1.36}px ${NUM}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  const w = c.measureText(n).width;
  if (d.num.plate !== 'none') {
    c.fillStyle = PLATE;
    if (d.num.plate === 'disc') { c.beginPath(); c.arc(0, 0, Math.max(size * 0.86, w * 0.62), 0, 7); c.fill(); }
    else { const pw = w + size * 0.5, ph = size * 1.5; c.beginPath(); c.moveTo(-pw / 2 + size * 0.14, -ph / 2); c.lineTo(pw / 2 + size * 0.14, -ph / 2); c.lineTo(pw / 2 - size * 0.14, ph / 2); c.lineTo(-pw / 2 - size * 0.14, ph / 2); c.fill(); }
  }
  c.fillStyle = DIGIT; c.fillText(n, 0, size * 0.49);
}

/** Little marks in front of the names, all made of circles and bars. */
function mark(c: Ctx, name: string, s: number) {
  const k = [...name].reduce((a, q) => (a * 31 + q.charCodeAt(0)) >>> 0, 7) % 6, r = s * 0.46; c.beginPath();
  if (k === 0) { c.arc(0, 0, r, 0, 7); c.arc(r * 0.35, 0, r * 0.5, 7, 0, true); }
  else if (k === 1) { for (let i = 0; i < 3; i++) c.rect(-r + i * r * 0.72, -r + i * r * 0.45, r * 0.44, 2 * r - i * r * 0.9); }
  else if (k === 2) { c.moveTo(0, -r); c.lineTo(r, 0); c.lineTo(0, r); c.lineTo(-r, 0); c.closePath(); c.moveTo(0, -r * 0.4); c.lineTo(-r * 0.4, 0); c.lineTo(0, r * 0.4); c.lineTo(r * 0.4, 0); c.closePath(); }
  else if (k === 3) { c.arc(0, r * 0.5, r, Math.PI, 0); c.closePath(); c.rect(-r, r * 0.66, 2 * r, r * 0.26); }
  else if (k === 4) { c.moveTo(-r, r); c.lineTo(0, -r); c.lineTo(r, r); c.lineTo(r * 0.45, r); c.lineTo(0, -r * 0.05); c.lineTo(-r * 0.45, r); c.closePath(); }
  else { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; c.moveTo(Math.cos(a) * r * 0.62 + r * 0.32, Math.sin(a) * r * 0.62); c.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.32, 0, 7); } }
  c.fill();
}

function text(c: Ctx, name: string, size: number) {
  c.font = `${size * 1.4}px ${TXT}`; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillStyle = TEXT;
  const w = c.measureText(name).width, tot = w + size * 1.35;
  c.save(); c.translate(-tot / 2 + size * 0.5, 0); mark(c, name, size * 1.05); c.restore();
  c.fillText(name, -tot / 2 + size * 1.35, size * 0.5);
}

export function makeDecals(l: Livery, layout: DecalLayout, res: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = res; cv.height = res;
  const c = cv.getContext('2d')!, d = designOf(l), n = String(l.number ?? '');
  c.fillStyle = '#000'; c.fillRect(0, 0, res, res);
  const kx = res / (2 * L);
  // top: canvas x = z, canvas y = x. Local frame after the transform: +x right, +y towards the tail (reads from behind).
  const top = (x: number, z: number, dir: number, fn: () => void) => {
    const ky = (res * 0.4) / (2 * W); c.save(); c.setTransform(0, ky, kx, 0, (z + L) * kx, (x + W) * ky);
    c.rotate(dir === -1 ? Math.PI : dir === 90 ? Math.PI / 2 : dir === -90 ? -Math.PI / 2 : 0); fn(); c.restore();
  };
  // sides: right flank reads with the nose to the right, left flank with the nose to the left
  const side = (z: number, y: number, slant: number, fn: () => void) => {
    const ky = (res * 0.3) / H;
    for (const s of [1, -1]) {
      const v0 = s > 0 ? 0.7 : 1.0; c.save(); c.beginPath(); c.rect(0, (v0 - 0.3) * res, res, 0.3 * res); c.clip();
      c.setTransform(-s * kx, 0, 0, ky, (z + L) * kx, v0 * res - y * ky); c.transform(1, 0, slant, 1, 0, 0); fn(); c.restore();
    }
  };
  if (n) {
    for (const t of layout.top ?? []) top(t.x, t.z, t.dir ?? 1, () => number(c, n, t.size, l));
    for (const t of layout.side ?? []) side(t.z, t.y, 0, () => number(c, n, t.size, l));
  }
  for (const t of layout.topText ?? []) top(t.x, t.z, t.dir ?? 1, () => text(c, d.sponsors[t.s], t.size));
  for (const t of layout.sideText ?? []) side(t.z, t.y, t.slant ?? 0, () => text(c, d.sponsors[t.s], t.size));
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace; tex.flipY = false; tex.anisotropy = 8;
  tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
export const DECAL_FIT: [number, number, number] = [L, W, H];
