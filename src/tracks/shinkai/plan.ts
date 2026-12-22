/** Lays the city out along the lap. Deterministic; everything solid is tested against the track corridor (path.ts). */
import * as THREE from 'three';
import { hex, PAL } from './city';
import type { C4, Field, P4 } from './field';
import type { LightGrid } from './light';
import { type At, type Path, rng } from './path';

type RGB = readonly [number, number, number];
const lin = (s: string): RGB => { const c = hex(s); return [c.r, c.g, c.b]; };
export const C = { orange: lin(PAL.orange), amber: lin(PAL.amber), candle: lin(PAL.candle), ivory: lin(PAL.ivory), jade: lin(PAL.jade), mint: lin(PAL.mint), crimson: lin(PAL.crimson), steel: lin(PAL.steel) };
const CROSS: RGB = [0, 0, 0];

/** Triangles outside the kit: pavements, plazas, ground. One mesh per stretch of road. */
export class Sheet {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; mat: number[] = []; idx: number[] = [];
  quad(p: number[][], n: number[], uv: number[][], m: number, ao = 255) { const b = this.pos.length / 3; for (let i = 0; i < 4; i++) { this.pos.push(p[i][0], p[i][1], p[i][2]); this.nor.push(n[0], n[1], n[2]); this.uv.push(uv[i][0], uv[i][1]); this.mat.push(m, ao, 0, 0); } this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  build(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('_mat', new THREE.BufferAttribute(new Uint8Array(this.mat), 4)); g.setIndex(this.idx); g.computeBoundingSphere(); return g; }
}
/** Rough coloured stand-ins that only the reflection cubemap sees. */
export class Proxy {
  pos: number[] = []; col: number[] = []; idx: number[] = [];
  quad(x: number, y: number, z: number, nx: number, nz: number, w: number, h: number, c: RGB, k: number) {
    const b = this.pos.length / 3, tx = nz * w / 2, tz = -nx * w / 2; this.pos.push(x - tx, y - h / 2, z - tz, x + tx, y - h / 2, z + tz, x + tx, y + h / 2, z + tz, x - tx, y + h / 2, z - tz); for (let i = 0; i < 4; i++) this.col.push(c[0] * k, c[1] * k, c[2] * k); this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setIndex(this.idx); return g; }
}
interface Disc { x: number; y: number; z: number; ax: number; az: number; r: number }
export interface Plan {
  field: Field; light: LightGrid; path: Path; sheets: Sheet[]; proxy: Proxy;
  /** x y z, size, rise, r g b strength */ steam: number[];
  /** top x y z, length, radius, r g b */ shafts: number[];
  /** lamp flares: x y z, size, r g b */ glows: number[];
  rail: { x: number; y: number; z: number; dx: number; dz: number; len: number }[];
  plaza: { x: number; y: number; z: number; r: number };
  shrine: { x: number; y: number; z: number };
  /** where the dancer stands: straight ahead at the end of the expressway */ stage: { x: number; y: number; z: number; r: number };
  /** hologram discs: centre, horizontal axis towards the cars, radius */ wheel: Disc; moon: Disc;
}

const RESI = ['resi0', 'resi1', 'resi2', 'gall0', 'gall1', 'mixed0', 'mixed1'], SLUM = ['slum0', 'slum1', 'slum2', 'stair0', 'resi1', 'gall0', 'scaf0', 'caps0'], WORK = ['tech0', 'tech1', 'offi0', 'caps0', 'slum1', 'scaf0'], OFFI = ['offi0', 'offi1', 'mixed0'];
const FOOD = ['shop_food0', 'shop_food1'], GLASS = ['shop_glass0', 'shop_glass1'], SHUT = ['shop_shut0', 'shop_shut1', 'shop_plain0'];
interface Street {
  /** pavement width, road edge to wall */ d: number | ((s: number) => number); /** storeys in modules of 9.9 m */ h: [number, number]; fams: string[]; shops: string[];
  /** share of lit windows, 1 = normal */ lit?: number; signs?: number; jade?: number; crimson?: number; people?: number; stalls?: number; clutter?: number; gap?: number; depth?: number; lamps?: number; quiet?: boolean; grand?: boolean; seed?: number;
}

export function plan(path: Path, field: Field, light: LightGrid, density: number): Plan {
  const P: Plan = { field, light, path, sheets: [], proxy: new Proxy(), steam: [], shafts: [], glows: [], rail: [], plaza: { x: 0, y: 0, z: 0, r: 0 }, shrine: { x: 0, y: 0, z: 0 }, stage: { x: 0, y: 0, z: 0, r: 0 }, wheel: { x: 0, y: 0, z: 0, ax: 1, az: 0, r: 1 }, moon: { x: 0, y: 0, z: 0, ax: 1, az: 0, r: 1 } };
  const m = (n: string, d = 0) => path.m(n, d), A: At = path.at(0), B: At = path.at(0);
  const F = path.track.makeFrame(); let r = rng(1); const pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length) % a.length], U = (a: number, b: number) => a + (b - a) * r(), seed = () => Math.floor(r() * 255), chance = (p: number) => r() < p;
  const lampLight = (x: number, y: number, z: number, c: RGB, k: number, reach: number, dx = 0, dy = 0, dz = 0) => light.add(x, y, z, c[0] * k, c[1] * k, c[2] * k, reach, dx, dy, dz);
  const signColor = (jade: number, crimson: number): RGB => { const t = r(); return t < crimson ? C.crimson : t < crimson + jade ? (chance(0.7) ? C.jade : C.mint) : chance(0.42) ? C.orange : chance(0.6) ? C.amber : C.ivory; };

  /** Vertical sign standing off a wall. (nx, nz) = wall normal. */
  const blade = (x: number, y: number, z: number, nx: number, nz: number, w: number, h: number, c: RGB, style?: number, cell?: number, k = 1.3) => {
    const st = style ?? (chance(0.5) ? 0 : chance(0.72) ? 1 : 2), yaw = Math.atan2(-nz, nx); field.add('sign_blade', x + nx * 0.35, y, z + nz * 0.35, yaw, [seed(), st, 0, cell ?? Math.floor(r() * 32)], [c[0], c[1], c[2], k], w, h, 0.28);
    const p = st === 1 ? 1.5 : 1.0; lampLight(x + nx * (w * 0.6 + 0.5), y, z + nz * (w * 0.6 + 0.5), c, p * k * Math.sqrt(w * h) * 0.55, 13 + h * 0.8); P.proxy.quad(x + nx * w * 0.6, y, z + nz * w * 0.6, nz, -nx, w, h, c, p); P.proxy.quad(x + nx * w * 0.6, y, z + nz * w * 0.6, -nz, nx, w, h, c, p);
  };
  /** Sign flat on a wall. */
  const flat = (x: number, y: number, z: number, nx: number, nz: number, w: number, h: number, c: RGB, style: number, cell: number, k = 1.2) => {
    field.add('sign_flat', x, y, z, Math.atan2(nx, nz), [seed(), style, 0, cell], [c[0], c[1], c[2], k], w, h, 0.25); lampLight(x + nx * 1.5, y, z + nz * 1.5, c, (style === 1 ? 1.5 : 0.9) * k * Math.sqrt(w * h) * 0.5, 11 + Math.sqrt(w * h) * 1.4, nx, 0, nz); P.proxy.quad(x + nx * 0.3, y, z + nz * 0.3, nx, nz, w, h, c, style === 1 ? 1.4 : 0.7);
  };
  /** Animated advert. */
  const advert = (x: number, y: number, z: number, nx: number, nz: number, w: number, h: number, c: RGB, k = 1) => {
    field.add('screen_flat', x, y, z, Math.atan2(nx, nz), [seed(), w / h, 0, 0], [c[0], c[1], c[2], 1], w, h, 0.5); lampLight(x + nx * 3, y, z + nz * 3, c, 2.2 * k, 24 + Math.max(w, h) * 1.1, nx, 0, nz); lampLight(x + nx * 3, y - h * 0.3, z + nz * 3, c, 1.4 * k, 20 + w * 0.6, nx, 0, nz); P.proxy.quad(x + nx * 0.6, y, z + nz * 0.6, nx, nz, w, h, c, 1.1);
  };
  const lampPost = (s: number, side: number, off = 1.4, c: RGB = C.amber, k = 6.5) => {
    path.at(s, side, A); const q = side * (A.half + off), x = A.x + A.rx * q, z = A.z + A.rz * q, nx = -A.rx * side, nz = -A.rz * side; if (path.hits(x, z, 0.2, 0.2, 0, A.ey + 2.5, A.ey + 8, 0.05)) return;
    field.add('lamp_post', x, A.ey - 0.3, z, Math.atan2(nx, nz), [seed(), 0, 0, 0], c === C.amber ? undefined : [c[0], c[1], c[2], 1]); lampLight(x + nx * 2.7, A.ey + 8.2, z + nz * 2.7, c, k, 25, 0, -1, 0); P.proxy.quad(x + nx * 2.7, A.ey + 8.3, z + nz * 2.7, nx, nz, 3.4, 1.5, c, 5); P.glows.push(x + nx * 2.7, A.ey + 8.6, z + nz * 2.7, 2.6, c[0], c[1], c[2]); P.shafts.push(x + nx * 2.7, A.ey + 8.55, z + nz * 2.7, 8.6, 3.6, c[0] * 0.5, c[1] * 0.5, c[2] * 0.5);
  };
  const person = (x: number, y: number, z: number, yaw: number) => field.add(`person${pick([0, 0, 1, 2, 3])}`, x, y, z, yaw, [seed(), 0, 0, 0], undefined, U(0.94, 1.06));

  const roofTop = (x: number, y: number, z: number, yaw: number, w: number, d: number, tall: boolean) => {
    const c = Math.cos(yaw), n = Math.sin(yaw), at = (lx: number, lz: number): [number, number] => [x + lx * c + lz * n, z - lx * n + lz * c], t = r(), [a, b] = at(U(-w * 0.2, w * 0.2), U(-d * 0.25, d * 0.2));
    const name = t < 0.26 ? 'water_tower' : t < 0.5 ? 'roof_ac' : t < 0.68 ? 'stair_head' : t < 0.8 ? 'tank_row' : t < 0.9 ? 'mast' : 'greenhouse'; const hy = name === 'mast' ? 21 : name === 'water_tower' ? 9 : 5; if (!tall && path.hits(a, b, 3.6, 3.6, yaw, y, y + hy)) return; field.add(name, a, y, b, yaw + (chance(0.3) ? Math.PI / 2 : 0), [seed(), 0, 1, 0]);
    if (name === 'greenhouse') lampLight(a, y + 2, b, C.candle, 2.2, 16);
  };
  /** A building column: facade modules, mass behind them, roof. Returns its top. */
  const column = (x: number, z: number, nx: number, nz: number, y0: number, n: number, o: { fams: string[]; sd: number; lit: number; depth: number; shop?: string | null; base?: number; acc?: C4; roof?: boolean; jitter?: number; grid?: number; setback?: boolean }): number => {
    const yaw = Math.atan2(nx, nz), D = o.depth, bx = x - nx * (D / 2 + 0.3), bz = z - nz * (D / 2 + 0.3), base = o.base ?? y0 - 8; let y = y0;
    if (o.shop !== null) { field.add(o.shop ?? 'shop_plain0', x, y, z, yaw, [o.sd, 0, 1, 0], o.acc); y += 5.4; }
    const limit = path.top(bx, bz, 6, D / 2 + 1.2, yaw, y, y + n * 9.9 + 3); let k = Math.min(n, Math.floor((limit - y) / 9.9)); if (k < 0) k = 0; let off = 0;
    for (let i = 0; i < k; i++) {
      if (o.setback && i >= 2 && i === k - 2) { field.add('ledge', x - nx * 1.6, y - 0.25, z - nz * 1.6, yaw, [o.sd, 0, 0, 0], undefined, 12.1, 0.5, 4.2); field.add('parapet', x + nx * 0.1, y + 0.2, z + nz * 0.1, yaw, [o.sd, 0, 0, 0]); off = 3.4; }
      field.add(o.fams[Math.floor(rr(o.sd * 13.7 + i * 3.1 + (chance(0.55) ? 0 : 5)) * o.fams.length)], x - nx * off, y, z - nz * off, yaw, [(o.sd + (chance(0.2) ? 40 : 0)) % 255, 0, o.lit, 0], o.acc); y += 9.9;
    }
    const H = y - base + (o.jitter ?? 0); field.add('box', bx - nx * 0.05, base, bz - nz * 0.05, yaw, [o.sd, 20, 0.8 * o.lit, o.grid ?? 0], undefined, 12.02, H, D);
    if (o.roof !== false) { field.add('parapet', x - nx * off, y, z - nz * off, yaw, [o.sd, 0, 0, 0]); if (chance(0.55)) roofTop(bx, y + (o.jitter ?? 0), bz, yaw, 12, D, false); }
    return y;
  };
  const rr = (v: number) => { const q = Math.sin(v * 12.9898) * 43758.5453; return q - Math.floor(q); };
  const fascia = (x: number, y: number, z: number, nx: number, nz: number, c: RGB) => { const st = chance(0.55) ? 1 : chance(0.5) ? 0 : 2; flat(x + nx * 1.36, y + 4.55, z + nz * 1.36, nx, nz, chance(0.5) ? 9.6 : 6.4, 1.5, c, st, 32 + Math.floor(r() * 16), 1.05); };

  /** A row of buildings along one side of the road. */
  const street = (side: number, s0: number, s1: number, o: Street) => {
    r = rng((o.seed ?? 1) * 977 + Math.round(s0) * 3 + (side > 0 ? 1 : 0)); const D = typeof o.d === 'number' ? () => o.d as number : o.d, q: { x: number; z: number }[] = [{ x: 0, z: 0 }, { x: 0, z: 0 }];
    const edge = (s: number, e: { x: number; z: number }) => { path.at(s, side, A); const k = side * (A.half + D(s)); e.x = A.x + A.rx * k; e.z = A.z + A.rz * k; }; let s = s0, fresh = true; edge(s, q[0]); let bl = 0, sd = seed(), n = 3, fams = o.fams, set = false, col = 0;
    while (s < s1) {
      let e = s, d = 0; do { e += 0.5; edge(e, q[1]); d = Math.hypot(q[1].x - q[0].x, q[1].z - q[0].z); } while (d < 12 && e < s1 + 40); const x = (q[0].x + q[1].x) / 2, z = (q[0].z + q[1].z) / 2, mid = (s + e) / 2; path.at(mid, side, A); let nx = -(q[1].z - q[0].z) / d * 1, nz = (q[1].x - q[0].x) / d; if (nx * A.rx * side + nz * A.rz * side > 0) { nx = -nx; nz = -nz; }
      path.at(s, side, B); const ya = B.ey; path.at(e, side, B); const yb = B.ey, y0 = Math.min(ya, yb) - 0.12;
      if (bl-- <= 0) { bl = Math.floor(U(1, 4.4)); sd = seed(); n = Math.round(U(o.h[0], o.h[1])); fams = chance(0.5) ? [pick(o.fams), pick(o.fams)] : o.fams; set = chance(0.35); }
      col++; const dep = o.depth ?? 15, bx = x - nx * dep / 2, bz = z - nz * dep / 2, ok = !path.hits(bx, bz, 5.6, dep / 2 - 0.5, Math.atan2(nx, nz), y0 + 0.5, y0 + 12), gap = chance(o.gap ?? 0.06);
      if (ok && !gap) {
        const jade = o.jade ?? 0.25, cr = o.crimson ?? 0.04, ac = signColor(jade, cr), shop = pick(o.shops), open = shop.includes('food') || shop.includes('glass') || shop.includes('arcade') || shop.includes('vend');
        const top = column(x, z, nx, nz, y0, n + (chance(0.3) ? 1 : 0), { fams, sd, lit: (o.lit ?? 1) * U(0.7, 1.25), depth: dep, shop, acc: [ac[0], ac[1], ac[2], 1], jitter: (col % 7) * 0.06, setback: set });
        if (open) lampLight(x + nx * 2.4, y0 + 2.6, z + nz * 2.4, shop.includes('food') ? C.candle : shop.includes('vend') ? C.steel : C.ivory, shop.includes('vend') ? 1.9 : 2.8, 13, nx, 0, nz), P.proxy.quad(x + nx * 0.4, y0 + 2.2, z + nz * 0.4, nx, nz, 10, 3.6, C.candle, 0.9);
        P.proxy.quad(x, (y0 + 5 + top) / 2, z, nx, nz, 12, Math.max(1, top - y0 - 5), C.candle, 0.05 * (o.lit ?? 1));
        const sg = o.signs ?? 0.6;
        if (fresh && top > y0 + 16) { // the end wall the traffic drives towards: a tall board, or neon on bare concrete
          const ux = (q[0].x - q[1].x) / d, uz = (q[0].z - q[1].z) / d, ex = x - nx * (dep * 0.5 + 0.6) + ux * (d / 2 + 0.7), ez = z - nz * (dep * 0.5 + 0.6) + uz * (d / 2 + 0.7), big = signColor(jade, cr), ph = Math.min(top - y0 - 9, 15), pw = Math.min(dep - 4, ph * 0.72); field.add('wall_lamp', ex, y0 + 5 + ph + 1, ez, Math.atan2(ux, uz), [seed(), 0, 0, 0]);
          if (chance(0.7)) advert(ex, y0 + 6 + ph / 2, ez, ux, uz, pw, ph, big, 1.2); else { flat(ex, y0 + 6 + ph * 0.6, ez, ux, uz, 6, 6, big, 0, 48 + Math.floor(r() * 16), 1.5); flat(ex, y0 + 6 + ph * 0.6 - 4.6, ez, ux, uz, 9, 2.25, big, 0, 32 + Math.floor(r() * 16), 1.4); }
        }
        if (open && chance(0.35 + sg * 0.6)) fascia(x, y0, z, nx, nz, ac);
        else if (!open && !o.quiet && chance(0.5)) { field.add('wall_lamp', x + nx * 1.0, y0 + 4.3, z + nz * 1.0, Math.atan2(nx, nz), [seed(), 0, 0, 0]); lampLight(x + nx * 2.2, y0 + 4.2, z + nz * 2.2, C.amber, 2.6, 12, 0, -1, 0); P.glows.push(x + nx * 2.05, y0 + 4.36, z + nz * 2.05, 0.9, ...C.amber); }
        const tx = nz, tz = -nx;
        for (let k = 0; k < 3; k++) if (chance(sg * [0.95, 0.55, 0.3][k])) { const h = U(3.6, 7.5) * (k === 0 ? 1 : 1.15), w = h * U(0.24, 0.3), y = y0 + 6.5 + h / 2 + k * U(6, 9); if (y + h / 2 < top - 1) { const e2 = U(-5.6, 5.6), wx = x + tx * e2 + nx * 1.5, wz = z + tz * e2 + nz * 1.5; if (!path.hits(wx + nx * w / 2, wz + nz * w / 2, w / 2, 0.3, Math.atan2(-nz, nx), y - h / 2, y + h / 2)) blade(wx, y, wz, nx, nz, w, h, signColor(jade, cr)); } }
        if (chance(sg * 0.22) && top > y0 + 24) { const w = U(6.5, 9.5), big = signColor(jade, cr), y = U(y0 + 17, Math.min(top - 5, y0 + 34)); if (chance(0.55)) advert(x + nx * 1.9, y, z + nz * 1.9, nx, nz, w, w * U(0.6, 1.3), big); else flat(x + nx * 1.9, y, z + nz * 1.9, nx, nz, 5, 5, big, chance(0.6) ? 0 : 1, 48 + Math.floor(r() * 16)); }
        if (chance(0.3) && top < y0 + 60) { const cc = signColor(jade, cr); if (chance(sg * 0.55)) { field.add('billboard', x - nx * 5, top, z - nz * 5, Math.atan2(nx, nz), [seed(), 0, 0, 0], undefined, 0.72); const f = chance(0.5); if (f) flat(x - nx * 4.5, top + 4.9, z - nz * 4.5, nx, nz, 11.5, 2.9, cc, 0, 32 + Math.floor(r() * 16), 1.5); else advert(x - nx * 4.5, top + 4.9, z - nz * 4.5, nx, nz, 11, 5.4, cc, 0.8); } }
      } else if (ok) { // an alley: light at its end, washing, steam
        path.at(mid, side, A); lampLight(x - nx * 8, y0 + 4, z - nz * 8, chance(0.4) ? C.jade : C.candle, 3.4, 18); P.steam.push(x - nx * 6, y0 + 1, z - nz * 6, 7, 1, 0.9, 0.7, 0.5); field.add('cables0', x - nx * 5, y0 + 12, z - nz * 5, Math.atan2(nx, nz), [seed(), 0, 0, 0], undefined, 0.48, 1, 1); field.add('foot_bridge', x - nx * 9, y0 + 15.3, z - nz * 9, Math.atan2(nx, nz), [seed(), 0, 0, 0], undefined, 0.42, 1, 1); if (chance(0.6)) field.add('foot_bridge', x - nx * 15, y0 + 25.2, z - nz * 15, Math.atan2(nx, nz), [seed(), 0, 0, 0], undefined, 0.42, 1, 1); field.add('box', x - nx * 30, y0 - 8, z - nz * 30, Math.atan2(nx, nz), [sd, 20, 1, 0], undefined, 12, 60, 10);
      }
      fresh = !ok || gap;
      // the pavement in front of it
      const w = D(mid), put = (t: number, off: number): [number, number, number] => { path.at(s + (e - s) * t, side, A); const k = side * (A.half + off); return [A.x + A.rx * k, A.ey - 0.12, A.z + A.rz * k]; }, face = Math.atan2(nx, nz), room = w > 3;
      if (room && ok) {
        const np = density * (o.people ?? 0.5) * 5; for (let i = 0; i < np; i++) if (chance(0.62)) { const p = put(r(), U(1.35, Math.min(w - 0.9, 4.6))); person(p[0], p[1], p[2], face + (p[0] % 1 > 0.5 || chance(0.6) ? U(-0.5, 0.5) : U(1, 5))); }
        if (chance((o.stalls ?? 0) * density)) { const p = put(U(0.2, 0.8), Math.max(1.9, w - 2.5)); field.add(chance(0.5) ? 'stall0' : 'stall1', p[0], p[1], p[2], face, [seed(), 0, 0, 0]); lampLight(p[0] + nx, p[1] + 2, p[2] + nz, C.candle, 2.4, 9); }
        if (chance((o.clutter ?? 0.4) * density)) { const p = put(r(), w - 0.8); field.add(chance(0.5) ? 'clutter0' : 'clutter1', p[0], p[1], p[2], face, [seed(), 0, 0, 0]); }
        if (chance(0.22 * density)) { const p = put(r(), U(1.6, 2.4)); field.add('scooter', p[0], p[1], p[2], face + U(-0.6, 0.6) + 1.57, [seed(), 0, 0, 0], chance(0.4) ? [...C.jade, 1] : [...C.crimson, 1]); }
        if (chance(0.1)) { const p = put(r(), 1.5); field.add('hydro', p[0], p[1], p[2], 0, [seed(), 0, 0, 0]); P.steam.push(p[0], p[1] + 2.8, p[2], 4.5, 1.6, 0.85, 0.8, 0.75); }
      }
      s = e; q[0].x = q[1].x; q[0].z = q[1].z;
    }
  };

  /** Pavement ribbon between the road edge and the walls. */
  const pave = (side: number, s0: number, s1: number, d: number | ((s: number) => number), mat = 15) => {
    const D = typeof d === 'number' ? () => d : d; let sh = new Sheet(), last: number[] | null = null, n = 0;
    for (let s = s0; s <= s1 + 0.01; s += 4) {
      path.at(s, side, A); const a = side * (A.half + 0.35), b = side * (A.half + D(s)), y = A.ey - 0.12, now = [A.x + A.rx * a, y - 0.1, A.z + A.rz * a, A.x + A.rx * b, y, A.z + A.rz * b, s];
      if (last) { const p = side > 0 ? [[last[0], last[1], last[2]], [last[3], last[4], last[5]], [now[3], now[4], now[5]], [now[0], now[1], now[2]]] : [[last[3], last[4], last[5]], [last[0], last[1], last[2]], [now[0], now[1], now[2]], [now[3], now[4], now[5]]]; const ux = p[1][0] - p[0][0], uy = p[1][1] - p[0][1], uz = p[1][2] - p[0][2], vx = p[3][0] - p[0][0], vy = p[3][1] - p[0][1], vz = p[3][2] - p[0][2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; p.reverse(); } sh.quad(p, [nx, ny, nz], p.map((k) => [k[0], k[2]]), mat); if (++n >= 45) { P.sheets.push(sh); sh = new Sheet(); n = 0; } }
      last = now;
    }
    if (sh.idx.length) P.sheets.push(sh);
  };

  /** Something hung from wall to wall. */
  const across = (name: string, s: number, h: number, wall: number, span: number, p: P4 = [seed(), 0, 1, 0], c?: C4) => { path.at(s, 1, A); const w = 2 * (A.half + wall); field.add(name, A.x, A.y + h, A.z, Math.atan2(A.rx, A.rz) - Math.PI / 2, p, c, w / span, 1, 1); return A; };
  const lanterns = (s0: number, s1: number, step: number, wall: number, h: [number, number]) => { for (let s = s0; s < s1; s += step * U(0.8, 1.2)) { const y = U(h[0], h[1]), jade = chance(0.12), c = jade ? C.jade : C.orange; across(chance(0.6) ? 'lantern_string' : 'lantern_string2', s, y, wall, 26, [seed(), 0, 1, 0], jade ? [...C.jade, 1] : undefined); const w = A.half + wall; for (const k of [-0.62, 0, 0.62]) lampLight(A.x + A.rx * w * k, A.y + y - 2.2, A.z + A.rz * w * k, c, 1.7, 17); P.proxy.quad(A.x, A.y + y - 2, A.z, -A.rz, A.rx, w * 1.6, 0.8, c, 1.6); P.proxy.quad(A.x, A.y + y - 2, A.z, A.rz, -A.rx, w * 1.6, 0.8, c, 1.6); } };
  const wires = (s0: number, s1: number, step: number, wall: number, h: [number, number]) => { for (let s = s0; s < s1; s += step * U(0.7, 1.3)) across(chance(0.5) ? 'cables0' : 'cables1', s, U(h[0], h[1]), wall, 26); };
  const bridges = (list: [number, number, string][], wall: number) => { for (const [s, h, n] of list) { across(n, s, h, wall, 30, [seed(), 0, 1, 0]); lampLight(A.x, A.y + h - 1.5, A.z, C.ivory, 1.4, 15, 0, -1, 0); } };

  /** Lit fins at the edge of the road: they beat past the car. */
  const fins = (side: number, s0: number, s1: number, step: number, h: number, c: RGB, k = 1) => { for (let s = s0, i = 0; s < s1; s += step, i++) { path.at(s, side, A); const q = side * (A.half + 1.6), x = A.x + A.rx * q, z = A.z + A.rz * q, yaw = Math.atan2(A.rx, A.rz) - Math.PI / 2, y = A.ey - 0.4; field.add('ledge', x, y, z, yaw, [30, 0, 0, 0], undefined, 0.16, h + 0.4, 0.3); field.add('light_bar', x - A.rx * side * 0.13, y + h * 0.5 + 0.9, z - A.rz * side * 0.13, yaw, [0, 0, 0, 0], [...c, k], 0.09, h - 1.6, 0.1); lampLight(x - A.rx * side * 2.4, y + h * 0.6, z - A.rz * side * 2.4, c, 1.3 * k, 10); } };
  /** A light tube from wall to wall, or a free frame on two posts. */
  const tube = (s: number, h: number, wall: number, c: RGB, posts: boolean, k = 1) => { path.at(s, 1, A); const yaw = Math.atan2(A.rx, A.rz) - Math.PI / 2, w = A.half + wall; field.add('ledge', A.x, A.y + h + 0.1, A.z, yaw, [30, 0, 0, 0], undefined, 2 * w + 0.4, 0.34, 0.5); field.add('light_bar', A.x, A.y + h, A.z, yaw, [0, 0, 0, 0], [...c, k], 2 * w - 1, 0.15, 0.2); for (const q of [-0.66, 0, 0.66]) lampLight(A.x + A.rx * w * q, A.y + h - 1, A.z + A.rz * w * q, c, 2.6 * k, 21, 0, -1, 0); P.proxy.quad(A.x, A.y + h, A.z, -A.rz, A.rx, w * 2, 0.7, c, 2); P.proxy.quad(A.x, A.y + h, A.z, A.rz, -A.rx, w * 2, 0.7, c, 2); if (posts) for (const q of [-1, 1]) { const x = A.x + A.rx * w * q, z = A.z + A.rz * w * q; field.add('ledge', x, A.y - 3, z, yaw, [30, 0, 0, 0], undefined, 0.4, h + 3.4, 0.4); field.add('light_bar', x - A.rx * q * 0.3, A.y + h * 0.5, z - A.rz * q * 0.3, yaw, [0, 0, 0, 0], [...c, k * 0.8], 0.1, h - 1.5, 0.16); } };

  const keepOut: [number, number, number][] = [];
  /** Towers behind the first row; `reach` how far they rise over the road. */
  const towers = (s0: number, s1: number, step: number, dist: [number, number], reach: [number, number], sides: number[] = [-1, 1], sd = 5) => {
    r = rng(sd * 131 + Math.round(s0)); const tops = [99, 118, 177, 126, 113, 112, 165, 105], rad = [17, 15, 15, 23, 18, 25, 13, 16];
    for (const side of sides) for (let s = s0 + r() * step; s < s1; s += step * U(0.7, 1.35)) {
      const k = Math.floor(r() * 8); path.at(s, side, A); const q = side * (A.half + U(dist[0], dist[1]) + rad[k]), x = A.x + A.rx * q, z = A.z + A.rz * q, y = A.y + U(reach[0], reach[1]) - tops[k], yaw = U(0, 6.28); if (path.hits(x, z, rad[k] + 3, rad[k] + 3, 0, y - 80, y + tops[k] + 20) || keepOut.some((c) => Math.hypot(c[0] - x, c[1] - z) < c[2] + rad[k])) continue;
      field.add(`tower${k}`, x, y, z, yaw, [seed(), 0, U(0.7, 1.4), 0]);
    }
  };

  /** Grav-lock Row: a street that grows out of the tower face, upright for the cars while the city lies on its side. */
  function gravRow(s0: number, s1: number) {
    const v = new THREE.Vector3(), Y = new THREE.Vector3(), R = new THREE.Vector3(), X = new THREE.Vector3(), Z = new THREE.Vector3(), q = new THREE.Vector3(); r = rng(6100);
    const base = (s: number, side: number, off: number) => { path.track.toWorld(s, side * off, 0, v, Y, R); Z.copy(R).multiplyScalar(-side); X.crossVectors(Y, Z).normalize(); };
    /** local x along the street, y up from the road, z towards the road */
    const pt = (x: number, y: number, z: number) => q.copy(v).addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(Z, z);
    const put = (n: string, x: number, y: number, z: number, yaw: number, p: P4, c?: C4, sx = 1, sy = sx, sz = sx) => { pt(x, y, z); const k = Math.cos(yaw), n0 = Math.sin(yaw); field.addM(n, (X.x * k - Z.x * n0) * sx, Y.x * sy, (X.x * n0 + Z.x * k) * sz, q.x, (X.y * k - Z.y * n0) * sx, Y.y * sy, (X.y * n0 + Z.y * k) * sz, q.y, (X.z * k - Z.z * n0) * sx, Y.z * sy, (X.z * n0 + Z.z * k) * sz, q.z, p, c); };
    const glow = (x: number, y: number, z: number, c: RGB, k: number, reach: number) => { pt(x, y, z); lampLight(q.x, q.y, q.z, c, k, reach); };
    for (const side of [-1, 1]) for (let s = s0, i = 0; s < s1; s += 12.05, i++) {
      const half = path.at(s).half, hi = side < 0, D = half + 5.2, gap = hi ? i % 7 === 5 : i % 4 === 3 || i % 9 === 4; base(s, side, D); const sd = 20 + ((Math.floor(i / 2) * 53 + (hi ? 0 : 90)) % 200), n = gap ? 0 : hi ? [2, 1, 2, 3, 1][Math.floor(i / 2) % 5] : [1, 0, 1][Math.floor(i / 2) % 3], ac = signColor(0.3, 0.05);
      put('ledge', 0, -0.32, 2.1, 0, [sd, 0, 0, 0], undefined, 12.1, 0.22, 4.4); put('light_bar', 0, -0.2, 4.2, 0, [0, 0, 0, 0], [...(hi ? C.amber : C.jade), 0.55], 11.8, 0.1, 0.1);
      if (gap) { put(chance(0.5) ? 'tree' : 'tree_green', U(-2, 2), -0.1, 1.2, r() * 6, [seed(), 0, 1, 0], undefined, U(0.9, 1.2)); put('lamp_post', 3.5, -0.2, 2.6, 0, [seed(), 0, 0, 0]); glow(3.5, 8, 5.2, C.amber, 5, 22); for (let k = 0; k < 3 * density; k++) put(`person${pick([0, 1, 2, 3])}`, U(-5, 5), -0.1, U(1, 3.6), U(-1, 1), [seed(), 0, 0, 0]); continue; }
      const shop = pick(['shop_food0', 'shop_glass0', 'shop_vend0', 'shop_food1', 'shop_glass1', 'shop_shut0', 'shop_arcade0']), fam = pick(['resi0', 'gall0', 'mixed0', 'slum1', 'caps0', 'resi2']), lit = U(1, 1.5), H = 5.4 + n * 9.9; put(shop, 0, -0.1, 0, 0, [sd, 0, 1, 0], [ac[0], ac[1], ac[2], 1]);
      for (let k = 0; k < n; k++) put(k === 0 ? fam : pick([fam, 'gall1', 'resi1']), 0, 5.3 + k * 9.9, 0, 0, [sd, 0, lit, 0], [ac[0], ac[1], ac[2], 1]); put('box', 0, -5, -6.3, 0, [sd, 20, lit, 0], undefined, 12.02, H + 4.9, 12); put('parapet', 0, H - 0.1, 0, 0, [sd, 0, 0, 0]);
      if (chance(0.7)) put(pick(['water_tower', 'roof_ac', 'tank_row', 'stair_head']), U(-2, 2), H, -5.5, 0, [seed(), 0, 1, 0]);
      glow(0, 2.6, 2.6, C.candle, 3.2, 14); glow(0, H + 1, 3, hi ? C.amber : C.jade, 1.6, 16);
      if (chance(0.75)) { const f = chance(0.55) ? 1 : 0; put('sign_flat', 0, 4.5, 1.36, 0, [seed(), f, 0, 32 + Math.floor(r() * 16)], [ac[0], ac[1], ac[2], 1.05], 9.2, 1.5, 0.25); glow(0, 4.6, 3.5, ac, 1.8, 13); }
      for (let k = 0; k < 2; k++) if (n > 0 && chance(k ? 0.45 : 0.9)) { const h = U(4.4, 7.4), w = h * 0.27, y = 7 + h / 2 + k * U(2, 5), c = signColor(0.35, 0.08), x = U(-5.2, 5.2); if (y + h / 2 < H + 3) { put('sign_blade', x, y, 1.8, -Math.PI / 2, [seed(), chance(0.55) ? 0 : 1, 0, Math.floor(r() * 32)], [c[0], c[1], c[2], 1.35], w, h, 0.28); glow(x, y, 3 + w, c, 1.5 * Math.sqrt(w * h) * 0.55, 13 + h); } }
      for (let k = 0; k < 3 * density; k++) put(`person${pick([0, 0, 1, 2, 3])}`, U(-5.5, 5.5), -0.1, U(1.4, 3.6), U(-0.7, 0.7), [seed(), 0, 0, 0]); if (chance(0.4)) put('clutter0', U(-4, 4), -0.1, 0.9, 0, [seed(), 0, 0, 0]);
    }
    for (let s = s0 + 20, i = 0; s < s1 - 10; s += 44, i++) { path.track.toWorld(s, 0, 0, v, Y, R); X.copy(R); Z.crossVectors(X, Y); const w = path.at(s).half + 5; put(i % 2 ? 'lantern_string2' : 'lantern_string', 0, 13.4, 0, 0, [seed(), 0, 1, 0], undefined, w * 2 / 26, 1, 1); for (const k of [-0.6, 0, 0.6]) glow(k * w, 11.2, 0, C.orange, 1.7, 17); }
  }

  // ───────────────────────── plaza and gate ─────────────────────────
  const L = path.L, wrapStart = m('chicaneX', 26) - L, gate = m('gate'), market = m('market'), start = path.track.startS;
  const plazaD = (s: number) => { const t = Math.max(0, Math.min(1, (s - gate - 24) / (market - gate - 60))); return 27 - 22 * t * t * (3 - 2 * t); };
  const inD = (s: number) => { const t = Math.max(0, Math.min(1, (s - wrapStart) / 90)); return 6 + 21 * t * t * (3 - 2 * t); }, wide = (s: number) => (s < wrapStart + 100 ? inD(s) : plazaD(s));
  for (const side of [-1, 1]) {
    street(side, wrapStart, gate - 14, { d: wide, h: [4, 7], fams: side < 0 ? ['mixed0', 'mixed1', 'resi0', 'gall1'] : ['offi0', 'offi1', 'mixed0', 'mixed1'], shops: ['shop_glass0', 'shop_glass1', 'shop_food0', 'shop_arcade0'], lit: 1.15, signs: 0.5, jade: 0.3, people: 1.1, clutter: 0, gap: 0.02, grand: true, seed: 3 });
    street(side, gate + 18, market + 6, { d: wide, h: [3, 6], fams: RESI, shops: [...FOOD, ...GLASS, 'shop_vend0', ...SHUT], signs: 0.75, people: 0.9, seed: 4 });
    pave(side, wrapStart - 4, market, (s) => wide(s) + 1.5);
  }
  r = rng(77);
  { // stands, trees, timing tower, gantry, gate
    for (const side of [-1, 1]) for (let k = 0; k < 7; k++) {
      const s = start - 118 + k * 19 + (k > 3 ? 26 : 0); path.at(s, side, A); const q = side * (A.half + 9.5), x = A.x + A.rx * q, z = A.z + A.rz * q, yaw = Math.atan2(-A.rx * side, -A.rz * side); field.add('stand', x, A.ey - 0.1, z, yaw, [seed(), 0, 1, 0]); field.add('crowd', x, A.ey - 0.1, z, yaw, [seed(), 0, 1, 0]); lampLight(x, A.ey + 7, z, C.ivory, 3.2, 17, 0, -1, 0);
    }
    for (let s = wrapStart + 60; s < gate - 20; s += 23) for (const side of [-1, 1]) { path.at(s, side, A); const q = side * (A.half + 20.5); field.add('tree', A.x + A.rx * q, A.ey - 0.1, A.z + A.rz * q, r() * 6, [seed(), 0, 1, 0], undefined, U(0.95, 1.25)); lampLight(A.x + A.rx * q, A.ey + 0.8, A.z + A.rz * q, C.candle, 2.2, 10, 0, 1, 0); if (Math.abs(s - start) > 30) lampPost(s + 11, side, 1.5); }
    path.at(start, 1, A); const yaw = Math.atan2(A.rx, A.rz) - Math.PI / 2; field.add('gantry', A.x, A.y, A.z, yaw, [0, 1, 1, 32], [...C.orange, 1.15]); lampLight(A.x, A.y + 7.6, A.z, C.amber, 5, 24, 0, -1, 0);
    path.at(start - 34, -1, A); field.add('timing_tower', A.x - A.rx * (A.half + 5), A.ey - 0.2, A.z - A.rz * (A.half + 5), yaw, [3, 0, 1, 0]); lampLight(A.x - A.rx * (A.half + 1), A.ey + 12, A.z - A.rz * (A.half + 1), C.ivory, 2.4, 22);
    path.at(gate, 1, A); field.add('gate', A.x, A.y, A.z, Math.atan2(A.rx, A.rz) - Math.PI / 2, [0, 0, 1, 0]);
    for (const k of [-1, 1]) { lampLight(A.x + A.rx * 24 * k, A.y + 8, A.z + A.rz * 24 * k, C.orange, 4.5, 30, 0, 1, 0); lampLight(A.x + A.rx * 23 * k, A.y + 34, A.z + A.rz * 23 * k, C.candle, 4, 28); } lampLight(A.x, A.y + 36, A.z, C.amber, 5, 34, 0, -1, 0); { const f = path.track.frameAt(gate, F), fx = f.t.x, fz = f.t.z; for (const q of [-1, 1]) for (const k of [-24, -8, 8, 24]) lampLight(A.x + A.rx * k + fx * q * 12, A.y + (Math.abs(k) > 10 ? 40 : 43), A.z + A.rz * k + fz * q * 12, C.candle, 5.5, 26); for (const q of [-1, 1]) for (const k of [-1, 1]) lampLight(A.x + A.rx * 27 * k + fx * q * 13, A.y + 16, A.z + A.rz * 27 * k + fz * q * 13, C.amber, 5, 26); }
    for (const [ds, k] of [[-46, -1], [-46, 1]] as const) { path.at(gate + ds, k, A); const q = k * (A.half + 27), nx = -A.rx * k, nz = -A.rz * k; advert(A.x + A.rx * q + nx * 2.4, A.y + 24, A.z + A.rz * q + nz * 2.4, nx, nz, 17, 22, k < 0 ? C.jade : C.orange, 1.6); }
  }

  // ───────────────────────── lantern market ─────────────────────────
  const mk = market + 6, shrineIn = m('shrineIn'), e5 = m('e5');
  for (const side of [-1, 1]) {
    street(side, mk, e5 - 10, { d: 4.8, h: [3, 6], fams: [...SLUM, ...RESI], shops: [...FOOD, ...FOOD, ...GLASS, 'shop_vend0', 'shop_arcade0', 'shop_shut0'], signs: 1, jade: 0.2, crimson: 0.05, people: 0.95, stalls: 0.4, clutter: 0.6, gap: 0.07, seed: 11 }); pave(side, market, e5 - 10, 6.4);
    street(side, e5 - 10, side < 0 ? shrineIn - 34 : m('shrineOut', -14), { d: 6.5, h: [2, 4], fams: RESI, shops: [...SHUT, ...SHUT, 'shop_vend0'], signs: 0.16, crimson: 0.1, lit: 0.8, people: 0.5, clutter: 0.3, quiet: true, seed: 12 }); pave(side, e5 - 14, side < 0 ? shrineIn + 6 : m('shrineOut', 0), 8);
  }
  r = rng(21); lanterns(market - 90, e5 - 30, 25, 4.6, [12.6, 15.5]); wires(market, e5 + 60, 44, 4.6, [13, 24]); bridges([[market + 70, 21, 'sky_bridge'], [m('e1', 60), 25.5, 'foot_bridge'], [m('e2', 40), 19, 'sky_bridge'], [m('e2', 70), 31, 'foot_bridge'], [m('e3', 90), 22, 'sky_bridge'], [m('e4', 40), 27, 'foot_bridge'], [e5 + 20, 24, 'sky_bridge']], 5);
  for (const [n, d] of [['e1', 20], ['e3', 20]] as const) { across('colossal_lantern', m(n, d), 44, 0, 1e9); const y = A.y + 34; field.add('colossal_lantern', A.x, y + 7, A.z, 0, [seed(), 0, 1, 0]); lampLight(A.x, y - 4, A.z, C.orange, 7, 34); field.add('cables1', A.x, y + 22, A.z, Math.atan2(A.rx, A.rz) - Math.PI / 2, [1, 0, 0, 0], undefined, 1.15, 0.5, 1); }

  // ───────────────────────── shrine corner ─────────────────────────
  for (let s = e5 + 34, i = 0; s < shrineIn - 6; s += 15, i++) { path.at(s, 1, A); const yaw = Math.atan2(A.rx, A.rz) - Math.PI / 2, k = (A.half + 2.1) / 12.1; field.add('arch', A.x, A.y - 0.1, A.z, yaw, [seed(), 0, 1, 0], undefined, k, 1, 1); lampLight(A.x, A.y + 7.6, A.z, C.amber, 1.7, 19, 0, -1, 0); for (const q of [-1, 1]) { const w = q * (A.half + 0.55); lampLight(A.x + A.rx * w, A.y + 7.4, A.z + A.rz * w, C.candle, 1.2, 11); const a = path.at(s + 7.5, q, B), u = q * (a.half + 2.3), x = a.x + a.rx * u, z = a.z + a.rz * u; field.add('toro', x, a.ey - 0.15, z, i, [seed(), 0, 1, 0]); lampLight(x, a.ey + 2.9, z, C.candle, 2.6, 11); } }
  { path.at(shrineIn, -1, A); const fx = A.rz, fz = -A.rx; let d = 66; while (d < 140 && path.hits(A.x + fx * d - A.rx * 4, A.z + fz * d - A.rz * 4, 30, 24, 0, A.y - 5, A.y + 20)) d += 2; const x = A.x + fx * d - A.rx * 4, z = A.z + fz * d - A.rz * 4, y = A.y - 0.3; P.shrine = { x, y, z }; field.add('shrine', x, y, z, Math.atan2(-fx, -fz), [9, 0, 1, 0], undefined, 1.38);
    lampLight(x, y + 13, z + 20, C.candle, 9, 46); lampLight(x, y + 27, z + 16, C.candle, 7, 38); lampLight(x, y + 44, z + 8, C.candle, 5, 34); lampLight(x, y + 30, z - 11, C.amber, 7, 48); lampLight(x, y + 6, z + 30, C.amber, 5, 34); for (const k of [-1, 1]) { lampLight(x + k * 19, y + 4, z + 22, C.orange, 4, 20); field.add('tree', x + k * 31, y, z + 21, k, [seed(), 0, 1, 0], undefined, 1.7); field.add('tree', x + k * 39, y, z + 9, k * 2, [seed(), 0, 1, 0], undefined, 1.5); field.add('tree_green', x + k * 42, y, z - 6, k * 3, [seed(), 0, 1, 0], undefined, 2); lampLight(x + k * 32, y + 1, z + 20, C.candle, 3.4, 16, 0, 1, 0); }
    P.steam.push(x - 12, y + 3, z + 16, 10, 0.8, 0.9, 0.55, 0.3, x + 12, y + 3, z + 16, 10, 0.8, 0.9, 0.55, 0.3);
    const g = new Sheet(); for (let i = -7; i < 7; i++) for (let k = -5; k < 6; k++) { const a = x + i * 9, b = z + k * 9 + 8; if (path.hits(a + 4.5, b + 4.5, 4.5, 4.5, 0, y - 3, y + 1, 1.2)) continue; g.quad([[a, y - 0.05, b + 9], [a + 9, y - 0.05, b + 9], [a + 9, y - 0.05, b], [a, y - 0.05, b]], [0, 1, 0], [[a, b + 9], [a + 9, b + 9], [a + 9, b], [a, b]], 15); } P.sheets.push(g);
    for (let k = 0; k < 9; k++) { const a = -2.5 + k * 0.62, R0 = 76, bx = x + Math.sin(a) * R0 * 1.0, bz = z - Math.cos(a) * R0 * 0.72; if (!path.hits(bx, bz, 9, 9, 0, y, y + 40)) field.add(`tower${[0, 3, 4, 0, 5, 1, 4, 3, 0][k]}`, bx, y - U(50, 70), bz, -a, [seed(), 0, 0.5, 0]); }
  }
  keepOut.push([P.shrine.x, P.shrine.z, 58]);
  // up to the expressway
  const out = m('shrineOut'), exp = m('exp'), expMid = m('expMid'), sIn = m('sweepIn'), sOut = m('sweepOut');
  street(1, out - 14, out + 120, { d: 7, h: [2, 4], fams: [...WORK, ...RESI], shops: [...SHUT, ...FOOD, 'shop_glass1', 'shop_vend0'], signs: 0.55, jade: 0.35, crimson: 0.1, lit: 1.2, people: 0.5, seed: 13 }); street(-1, out + 34, out + 150, { d: 7, h: [2, 5], fams: WORK, shops: SHUT, signs: 0.45, jade: 0.5, lit: 1.1, people: 0.3, seed: 14 }); pave(1, out - 4, out + 126, 8); pave(-1, out + 30, out + 156, 8);
  r = rng(31); for (let s = out + 20; s < exp; s += 34) { lampPost(s, 1); lampPost(s + 17, -1); }
  for (let s = shrineIn + 6; s < out + 30; s += 11) for (const k of s < out - 6 ? [1] : [-1, 1]) { path.at(s, k, A); const u = k * (A.half + 2.3), x = A.x + A.rx * u, z = A.z + A.rz * u; field.add('toro', x, A.ey - 0.15, z, s, [seed(), 0, 1, 0]); lampLight(x, A.ey + 2.9, z, C.candle, 3.4, 14); }
  lanterns(out - 10, out + 150, 32, 5.5, [12.8, 15]); wires(out + 20, exp - 30, 40, 6, [13, 20]);

  { let cx = 0, cz = 0, n = 0, low = 1e9; for (let s = sIn + 90; s < sOut - 90; s += 10) { path.at(s, 1, A); cx += A.x + A.rx * 126; cz += A.z + A.rz * 126; low = Math.min(low, A.ey); n++; } cx /= n; cz /= n; let R = 1e9; for (let s = sIn - 60; s < sOut + 60; s += 6) { path.at(s, 1, A); R = Math.min(R, Math.hypot(A.x - cx, A.z - cz) - A.half); } P.plaza = { x: cx, y: low - 1.2, z: cz, r: R - 4 }; keepOut.push([cx, cz, R + 40]); }
  const view: [number, number][] = []; let gap0 = 1e9, gap1 = 0; // the dancer closes the view down the expressway: her stage lies on its axis, beyond the outside of the sweeper; no houses in front of it
  { const f = path.track.frameAt(sIn, F), l = Math.hypot(f.t.x, f.t.z), fx = f.t.x / l, fz = f.t.z / l, ox = f.pos.x, oz = f.pos.z; let d = 130, n = path.near(ox + fx * d, oz + fz * d); while (d < 300 && n.d < 63) { d += 2; n = path.near(ox + fx * d, oz + fz * d); } const x = ox + fx * d, z = oz + fz * d; path.at(n.s, -1, A); P.stage = { x, y: A.ey + 0.2, z, r: 49 }; keepOut.push([x, z, 74]);
    for (const s of [expMid - 230, expMid - 80, expMid + 60]) { const c = path.at(s, 1, B); for (let q = 60; q < 560; q += 14) { const l = Math.hypot(x - c.x, z - c.z); if (q > l - 60) break; const u = c.x + ((x - c.x) / l) * q, w = c.z + ((z - c.z) / l) * q; view.push([u, w]); keepOut.push([u, w, 10]); } } // the open wedge she is first seen through
    for (let s = sIn; s < sOut; s += 2) { path.at(s, -1, A); const w = -(A.half + 20), a = A.x + A.rx * w, b = A.z + A.rz * w; if (Math.hypot(a - x, b - z) < 66 || Math.abs((a - ox) * fz - (b - oz) * fx) < 30) { gap0 = Math.min(gap0, s); gap1 = Math.max(gap1, s); } } }

  // two koi on a wheel close the street that leads to the wall
  { const w0 = m('wallIn'); path.at(w0, 1, A); const f = path.track.frameAt(w0 - 40, F), l = Math.hypot(f.t.x, f.t.z), fx = f.t.x / l, fz = f.t.z / l, x = A.x + fx * 118 - fz * 15, z = A.z + fz * 118 + fx * 15, y = A.y + 70; P.wheel = { x, y, z, ax: -fx, az: -fz, r: 45 }; keepOut.push([x, z, 74], [A.x + fx * 50, A.z + fz * 50, 44], [A.x + fx * 20 - fz * 46, A.z + fz * 20 + fx * 46, 40], [x + fx * 90, z + fz * 90, 60]); lampLight(x - fx * 14, y, z - fz * 14, C.orange, 9, 90); lampLight(x - fx * 10, y - 34, z - fz * 10, C.jade, 6, 60); }
  // ───────────────────────── expressway and trains ─────────────────────────
  r = rng(41); for (let s = exp + 6; s < sIn + 20; s += 38) { lampPost(s, 1, 0.9); if (s > exp + 40) lampPost(s + 19, -1, 0.9); }
  for (const [s, c] of [[exp + 150, 37], [expMid - 130, 34]] as const) { path.at(s, 1, A); const yaw = Math.atan2(A.rx, A.rz) - Math.PI / 2; field.add('gantry', A.x, A.y + 1.2, A.z, yaw, [seed(), 1, 1, c], [...(c === 37 ? C.jade : C.orange), 1.0], (A.half * 2 + 6) / 34, 1, 1); lampLight(A.x, A.y + 8, A.z, c === 37 ? C.jade : C.amber, 3.6, 22, 0, -1, 0); }
  for (let s = exp - 60; s < sIn; s += 40) { path.at(s, 1, A); const yaw = Math.atan2(A.rx, A.rz); if (!path.hits(A.x, A.z, 2, 2, 0, A.y - 90, A.y - 9)) field.add('box', A.x, A.y - 90, A.z, yaw, [90, 20, 0.02, 3], undefined, 3.2, 87.6, 5); }
  { // twin track at the height of the cars, close to the left rail; it leaves a station built over the line
    path.at(exp + 34, -1, A); const a = { ...A }; path.at(expMid - 10, -1, B); const l = Math.hypot(B.x - a.x, B.z - a.z), dx = (B.x - a.x) / l, dz = (B.z - a.z) / l, x0 = a.x - a.rx * 21, z0 = a.z - a.rz * 21, y = a.y - 0.1, len = 1500, yaw = Math.atan2(-dz, dx); P.rail.push({ x: x0, y, z: z0, dx, dz, len }); rail(x0, y, z0, dx, dz, len, 0.4);
    const at = (t: number, q: number): [number, number] => [x0 + dx * t - dz * q, z0 + dz * t + dx * q], put = (t: number, q: number, y0: number, sx: number, sy: number, sz: number, style = 1) => { const [x, z] = at(t, q); field.add('box', x, y0, z, yaw, [140, 20, 1.2, style], undefined, sx, sy, sz); }; put(-4, 0, y + 8.4, 34, 30, 14); for (const q of [-6.3, 6.3]) put(-4, q, y - 60, 34, 68.5, 1.4, 0); put(-20.4, 0, y - 60, 1.2, 68.5, 14, 0);
    { const [x, z] = at(-4, 0); field.add('ledge', x, y - 0.75, z, yaw, [90, 0, 0, 0], undefined, 34, 0.4, 12); field.add('parapet', ...((k: [number, number]) => [k[0], y + 38.3, k[1]] as const)(at(-4, 6.8)), yaw, [140, 0, 0, 0], undefined, 2.8, 1, 1); } for (const q of [-5.4, 5.4]) { const [x, z] = at(13.2, q); field.add('light_bar', x, y + 4, z, yaw, [0, 0, 0, 0], [...C.amber, 1], 0.14, 8, 0.14); const [x2, z2] = at(-4, q * 0.62); field.add('light_bar', x2, y + 7.9, z2, yaw, [0, 0, 0, 0], [...C.ivory, 0.8], 32, 0.12, 0.3); } { const [x, z] = at(13.2, 0); field.add('light_bar', x, y + 8, z, yaw, [0, 0, 0, 0], [...C.amber, 1], 0.14, 0.14, 10.9); lampLight(x, y + 5, z, C.amber, 5, 26); }
    { const [x, z] = at(-21.6, 0); flat(x, y + 27, z, -dx, -dz, 11, 11, C.jade, 0, 52, 1.6); flat(x, y + 17.5, z, -dx, -dz, 12, 3, C.jade, 0, 37, 1.5); const [x2, z2] = at(-4, 7.5); advert(x2, y + 20, z2, -dz, dx, 24, 13, C.orange, 1.2); } }
  fins(1, exp + 40, sIn - 6, 13, 4.4, C.amber, 0.8);
  function rail(x0: number, y: number, z0: number, dx: number, dz: number, len: number, grow = 2.4) { const yaw = Math.atan2(-dz, dx); for (let t = grow < 1 ? 24.5 : 12; t < len; t += 24) { const x = x0 + dx * t, z = z0 + dz * t, pier = !path.hits(x, z, 3.5, 5.5, yaw, y - 62, y - 3.4, grow), any = path.hits(x, z, 12, 4.8, yaw, y - 2.9, y + 6, grow); if (any) continue; field.add(pier ? 'viaduct' : 'viaduct_deck', x, y, z, yaw, [60, 0, 0, 0]); if (Math.round(t / 24) % 3 === 0) lampLight(x, y + 1, z, C.steel, 1.2, 14); } }

  /** Buildings that stand on the levels below and look over the parapet of an elevated road. */
  const flank = (side: number, s0: number, s1: number, dist: number, rise: [number, number], gap: number, sdd: number, jade: number) => {
    r = rng(sdd * 311); for (let s = s0; s < s1; ) {
      const wide = 1 + Math.floor(r() * 3), sd = seed(), up = Math.round(U(rise[0], rise[1])), fams = [pick(RESI), pick([...SLUM, ...WORK])], off = dist + U(0, 9); if (chance(gap)) { s += 12 * wide; continue; }
      for (let k = 0; k < wide; k++, s += 12.2) { path.at(s, side, A); const w = side * (A.half + off), x = A.x + A.rx * w, z = A.z + A.rz * w, nx = -A.rx * side, nz = -A.rz * side, y0 = A.y - 9.9 * 2 - 2; if (P.rail.some((l) => { const t = (x - nx * 7 - l.x) * l.dx + (z - nz * 7 - l.z) * l.dz; return t > -10 && t < l.len + 10 && Math.abs((x - nx * 7 - l.x) * l.dz - (z - nz * 7 - l.z) * l.dx) < 15; }) || (up > 0 && view.some((v) => Math.hypot(v[0] - x + nx * 7, v[1] - z + nz * 7) < 17)) || path.hits(x - nx * 7, z - nz * 7, 6, 7, Math.atan2(nx, nz), y0 - 30, y0 + 44)) continue;
        const top = column(x, z, nx, nz, y0, 2 + up, { fams, sd, lit: U(0.9, 1.5), depth: 14, shop: null, base: y0 - 70, setback: k === 0 && up > 2 }), c = signColor(jade, 0.05); lampLight(x + nx * 4, A.y + 2, z + nz * 4, c, 1.6, 20);
        if (chance(0.55)) { const h = U(5, 9), y = A.y + 3 + h / 2; if (y + h / 2 < top + 3) blade(x + nx * 1.4 + nz * 4, y, z + nz * 1.4 - nx * 4, nx, nz, h * 0.27, h, c); } if (k === 1 && chance(0.6)) { const w2 = U(8, 10.5); advert(x + nx * 1.9, Math.min(top - 5, A.y + 9), z + nz * 1.9, nx, nz, w2, w2 * 0.72, signColor(jade, 0.04), 1.1); } if (k === 0 && up <= 1) { flat(x + nx * 1.2, top + 2.6, z + nz * 1.2, nx, nz, 11, 2.75, c, 0, 32 + Math.floor(r() * 16), 1.5); }
      }
    }
  };
  flank(1, exp - 90, sIn - 10, 13, [0, 3.4], 0.3, 1, 0.35); flank(-1, exp + 60, sIn - 40, 30, [0, 4.4], 0.22, 2, 0.4); flank(-1, out + 150, exp + 60, 16, [0, 2.4], 0.2, 3, 0.4);
  towers(exp - 80, sIn + 40, 62, [44, 80], [-4, 70], [-1, 1], 6); towers(exp, sIn, 90, [110, 190], [20, 90], [-1, 1], 7);

  // ───────────────────────── hologram plaza ─────────────────────────
  { const cx = P.plaza.x, cz = P.plaza.z, low = P.plaza.y + 1.2;
    { const g = new Sheet(), y = P.plaza.y, N = 72, ringAt = (a: number, q: number): [number, number] => [cx + Math.sin(a) * q, cz + Math.cos(a) * q], edge = P.plaza.r - 12; // water inside, a paved rim and two steps
      for (let i = 0; i < N; i++) { const a = i / N * 6.28319, b = (i + 1) / N * 6.28319; for (let k = 0; k < 6; k++) { const q0 = edge * k / 6, q1 = edge * (k + 1) / 6, p = [ringAt(a, q0), ringAt(a, q1), ringAt(b, q1), ringAt(b, q0)]; g.quad(p.map((v) => [v[0], y - 0.55, v[1]]), [0, 1, 0], p, 27); }
        for (const [q0, q1, h] of [[edge, edge + 1.2, 0.15], [edge + 1.2, P.plaza.r + 3, 0], [P.plaza.r + 3, P.plaza.r + 9, 0.9]] as const) { const p = [ringAt(a, q0), ringAt(a, q1), ringAt(b, q1), ringAt(b, q0)]; g.quad(p.map((v) => [v[0], y + h, v[1]]), [0, 1, 0], p, 15); } const e = [ringAt(a, edge), ringAt(b, edge)], nx = -Math.sin((a + b) / 2), nz = -Math.cos((a + b) / 2); g.quad([[e[1][0], y - 0.6, e[1][1]], [e[0][0], y - 0.6, e[0][1]], [e[0][0], y + 0.15, e[0][1]], [e[1][0], y + 0.15, e[1][1]]], [nx, 0, nz], [[0, 0], [8, 0], [8, 1], [0, 1]], 30); }
      P.sheets.push(g); for (let i = 0; i < 24; i++) { const [x, z] = ringAt(i / 24 * 6.28319, edge + 0.6); field.add('light_bar', x, y + 0.24, z, i / 24 * 6.28319, [0, 0, 0, 0], [...(i % 6 === 0 ? C.orange : C.jade), 0.8], (edge * 6.28 / 24) * 0.72, 0.1, 0.16); } }
    lampLight(cx, low + 14, cz, C.orange, 9, 90); lampLight(cx, low + 34, cz, C.candle, 5, 80);
    { const g = new Sheet(), { x, y, z, r: R } = P.stage, N = 60, pt = (a: number, q: number): [number, number] => [x + Math.sin(a) * q, z + Math.cos(a) * q]; // the stage: a black pool, a rim, a paved ring on a drum
      for (let i = 0; i < N; i++) { const a = i / N * 6.28319, b = (i + 1) / N * 6.28319; for (const [q0, q1, h, mt] of [[0, 14, -0.35, 27], [14, 28, -0.35, 27], [28, 41, -0.35, 27], [41, 42.2, 0.25, 15], [42.2, R, 0, 15]] as const) { const p = [pt(a, q0), pt(a, q1), pt(b, q1), pt(b, q0)]; g.quad(p.map((v) => [v[0], y + h, v[1]]), [0, 1, 0], p, mt); } const e0 = pt(a, R), e1 = pt(b, R), m0 = (a + b) / 2; g.quad([[e0[0], y - 16, e0[1]], [e1[0], y - 16, e1[1]], [e1[0], y, e1[1]], [e0[0], y, e0[1]]], [Math.sin(m0), 0, Math.cos(m0)], [[i * 5, 0], [i * 5 + 5, 0], [i * 5 + 5, 16], [i * 5, 16]], 30); } P.sheets.push(g);
      for (let i = 0; i < 30; i++) { const a = (i + 0.5) / 30 * 6.28319, [bx0, bz0] = pt(a, 41.6), [ex, ez] = pt(a, R + 0.12); field.add('light_bar', bx0, y + 0.32, bz0, a, [0, 0, 0, 0], [...C.jade, 0.9], 6.2, 0.1, 0.16); field.add('light_bar', ex, y - 0.5, ez, a, [0, 0, 0, 0], [...C.amber, 0.8], 7.6, 0.1, 0.12); }
      lampLight(x, y + 6, z, C.orange, 7, 62); lampLight(x, y + 34, z, C.jade, 11, 110); lampLight(x, y + 82, z, C.mint, 8, 100); r = rng(57); for (let i = 0; i < 70 * density; i++) { const a = r() * 6.283, [px, pz] = pt(a, U(43.4, R - 1)); person(px, y, pz, a + Math.PI + U(-0.5, 0.5)); } }
    r = rng(51); for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283, q = P.plaza.r - 6 - (i % 2) * 5, x = cx + Math.sin(a) * q, z = cz + Math.cos(a) * q; if (i % 3 === 0) { field.add('tree', x, P.plaza.y, z, a, [seed(), 0, 1, 0], undefined, U(1, 1.4)); lampLight(x, P.plaza.y + 1, z, C.candle, 2.4, 11, 0, 1, 0); } for (let k = 0; k < 5 * density; k++) person(x + U(-4, 4), P.plaza.y, z + U(-4, 4), a + Math.PI + U(-0.6, 0.6)); }
    street(-1, sIn - 40, gap0, { d: 13, h: [4, 8], fams: [...OFFI, 'mixed1', 'resi0', 'resi2', 'gall1'], shops: [...GLASS, 'shop_arcade0', ...FOOD], signs: 0.6, jade: 0.45, lit: 1.1, people: 0.9, gap: 0.03, clutter: 0.1, seed: 15 }); street(-1, gap1, sOut + 4, { d: 13, h: [4, 8], fams: [...OFFI, 'mixed1', 'resi0', 'resi2', 'gall1'], shops: [...GLASS, 'shop_arcade0', ...FOOD], signs: 0.6, jade: 0.45, lit: 1.1, people: 0.9, gap: 0.03, clutter: 0.1, seed: 16 }); pave(-1, sIn - 44, sOut + 8, 14.5);
    for (let s = sIn + 40; s < sOut - 20; s += 30) { path.at(s, -1, A); const q = -(A.half + 7.5); field.add('stand', A.x + A.rx * q, A.ey - 0.1, A.z + A.rz * q, Math.atan2(A.rx, A.rz), [seed(), 0, 1, 0]); field.add('crowd', A.x + A.rx * q, A.ey - 0.1, A.z + A.rz * q, Math.atan2(A.rx, A.rz), [seed(), 0, 1, 0]); lampLight(A.x + A.rx * q, A.ey + 7, A.z + A.rz * q, C.ivory, 2.6, 15, 0, -1, 0); lampPost(s + 15, -1, 1.2, C.ivory, 5); }
    for (const [sa, c, h] of [[gap0 - 16, C.orange, 26], [gap1 + 18, C.orange, 34], [gap1 + 92, C.jade, 30], [gap1 + 166, C.crimson, 32]] as const) { path.at(sa, -1, A); const q = -(A.half + 13); advert(A.x + A.rx * (q + 2.6), A.y + h, A.z + A.rz * (q + 2.6), A.rx, A.rz, 20, 24, c, 1.5); }
    towers(sIn, sOut, 64, [36, 70], [40, 110], [-1], 8); }

  // ───────────────────────── jump and the tower face ─────────────────────────
  const lip = m('jump.lip'), land = m('jump.land'), w0 = m('wallIn'), w1 = m('wallOut');
  street(1, sOut + 6, land + 40, { d: 8, h: [2, 4], fams: [...WORK, ...RESI], shops: SHUT, signs: 0.4, jade: 0.4, people: 0.1, seed: 16, gap: 0.12 }); street(-1, sOut + 4, w0 + 10, { d: 8, h: [3, 6], fams: [...RESI, ...WORK], shops: SHUT, signs: 0.5, jade: 0.35, people: 0.1, seed: 17, gap: 0.1 }); pave(1, sOut + 2, lip, 9); pave(-1, sOut + 2, lip, 9); pave(-1, land, w0 + 12, 9); pave(1, land, land + 44, 9);
  for (let s = sOut + 26, i = 0; s < lip - 14; s += 25, i++) tube(s, 17.6, 6.4, i % 4 === 2 ? C.jade : C.amber, false, 0.85);
  r = rng(62); for (const side of [-1, 1]) for (let s = sOut + 18; s < w0 - 6; s += 19) { if (s > lip - 4 && s < land + 4) continue; path.at(s, side, A); const q = side * (A.half + 2.5), x = A.x + A.rx * q, z = A.z + A.rz * q; field.add('ledge', x, A.ey - 0.3, z, Math.atan2(A.rx, A.rz), [90, 0, 0, 0], undefined, 0.2, 7.2, 0.2); blade(x - A.rx * side * 0.2, A.ey + 4.6, z - A.rz * side * 0.2, -A.rx * side, -A.rz * side, 1.25, 4.6, chance(0.4) ? C.jade : chance(0.3) ? C.ivory : C.orange, 1); }
  r = rng(61); lampPost(sOut + 40, 1); lampPost(sOut + 70, -1); lampPost(land + 30, 1); lampPost(land + 70, -1); lampPost(land + 95, 1);
  { // modules along the face; the road hangs in front of them on brackets
    const v = new THREE.Vector3(), nn = new THREE.Vector3(), pt = (s: number) => { path.track.toWorld(s, 0, -4.7, v, nn); const l = Math.hypot(nn.x, nn.z) || 1; return { x: v.x, y: v.y, z: v.z, nx: nn.x / l, nz: nn.z / l, up: nn.y }; };
    let s = w0 + 128, a = pt(s), i = 0, sd = 30; while (s < w1 - 100) { let e = s, b = a, d = 0; do { e += 0.5; b = pt(e); d = Math.hypot(b.x - a.x, b.z - a.z); } while (d < 12 && e < w1); const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, mid = pt((s + e) / 2), y0 = Math.floor((mid.y - 78) / 9.9) * 9.9 + 2; if (i % 5 === 0) sd = 20 + (i * 37) % 200;
      const rows = 15, yaw = Math.atan2(mid.nx, mid.nz); for (let k = 0; k < rows; k++) { const y = y0 + k * 9.9, near = Math.abs(y + 5 - mid.y) < 26, name = near ? pick(['offi0', 'offi1', 'offi0', 'mixed0', 'tech0']) : pick(['offi0', 'offi1', 'mixed0', 'mixed1', 'resi0']); if (path.hits(x - mid.nx * 1.0, z - mid.nz * 1.0, 6, 0.9, yaw, y, y + 9.9)) { field.add('offi0', x - mid.nx * 2.6, y, z - mid.nz * 2.6, yaw, [sd, 0, 1.2, 0]); continue; } field.add(name, x, y, z, yaw, [sd, 0, near ? 1.5 : 1.1, 0]); }
      field.add('box', x - mid.nx * 12.4, y0 - 60, z - mid.nz * 12.4, yaw, [sd, 20, 1, 1], undefined, 12.6, rows * 9.9 + 60 + (i % 3) * 0.1, 18); if (i % 2 === 0 && mid.up < 0.35) field.add('bracket', mid.x + mid.nx * 0.3, mid.y, mid.z + mid.nz * 0.3, yaw, [sd, 0, 1, 0]);
      lampLight(x + mid.nx * 3, mid.y, z + mid.nz * 3, C.steel, 2.2, 26); if (i % 4 === 2) { const cc = i % 8 === 2 ? C.orange : C.jade; advert(x + mid.nx * 1.2, mid.y + 28, z + mid.nz * 1.2, mid.nx, mid.nz, 11, 9, cc, 1.2); } if (i % 3 === 0) blade(x, mid.y - 24, z, mid.nx, mid.nz, 3, 11, chance(0.5) ? C.amber : C.jade, 0);
      a = b; s = e; i++; } }
  gravRow(w0 + 118, w1 - 96);
  towers(w0 + 60, w1 - 20, 60, [70, 120], [-20, 60], [1], 9); towers(w0, w1, 80, [160, 240], [0, 100], [1], 10);

  // ───────────────────────── roofs ─────────────────────────
  const roof0 = m('wallOut', 20), r3 = m('r3'), dropLand = m('drop.land'), can = m('canyon2');
  r = rng(71); for (let s = roof0; s < r3 + 40; s += 21) for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
    path.at(s + U(-6, 6), side, A); const w = U(13, 24), d = U(13, 24), q = side * (A.half + [3.8, 26, 52, 84][k] + d / 2 + U(0, 5)), x = A.x + A.rx * q, z = A.z + A.rz * q, yaw = Math.atan2(A.rx, A.rz) + (chance(0.75) ? 0 : U(-0.4, 0.4)), want = A.y - (k === 0 ? U(1.6, 3.6) : k === 1 ? U(2, 18) : U(-14, 26)), top = path.top(x, z, w / 2, d / 2, yaw, A.y - 70, want); if (top < A.y - 40) continue;
    const sd = seed(); field.add('box', x, top - 90, z, yaw, [sd, 20, 1, Math.floor(U(0, 2.9))], undefined, w, 90, d); field.add('ledge', x, top - 0.2, z, yaw, [sd, 0, 0, 0], undefined, w + 0.5, 0.35, d + 0.5);
    for (const e of [-1, 1]) if (w > 11) { const c = Math.cos(yaw), n = Math.sin(yaw), px = x + e * n * (d / 2 - 0.2), pz = z + e * c * (d / 2 - 0.2); field.add('parapet', px, top + 0.1, pz, yaw + (e < 0 ? Math.PI : 0), [sd, 0, 0, 0], undefined, w / 12, 1, 1); }
    for (let j = 0; j < 2; j++) if (chance(0.85)) roofTop(x + U(-3, 3), top + 0.15, z + U(-3, 3), yaw + (j ? 1.57 : 0), w, d, false);
    if (k === 0) for (let j = 0; j < 4 * density; j++) person(x + U(-5, 5), top + 0.15, z + U(-5, 5), Math.atan2(-A.rx * side, -A.rz * side) + U(-0.8, 0.8)); if (k < 2 && chance(0.7)) { const c = chance(0.3) ? C.jade : chance(0.5) ? C.candle : C.amber; lampLight(x, top + 4, z, c, 4.2, 22); P.steam.push(x + U(-5, 5), top + 1, z + U(-5, 5), 7, 1.5, 0.35, 0.4, 0.5); }
    if (k > 0 && chance(0.2)) { const nx = -A.rx * side, nz = -A.rz * side, cc = signColor(0.4, 0.05); field.add('billboard', x, top, z, Math.atan2(nx, nz), [seed(), 0, 0, 0]); if (chance(0.5)) flat(x + nx * 0.7, top + 6.8, z + nz * 0.7, nx, nz, 16, 4, cc, 0, 32 + Math.floor(r() * 16), 1.6); else advert(x + nx * 0.7, top + 6.8, z + nz * 0.7, nx, nz, 15.6, 7.6, cc, 0.9); }
  }
  for (let s = roof0 + 24; s < r3 - 30; s += 46) { const side = chance(0.5) ? 1 : -1; path.at(s, side, A); const q = side * (A.half + U(9, 13)), x = A.x + A.rx * q, z = A.z + A.rz * q, face = Math.atan2(-A.rx * side * 0.75 - A.rz, -A.rz * side * 0.75 + A.rx), y = A.y - 3.5; if (path.hits(x, z, 5.5, 1.5, face, y, y + 9)) continue; // neon on the roof edge, turned to the traffic
    field.add('billboard', x, y, z, face, [seed(), 0, 0, 0], undefined, 0.62); const nx = Math.sin(face), nz = Math.cos(face), c = signColor(0.35, 0.08); if (chance(0.6)) flat(x + nx * 0.5, y + 4.4, z + nz * 0.5, nx, nz, 9.6, 2.4, c, 0, 32 + Math.floor(r() * 16), 1.7); else advert(x + nx * 0.5, y + 4.4, z + nz * 0.5, nx, nz, 9.4, 4.6, c, 0.8); lampLight(x + nx * 5, y + 4, z + nz * 5, c, 3, 22); }
  for (let s = roof0 + 10; s < r3 - 20; s += 38) { const side = s % 76 < 38 ? 1 : -1; path.at(s, side, A); const q = side * (A.half + 6.5); field.add('lantern_string2', A.x + A.rx * q, A.ey + 6.6, A.z + A.rz * q, Math.atan2(A.rx, A.rz), [seed(), 0, 1, 0], undefined, 0.8, 0.8, 0.8); for (const e of [-10.4, 10.4]) field.add('ledge', A.x + A.rx * q + A.rz * e, A.ey - 4, A.z + A.rz * q - A.rx * e, 0, [3, 0, 0, 0], undefined, 0.12, 10.7, 0.12); lampLight(A.x + A.rx * q, A.ey + 4.5, A.z + A.rz * q, C.orange, 3, 19); }
  for (let s = roof0 + 30; s < r3 - 20; s += 62) lampPost(s, s % 2 > 1 ? 1 : -1, 0.9, C.ivory, 4.2);
  { const r2 = m('r2'); for (const side of [-1, 1]) fins(side, r2 - 30 + (side > 0 ? 7 : 0), r3 - 44, 14, 4.2, side > 0 ? C.jade : C.amber, 0.8); for (let s = r2 + 34, i = 0; s < r3 - 46; s += 58, i++) tube(s, 10.6, 2.2, i % 3 === 1 ? C.jade : C.amber, true, 0.9);
    const f = path.track.frameAt(r3 - 60, F), l = Math.hypot(f.t.x, f.t.z), fx = f.t.x / l, fz = f.t.z / l; P.moon = { x: f.pos.x + fx * 1250, y: f.pos.y + 150, z: f.pos.z + fz * 1250, ax: -fx, az: -fz, r: 200 }; }
  towers(roof0, r3, 88, [120, 210], [6, 75], [-1, 1], 11);

  // ───────────────────────── the drop and the lower canyon ─────────────────────────
  const under = m('under'), underX = m('underX'), home = m('home'), alley = m('alley'), cx = m('chicaneX');
  for (const side of [-1, 1]) {
    street(side, r3 + 34, can, { d: (s) => (s < dropLand + 30 ? 12 : 7), h: [3, 6], fams: [...SLUM, ...WORK], shops: [...SHUT, 'shop_vend0'], signs: 0.55, jade: 0.6, people: 0, clutter: 0, gap: 0.05, lit: 1, seed: 18 }); pave(side, dropLand + 6, can, 8.5);
    street(side, can, under - 32, { d: 5, h: [4, 7], fams: [...SLUM, ...WORK, ...SLUM], shops: [...SHUT, 'shop_vend0', 'shop_food0', 'shop_glass0', 'shop_arcade0'], signs: 0.8, jade: 0.62, crimson: 0.06, people: 0.45, stalls: 0.15, clutter: 0.8, gap: 0.08, lit: 0.9, seed: 19 }); pave(side, can, under - 30, 6.6);
  }
  r = rng(81); wires(can + 24, under - 40, 26, 5, [12, 26]); lanterns(can + 40, under - 60, 58, 5, [13, 16]); bridges([[can + 30, 20, 'sky_bridge'], [m('c2x', -40), 26, 'foot_bridge'], [m('c2x', 40), 17, 'sky_bridge'], [m('c2x', 120), 24, 'foot_bridge'], [under - 90, 19, 'sky_bridge']], 5);
  for (let s = can + 20; s < under - 30; s += 48) { path.at(s, 1, A); lampLight(A.x, A.y + 9, A.z, C.jade, 2.0, 24); P.steam.push(A.x + A.rx * (A.half + 2), A.y, A.z + A.rz * (A.half + 2), 8, 1.4, 0.4, 0.8, 0.66); }
  { path.at(m('c2x', 95), 1, A); const dx = A.rx, dz = A.rz, y = A.y + 26, x0 = A.x - dx * 420, z0 = A.z - dz * 420; P.rail.push({ x: x0, y, z: z0, dx, dz, len: 840 }); rail(x0, y, z0, dx, dz, 840); }

  // ───────────────────────── flooded underpass ─────────────────────────
  { const f = F, v = new THREE.Vector3(), nn = new THREE.Vector3(), rt = new THREE.Vector3(); let i = 0;
    for (let s = under - 27; s < underX + 2; s += 6, i++) { path.track.toWorld(s, 0, 0, v, nn, rt); path.track.frameAt(s, f); field.addM('tunnel', rt.x, nn.x, -f.t.x, v.x, rt.y, nn.y, -f.t.y, v.y, rt.z, nn.z, -f.t.z, v.z, [20, 0, 1, 0]); if (i % 1 === 0) { lampLight(v.x + nn.x * 7.5, v.y + nn.y * 7.5, v.z + nn.z * 7.5, C.amber, 0.8, 13, 0, -1, 0); for (const k of [-1, 1]) lampLight(v.x + rt.x * 11.5 * k, v.y + 3.2, v.z + rt.z * 11.5 * k, C.jade, 1.0, 10); } }
    for (const [s, k] of [[under - 30, 1], [underX + 3, -1]] as const) { path.track.toWorld(s, 0, 0, v, nn, rt); path.track.frameAt(s, f); field.addM('portal', rt.x * k, 0, -f.t.x * k, v.x, 0, 1, 0, v.y, rt.z * k, 0, -f.t.z * k, v.z, [40, 1, 1, k > 0 ? 34 : 32], [...(k > 0 ? C.jade : C.orange), 1.1]); lampLight(v.x - f.t.x * 6 * k, v.y + 9, v.z - f.t.z * 6 * k, k > 0 ? C.jade : C.orange, 5, 26);
      for (const q of [-1, 1]) for (let j = 0; j < 3; j++) { const w = 13.6 + 9 + 6 + j * 12.2, x = v.x + rt.x * q * w + f.t.x * 1.4 * k, z = v.z + rt.z * q * w + f.t.z * 1.4 * k; if (!path.hits(x + f.t.x * k * 8, z + f.t.z * k * 8, 6, 8, Math.atan2(-f.t.x * k, -f.t.z * k), v.y - 2, v.y + 45)) column(x, z, -f.t.x * k, -f.t.z * k, v.y - 4, 4, { fams: SLUM, sd: seed(), lit: 0.9, depth: 14, shop: null }); }
      column(v.x + f.t.x * 3.5 * k, v.z + f.t.z * 3.5 * k, -f.t.x * k, -f.t.z * k, v.y + 17, 4, { fams: SLUM, sd: 88, lit: 1.1, depth: 12, shop: null, base: v.y + 16.5 }); for (const q of [-1, 1]) column(v.x + f.t.x * 3.5 * k + rt.x * q * 12, v.z + f.t.z * 3.5 * k + rt.z * q * 12, -f.t.x * k, -f.t.z * k, v.y + 17, 3 + (q > 0 ? 1 : 0), { fams: RESI, sd: 120 + q * 30, lit: 1.1, depth: 12, shop: null, base: v.y + 16.5 }); } }

  // ───────────────────────── home alleys ─────────────────────────
  for (const side of [-1, 1]) { street(side, underX + 6, alley, { d: 6, h: [2, 4], fams: [...RESI, ...SLUM], shops: [...SHUT, 'shop_vend0', ...FOOD], signs: 0.5, jade: 0.25, people: 0.3, clutter: 0.5, seed: 20 }); street(side, alley, cx + 26, { d: 5, h: [2, 4], fams: RESI, shops: ['shop_vend0', 'shop_vend0', ...FOOD, ...SHUT, 'shop_glass0'], signs: 0.55, jade: 0.15, lit: 1.3, people: 0.6, stalls: 0.2, clutter: 0.6, seed: 23 }); pave(side, underX + 4, cx + 26, 7.6); }
  r = rng(91); lanterns(alley + 10, cx + 10, 34, 5, [12.8, 14.5]); wires(home, cx, 36, 5, [12.5, 20]); for (let s = home; s < alley; s += 34) lampPost(s, s % 3 > 1.5 ? 1 : -1, 1.3);

  // ───────────────────────── second row everywhere the street is a canyon ─────────────────────────
  towers(wrapStart, market, 58, [52, 90], [50, 130], [-1, 1], 12); towers(market, shrineIn, 60, [40, 80], [58, 140], [-1, 1], 13); towers(sOut, w0, 60, [40, 80], [30, 90], [-1, 1], 14); towers(dropLand, under, 58, [42, 80], [40, 130], [-1, 1], 15); towers(underX, cx, 64, [44, 90], [30, 95], [-1, 1], 16);

  // ───────────────────────── far megastructures ─────────────────────────
  r = rng(101); const bx = 520, bz = -560;
  for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283 + U(-0.12, 0.12), q = U(1750, 2350); field.add(`mega${i % 5}`, bx + Math.sin(a) * q, -40, bz + Math.cos(a) * q, a + Math.PI + U(-0.5, 0.5), [seed(), 0, U(0.85, 1.3), 0], undefined, U(0.95, 1.35)); }
  for (let i = 0; i < 46; i++) { const a = r() * 6.283, q = U(700, 1700), x = bx + Math.sin(a) * q * 0.95, z = bz + Math.cos(a) * q * 1.05, n = path.near(x, z); if (n.d < 260) continue; field.add(chance(0.5) ? 'mega5' : 'mega6', x, U(-60, -10), z, r() * 6, [seed(), 0, U(0.6, 1.2), 0], undefined, U(0.8, 1.2), U(0.7, 1.15), U(0.8, 1.2)); }
  // marshal posts all round
  r = rng(111); for (let s = 60; s < L; s += 170) for (const side of [-1, 1]) { path.at(s + side * 20, side, A); if (A.up < 0.8 || (s > under - 40 && s < underX + 10)) continue; const q = side * (A.half + 1.15); field.add('marshal', A.x + A.rx * q, A.ey - 0.2, A.z + A.rz * q, Math.atan2(-A.rz, A.rx), [seed(), 0, 1, 0]); }
  void CROSS; return P;
}
