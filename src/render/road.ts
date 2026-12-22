/**
 * Road view: sweeps a cross-section along the track into two BatchedMeshes (opaque, blended), so the whole circuit costs a
 * handful of draw calls and is still culled and LODed per chunk. Everything visible on the surface happens in the shader.
 */
import * as THREE from 'three';
import { TrackFlag, type RaceState, type RoadStyle, type RoadView, type TrackFrame, type TrackRuntime } from '../core/types';
import { islandHalf } from '../sim/track';
import type { Engine } from './engine';
import { FEATURE_FRAG, FEATURE_VERT, RAIL_GLASS_FRAG, ROAD_FRAG, ROAD_GLASS_FRAG, ROAD_VERT } from './glsl/road';
import { Pickups } from './pickups';

const TAU = Math.PI * 2;
/** Outline segment in (x, h): x = side * (k * halfWidth + off). `n` minimum subdivisions. */
interface Seg { k0: number; o0: number; h0: number; k1: number; o1: number; h1: number; part: number }

class Geo {
  pos: number[] = []; nor: number[] = []; tan: number[] = []; road: number[] = []; aux: number[] = []; idx: number[] = [];
  get n() { return this.pos.length / 3; }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const f = (a: number[], n: number) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('tangent3', f(this.tan, 3)); g.setAttribute('aRoad', f(this.road, 4)); g.setAttribute('aAux', f(this.aux, 4));
    g.setIndex(this.idx);
    return g;
  }
}

/** Position / normal at lateral arc x and height h for a frame, n2 = normal in the local (right, up) plane. */
const place = (() => {
  return (fr: TrackFrame, x: number, h: number, nx: number, nh: number, nt: number, out: number[], nout: number[]) => {
    const c = fr.curl, a = c * x; let ox: number, oy: number, cs: number, sn: number;
    if (Math.abs(a) < 1e-4) { ox = x; oy = 0.5 * c * x * x; cs = 1; sn = a; } else { cs = Math.cos(a); sn = Math.sin(a); ox = sn / c; oy = (1 - cs) / c; }
    const kr = ox - sn * h, ku = oy + cs * h, r = fr.r, u = fr.u, t = fr.t, p = fr.pos;
    out.push(p.x + r.x * kr + u.x * ku, p.y + r.y * kr + u.y * ku, p.z + r.z * kr + u.z * ku);
    const nr = nx * cs - nh * sn, nu = nx * sn + nh * cs;
    nout.push(r.x * nr + u.x * nu + t.x * nt, r.y * nr + u.y * nu + t.y * nt, r.z * nr + u.z * nu + t.z * nt);
  };
})();

interface Chunk { s0: number; s1: number; flags: number; center: THREE.Vector3; ids: { mesh: THREE.BatchedMesh; near: number; far: number }[]; lod: number }

export class Road implements RoadView {
  readonly group = new THREE.Group();
  private chunks: Chunk[] = [];
  private mats: THREE.Material[] = [];
  private meshes: THREE.BatchedMesh[] = [];
  private extra: THREE.BufferGeometry[] = [];
  private lineTex: THREE.DataTexture;
  private uCarS = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) };
  private uEmp = { value: Array.from({ length: 4 }, () => new THREE.Vector4()) };
  private pickups: Pickups;

  constructor(private track: TrackRuntime, private style: RoadStyle, private engine: Engine) {
    this.group.name = 'road'; engine.roadWet = style.wetness; engine.railAt = style.rail === 'barrier' ? 0.12 : style.rail === 'none' ? 0.05 : 0.30;
    this.lineTex = this.buildLineTexture();
    this.buildRoad();
    this.buildFeatures();
    this.pickups = new Pickups(track, style, engine);
    this.group.add(this.pickups.group);
  }

  /** Racing line offset, cornering load, kerb weight left and right, sampled along the lap. */
  private buildLineTexture() {
    const T = this.track, n = 2048, d = new Float32Array(n * 4), fr = T.makeFrame(), L = T.length;
    const kap = new Float32Array(n), kl = new Float32Array(n), kr = new Float32Array(n), S = L / n;
    for (let i = 0; i < n; i++) kap[i] = T.frameAt((i / n) * L, fr).kappa;
    const spread = Math.ceil(14 / S);
    for (let i = 0; i < n; i++) {
      let r = 0, l = 0, k = 0;
      for (let j = -spread; j <= spread; j++) { const v = kap[(i + j + n) % n]; r = Math.max(r, v); l = Math.max(l, -v); k += Math.abs(v); }
      const f = (v: number) => Math.min(1, Math.max(0, (v - 0.0042) / 0.0022));
      // inside of the bend always, outside where the road opens up
      kr[i] = Math.max(f(r), f(l) * 0.75); kl[i] = Math.max(f(l), f(r) * 0.75);
      d[i * 4 + 1] = Math.min(1, (k / (2 * spread + 1)) * 110 + 0.12);
    }
    const sm = Math.max(1, Math.ceil(5 / S));
    for (let i = 0; i < n; i++) {
      const s = (i / n) * L; T.frameAt(s, fr);
      const closed = Math.abs(fr.curl) * fr.width > 1.2;
      let a = 0, b = 0; for (let j = -sm; j <= sm; j++) { a += kl[(i + j + n) % n]; b += kr[(i + j + n) % n]; }
      d[i * 4] = T.line(s, 100).x; d[i * 4 + 2] = closed ? 0 : a / (2 * sm + 1); d[i * 4 + 3] = closed ? 0 : b / (2 * sm + 1);
    }
    const t = new THREE.DataTexture(d, n, 1, THREE.RGBAFormat, THREE.FloatType);
    t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  }

  private uniforms() {
    const s = this.style, S = this.engine.shared, L = this.track.length, c = (h: string) => ({ value: new THREE.Color(h) });
    const adj = (p: number) => L / Math.max(1, Math.round(L / p));
    return {
      agShadow0: S.agShadow0, agShadow1: S.agShadow1, agShadow2: S.agShadow2, agEnv: S.agEnv, agEnvLod: S.agEnvLod,
      agAsphalt: S.agAsphalt, agNoiseTex: S.agNoiseTex, agRipple: S.agRipple, tLine: { value: this.lineTex },
      uBase: c(s.base), uLine: c(s.line), uEdge: c(s.edge), uKerbA: c(s.kerbA), uKerbB: c(s.kerbB), uRailCol: c(s.railColor), uBoost: { value: boostColor(s) },
      uStyle: { value: new THREE.Vector4(s.edgeEmissive, s.roughness, s.wetness, L) }, uPer: { value: new THREE.Vector4(adj(1.5), adj(48), adj(6.4), adj(9)) },
      uStart: { value: this.track.startS }, uCarS: this.uCarS, uEmp: this.uEmp,
    };
  }

  private outline(rail: RoadStyle['rail'], curl: number, tube: boolean, norail: boolean, clear: boolean, lod: number): { solid: Seg[]; glass: Seg[] } {
    const solid: Seg[] = [], glass: Seg[] = [];
    const seg = (a: Seg[], k0: number, o0: number, h0: number, k1: number, o1: number, h1: number, part: number) => a.push({ k0, o0, h0, k1, o1, h1, part });
    if (tube) {
      seg(clear ? glass : solid, -1, 0, 0, 1, 0, 0, clear ? 10 : 0);
      if (!clear) seg(solid, 1, 0, -0.45, -1, 0, -0.45, 3);
      return { solid, glass };
    }
    // right side, top to bottom; the left side is mirrored afterwards
    const right: Seg[] = [], rg: Seg[] = [], lip = norail ? 0.06 : 0.24;
    seg(right, 1, 0, 0, 1, 0.06, lip * 0.22, 1);
    seg(right, 1, 0.06, lip * 0.22, 1, 0.15, lip * 0.86, 2);
    seg(right, 1, 0.15, lip * 0.86, 1, 0.20, lip, 1);
    seg(right, 1, 0.20, lip, 1, 0.55, lip, 1);
    seg(right, 1, 0.55, lip, 1, 0.66, lip - 0.12, 1);
    seg(right, 1, 0.66, lip - 0.12, 1, 0.66, -0.52, 1);
    if (clear) { seg(right, 1, 0.66, -0.52, 1, 0.30, -0.62, 1); seg(right, 1, 0.30, -0.62, 1, -0.25, -0.62, 3); seg(right, 1, -0.25, -0.62, 1, -0.25, -0.04, 3); }
    else if (lod === 0) {
      seg(right, 1, 0.66, -0.52, 1, 0.20, -0.86, 1); seg(right, 1, 0.20, -0.86, 0.58, 0, -0.95, 3);
      seg(right, 0.58, 0, -0.95, 0.54, 0, -1.6, 3); seg(right, 0.54, 0, -1.6, 0.36, 0, -1.6, 3); seg(right, 0.36, 0, -1.6, 0.32, 0, -0.95, 3); seg(right, 0.32, 0, -0.95, 0, 0, -0.95, 3);
    } else { seg(right, 1, 0.66, -0.52, 0.5, 0, -1.25, 3); seg(right, 0.5, 0, -1.25, 0, 0, -1.25, 3); }
    if (!norail && rail !== 'none') {
      if (rail === 'barrier') {
        seg(right, 1, 0.10, 0.24, 1, 0.24, 0.92, 4); seg(right, 1, 0.24, 0.92, 1, 0.27, 1.0, 5); seg(right, 1, 0.27, 1.0, 1, 0.46, 1.0, 4); seg(right, 1, 0.46, 1.0, 1, 0.54, 0.24, 4);
      } else if (rail === 'glass') {
        seg(rg, 1, 0.30, 0.26, 1, 0.42, 1.10, 11);
        seg(right, 1, 0.38, 1.10, 1, 0.39, 1.16, 5); seg(right, 1, 0.39, 1.16, 1, 0.49, 1.17, 4); seg(right, 1, 0.49, 1.17, 1, 0.48, 1.09, 4); seg(right, 1, 0.48, 1.09, 1, 0.38, 1.10, 4);
      } else {
        for (const h of [0.56, 0.98]) { const w = h > 0.8 ? 0.05 : 0.032; seg(right, 1, 0.36 - w, h, 1, 0.36, h + w, 5); seg(right, 1, 0.36, h + w, 1, 0.36 + w, h, 4); seg(right, 1, 0.36 + w, h, 1, 0.36, h - w, 4); seg(right, 1, 0.36, h - w, 1, 0.36 - w, h, 5); }
      }
    }
    seg(clear ? glass : solid, -1, 0, 0, 1, 0, 0, clear ? 10 : 0);
    const mirror = (a: Seg[]) => a.map((q) => ({ k0: -q.k1, o0: -q.o1, h0: q.h1, k1: -q.k0, o1: -q.o0, h1: q.h0, part: q.part }));
    solid.push(...right, ...mirror(right)); glass.push(...rg, ...mirror(rg));
    void curl;
    return { solid, glass };
  }

  private sweep(g: Geo, segs: Seg[], rows: TrackFrame[], ss: number[], s0: number, wet: number[], tun: number[], lod: number) {
    for (const q of segs) {
      const surface = q.part === 0 || q.part === 10;
      let maxC = 0, maxW = 0; for (const r of rows) { maxC = Math.max(maxC, Math.abs(r.curl)); maxW = Math.max(maxW, r.width); }
      const span = Math.abs((q.k1 - q.k0) * maxW * 0.5 + q.o1 - q.o0);
      const n = Math.max(surface ? (lod ? 4 : 8) : 1, Math.ceil((span * maxC) / (lod ? 0.30 : 0.13)));
      const base = g.n, tmpN: number[] = [];
      for (let i = 0; i < rows.length; i++) {
        const fr = rows[i], hw = fr.width * 0.5;
        const x0 = q.k0 * hw + q.o0, x1 = q.k1 * hw + q.o1, dx = x1 - x0, dh = q.h1 - q.h0, l = Math.hypot(dx, dh) || 1, nx = -dh / l, nh = dx / l;
        for (let j = 0; j <= n; j++) {
          const f = j / n, x = x0 + dx * f, h = q.h0 + dh * f;
          tmpN.length = 0; place(fr, x, h, nx, nh, 0, g.pos, tmpN); g.nor.push(tmpN[0], tmpN[1], tmpN[2]);
          g.tan.push(fr.t.x, fr.t.y, fr.t.z); g.road.push(ss[i] - s0, x, hw, q.part); g.aux.push(this.track.wrap(s0), h, wet[i], tun[i]);
        }
      }
      const w = n + 1;
      for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n; j++) { const a = base + i * w + j, b = a + 1, c = a + w, d = c + 1; g.idx.push(a, b, c, b, d, c); }
    }
  }

  /** Box across the road between two stations (ribs), or a post. Local corners in (x, h), thickness along s. */
  private box(g: Geo, s: number, th: number, pts: [number, number][], part: number, s0: number, sub: number) {
    const T = this.track, f0 = T.frameAt(s - th / 2, T.makeFrame()), f1 = T.frameAt(s + th / 2, T.makeFrame()), nT: number[] = [], sw = T.wrap(s0);
    const put = (fr: TrackFrame, sl: number, x: number, h: number, nx: number, nh: number, nt: number) => { nT.length = 0; place(fr, x, h, nx, nh, nt, g.pos, nT); g.nor.push(nT[0], nT[1], nT[2]); g.tan.push(fr.t.x, fr.t.y, fr.t.z); g.road.push(sl, x, fr.width / 2, part); g.aux.push(sw, h, 0, 0); };
    const a0 = s - th / 2 - s0, a1 = s + th / 2 - s0;
    for (let k = 0; k < pts.length; k++) { // skin
      const [x0, h0] = pts[k], [x1, h1] = pts[(k + 1) % pts.length], dx = x1 - x0, dh = h1 - h0, l = Math.hypot(dx, dh); if (l < 1e-4) continue;
      const n = Math.max(1, Math.ceil(Math.abs(dx) / sub)), b = g.n, nx = -dh / l, nh = dx / l;
      for (let j = 0; j <= n; j++) { const f = j / n; put(f0, a0, x0 + dx * f, h0 + dh * f, nx, nh, 0); put(f1, a1, x0 + dx * f, h0 + dh * f, nx, nh, 0); }
      for (let j = 0; j < n; j++) { const q = b + j * 2; g.idx.push(q, q + 2, q + 1, q + 2, q + 3, q + 1); }
    }
    for (const e of [0, 1]) { // faces, as a strip between the first and second half of the outline
      const fr = e ? f1 : f0, sl = e ? a1 : a0, [p0, p1, p2, p3] = pts, n = Math.max(1, Math.ceil(Math.max(Math.abs(p1[0] - p0[0]), Math.abs(p2[0] - p3[0])) / sub)), b = g.n;
      for (let j = 0; j <= n; j++) { const f = j / n; put(fr, sl, p3[0] + (p2[0] - p3[0]) * f, p3[1] + (p2[1] - p3[1]) * f, 0, 0, e ? 1 : -1); put(fr, sl, p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f, 0, 0, e ? 1 : -1); }
      for (let j = 0; j < n; j++) { const q = b + j * 2; if (e) g.idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); else g.idx.push(q, q + 2, q + 1, q + 2, q + 3, q + 1); }
    }
  }

  private buildRoad() {
    const T = this.track, L = T.length, st = this.style, hard = st.kind === 'hardlight', LEN = 56;
    // cut the lap into chunks at every change of construction
    const cuts = new Set<number>([0]);
    for (const z of T.features.zones) if (z.kind === 'gap' || z.kind === 'norail' || z.kind === 'glass' || (hard && z.tag === 'deck')) { cuts.add(T.wrap(z.s0)); cuts.add(T.wrap(z.s1)); }
    const fr = T.makeFrame(); let wasTube = false;
    for (let s = 0; s < L; s += 1) { T.frameAt(s, fr); const tube = fr.curl * fr.width > TAU * 0.985; if (tube !== wasTube && s > 0) cuts.add(s); wasTube = tube; }
    const list = [...cuts].sort((a, b) => a - b).filter((v, i, a) => i === 0 || v - a[i - 1] > 0.6); list.push(L);
    const solidN: { c: Chunk; g: THREE.BufferGeometry; far: THREE.BufferGeometry }[] = [], glassN: typeof solidN = [], railN: typeof solidN = [];
    for (let i = 0; i < list.length - 1; i++) {
      const a = list[i], b = list[i + 1]; if (b - a < 0.05) continue;
      const mid = T.frameAt((a + b) / 2, T.makeFrame()), fl = mid.flags;
      if (fl & TrackFlag.Gap) continue;
      const tube = mid.curl * mid.width > TAU * 0.985, norail = !!(fl & TrackFlag.NoRail), clear = this.seeThrough((a + b) / 2);
      const n = Math.max(1, Math.round((b - a) / LEN));
      for (let k = 0; k < n; k++) {
        const s0 = a + ((b - a) * k) / n, s1 = a + ((b - a) * (k + 1)) / n;
        const chunk: Chunk = { s0, s1, flags: fl, center: T.toWorld((s0 + s1) / 2, 0, 0, new THREE.Vector3()), ids: [], lod: -1 };
        this.chunks.push(chunk);
        let kmax = 0; for (let q = 0; q <= 8; q++) { T.frameAt(s0 + ((s1 - s0) * q) / 8, fr); kmax = Math.max(kmax, Math.hypot(fr.kappa, fr.pitch)); }
        const out: Geo[][] = [];
        for (const lod of [0, 1]) {
          const step = lod ? Math.min(14, Math.max(2.5, Math.sqrt(0.5 / Math.max(kmax, 1e-4)))) : Math.min(4, Math.max(0.9, Math.sqrt(0.035 / Math.max(kmax, 1e-4))));
          const m = Math.max(1, Math.ceil((s1 - s0) / step)), rows: TrackFrame[] = [], ss: number[] = [], wet: number[] = [], tun: number[] = [];
          for (let q = 0; q <= m; q++) {
            const s = s0 + ((s1 - s0) * q) / m; rows.push(T.frameAt(s, T.makeFrame())); ss.push(s);
            let w = 0, t = 0; for (let e = -4; e <= 4; e++) { const f = T.flagsAt(s + e * 3); if (f & TrackFlag.Wet) w += 1 / 9; if (f & TrackFlag.Tunnel) t += 1 / 9; } wet.push(w); tun.push(t);
          }
          const { solid, glass } = this.outline(st.rail, mid.curl, tube, norail, clear, lod);
          const gs = new Geo(), gg = new Geo(), gr = new Geo();
          this.sweep(gs, solid, rows, ss, s0, wet, tun, lod);
          this.sweep(gg, glass.filter((q) => q.part === 10), rows, ss, s0, wet, tun, lod);
          this.sweep(gr, glass.filter((q) => q.part === 11), rows, ss, s0, wet, tun, lod);
          if (lod === 0) this.details(gs, s0, s1, tube, norail, clear);
          this.caps(gs, s0, s1, a, b, tube, clear);
          out.push([gs, gg, gr]);
        }
        const [near, far] = out;
        if (near[0].n) solidN.push({ c: chunk, g: near[0].build(), far: far[0].build() });
        if (near[1].n) glassN.push({ c: chunk, g: near[1].build(), far: far[1].build() });
        if (near[2].n) railN.push({ c: chunk, g: near[2].build(), far: far[2].build() });
      }
    }
    const U = this.uniforms(), defs = { ROAD_KIND: st.kind === 'ceramic' ? 0 : st.kind === 'asphalt' ? 1 : 2, RAIL_KIND: st.rail === 'glass' ? 0 : st.rail === 'barrier' ? 1 : 2 };
    const solidM = new THREE.ShaderMaterial({ name: 'agRoad', vertexShader: ROAD_VERT, fragmentShader: ROAD_FRAG, uniforms: U, defines: defs });
    const surfM = new THREE.ShaderMaterial({ name: 'agRoadGlass', vertexShader: ROAD_VERT, fragmentShader: ROAD_GLASS_FRAG, uniforms: U, defines: defs, transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true });
    const railM = new THREE.ShaderMaterial({ name: 'agRailGlass', vertexShader: ROAD_VERT, fragmentShader: RAIL_GLASS_FRAG, uniforms: U, defines: defs, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
    this.mats.push(solidM, surfM, railM);
    this.batch(solidN, solidM, 'road', 0, true);
    this.batch(glassN, surfM, 'roadGlass', -50, false);
    this.batch(railN, railM, 'roadRail', 20, false);
  }

  private batch(list: { c: Chunk; g: THREE.BufferGeometry; far: THREE.BufferGeometry }[], mat: THREE.Material, name: string, order: number, shadow: boolean) {
    if (!list.length) return;
    let v = 0, ix = 0; for (const e of list) for (const g of [e.g, e.far]) { v += g.attributes.position.count; ix += g.index!.count; }
    const m = new THREE.BatchedMesh(list.length * 2, v, ix, mat);
    m.name = name; m.renderOrder = order; m.castShadow = shadow; m.receiveShadow = false; m.sortObjects = false; m.perObjectFrustumCulled = true; m.frustumCulled = false;
    for (const e of list) {
      const near = m.addInstance(m.addGeometry(e.g)), far = m.addInstance(m.addGeometry(e.far));
      m.setVisibleAt(near, false); e.c.ids.push({ mesh: m, near, far }); e.g.dispose(); e.far.dispose();
    }
    this.meshes.push(m); this.group.add(m);
  }

  /** Ribs, rail posts. */
  private details(g: Geo, s0: number, s1: number, tube: boolean, norail: boolean, clear: boolean) {
    const T = this.track, fr = T.makeFrame(), rail = this.style.rail;
    const every = (p: number, f: (s: number, hw: number) => void) => { for (let k = Math.ceil(s0 / p - 1e-6); k * p < s1 - 1e-3; k++) { const s = k * p; T.frameAt(s, fr); f(s, fr.width / 2); } };
    if (tube) { every(8, (s, hw) => { this.box(g, s, 0.5, [[-hw, clear ? -0.05 : -0.4], [hw, clear ? -0.05 : -0.4], [hw, -0.85], [-hw, -0.85]], 3, s0, 1.4); }); return; }
    every(8, (s, hw) => this.box(g, s, clear ? 0.34 : 0.55, clear ? [[-hw - 0.3, -0.10], [hw + 0.3, -0.10], [hw + 0.3, -0.52], [-hw - 0.3, -0.52]] : [[-hw - 0.45, -0.60], [hw + 0.45, -0.60], [hw * 0.8, -1.38], [-hw * 0.8, -1.38]], 3, s0, 2.2));
    if (norail || rail === 'none' || rail === 'barrier') return;
    every(rail === 'glass' ? 4 : 6, (s, hw) => {
      for (const sd of [-1, 1]) {
        const p: [number, number][] = rail === 'glass' ? [[hw + 0.40, 1.10], [hw + 0.50, 1.10], [hw + 0.46, 0.22], [hw + 0.30, 0.22]] : [[hw + 0.33, 1.02], [hw + 0.41, 1.02], [hw + 0.44, 0.22], [hw + 0.30, 0.22]];
        const q = sd > 0 ? p : ([[-p[1][0], p[1][1]], [-p[0][0], p[0][1]], [-p[3][0], p[3][1]], [-p[2][0], p[2][1]]] as [number, number][]);
        this.box(g, s, 0.09, q, 4, s0, 9);
      }
    });
  }

  /** Glass zones and hard light, which may contain solid sections: `custom` zones tagged 'deck'. */
  private seeThrough(s: number): boolean {
    const T = this.track; if (T.flagsAt(s) & TrackFlag.Glass) return true;
    return this.style.kind === 'hardlight' && !T.features.zones.some((z) => z.kind === 'custom' && z.tag === 'deck' && T.wrap(s - z.s0) < z.s1 - z.s0);
  }

  /** Close the cross-section where the road is cut: at gaps, and where a solid deck meets glass that shows its end. */
  private caps(g: Geo, s0: number, s1: number, a: number, b: number, tube: boolean, clear: boolean) {
    const T = this.track, open = (s: number) => !!(T.flagsAt(s) & TrackFlag.Gap) || (!clear && this.seeThrough(s));
    for (const [s, dir, edge] of [[s0, -1, s0 - a < 1e-6], [s1, 1, b - s1 < 1e-6]] as [number, number, boolean][]) {
      if (!edge || !open(s + dir * 0.7)) continue;
      const fr = T.frameAt(s - dir * 0.01, T.makeFrame()), hw = fr.width / 2, n = tube ? 40 : 14, base = g.n, tn: number[] = [], ex = tube ? 0 : 0.62;
      for (let j = 0; j <= n; j++) for (const top of [0, 1]) {
        const x = -hw - ex + ((2 * hw + 2 * ex) * j) / n, h = top ? 0 : tube ? -0.45 : clear ? -0.6 : -0.95 - 0.3 * (1 - Math.abs(x) / (hw + ex));
        tn.length = 0; place(fr, x, h, 0, 0, dir, g.pos, tn); g.nor.push(tn[0], tn[1], tn[2]); g.tan.push(fr.r.x, fr.r.y, fr.r.z); g.road.push(s - s0, x, hw, 8); g.aux.push(T.wrap(s0), h, 0, 0);
      }
      for (let j = 0; j < n; j++) { const q = base + j * 2; if (dir > 0) g.idx.push(q, q + 2, q + 1, q + 2, q + 3, q + 1); else g.idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
    }
  }

  // ───────── boost pads, ramps, islands, chevron boards ─────────
  private buildFeatures() {
    const T = this.track, F = T.features, L = T.length, fr = T.makeFrame();
    const pos: number[] = [], nor: number[] = [], tan: number[] = [], uv: number[] = [], kind: number[] = [], idx: number[] = [], nT: number[] = [];
    const vert = (s: number, x: number, h: number, nx: number, nh: number, nt: number, u: [number, number, number, number], k: [number, number, number, number]) => {
      T.frameAt(s, fr); nT.length = 0; place(fr, x, h, nx, nh, nt, pos, nT); const l = Math.hypot(nT[0], nT[1], nT[2]) || 1; nor.push(nT[0] / l, nT[1] / l, nT[2] / l); tan.push(fr.t.x, fr.t.y, fr.t.z); uv.push(...u); kind.push(...k); return pos.length / 3 - 1;
    };
    const grid = (w: number, rows: number, base: number, flip = false) => { for (let i = 0; i < rows - 1; i++) for (let j = 0; j < w - 1; j++) { const a = base + i * w + j, b = a + 1, c = a + w, d = c + 1; if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); } };

    for (const p of F.boosts) { // raised 4 cm, bevelled
      const w = p.w, len = p.len, m = Math.max(4, Math.ceil(len / 0.8)), h = 0.035, bv = 0.12; let base = pos.length / 3;
      for (let i = 0; i <= m; i++) for (let j = 0; j <= 4; j++) { const v = (len * i) / m, x = w * (j / 4 - 0.5); vert(p.s - len / 2 + v, p.x + x, h + T.rampHeight(p.s - len / 2 + v, p.x + x), 0, 1, 0, [x, v, w, len], [0, 0, 0, 0]); }
      grid(5, m + 1, base);
      for (const sd of [-1, 1]) { base = pos.length / 3; for (let i = 0; i <= m; i++) for (const o of sd > 0 ? [0, 1] : [1, 0]) { const v = (len * i) / m; vert(p.s - len / 2 + v, p.x + sd * (w / 2 + o * bv), o ? 0.002 : h, sd * 0.3, 1, 0, [0, v, w, len], [0, 1, 0, 0]); } grid(2, m + 1, base); }
      for (const e of [0, 1]) { base = pos.length / 3; for (const o of e ? [0, 1] : [1, 0]) for (const x of [-w / 2, w / 2]) vert(p.s + (e ? 1 : -1) * (len / 2 + o * bv), p.x + x, o ? 0.002 : h, 0, 1, e ? 0.3 : -0.3, [x, 0, w, len], [0, 1, 0, 0]); grid(2, 2, base); }
    }
    for (const r of F.ramps) {
      const len = r.s1 - r.s0, m = Math.ceil(len / 0.8), full = r.w === Infinity, n = 8;
      const W = (s: number) => (full ? T.frameAt(s, fr).width - 0.02 : r.w), X = full ? 0 : r.x; let base = pos.length / 3;
      const slope = (s: number, x: number) => (T.rampHeight(s + 0.2, x) - T.rampHeight(s - 0.2, x)) / 0.4;
      for (let i = 0; i <= m; i++) { const s = r.s0 + (len * i) / m, w = W(s); for (let j = 0; j <= n; j++) { const x = X + w * (j / n - 0.5), q = Math.min(s, r.s1 - 0.01), h = T.rampHeight(q, Math.max(X - w / 2 + 0.01, Math.min(X + w / 2 - 0.01, x))); vert(s, x, h + 0.012, 0, 1, -slope(Math.min(s, r.s1 - 0.3), x), [x - X, s - r.s0, w, len], [1, 0, 0, 0]); } }
      grid(n + 1, m + 1, base);
      for (const sd of [-1, 1]) { base = pos.length / 3; for (let i = 0; i <= m; i++) { const s = r.s0 + (len * i) / m, w = W(s), h = T.rampHeight(Math.min(s, r.s1 - 0.01), X + sd * (w / 2 - 0.02)); for (const o of sd > 0 ? [1, 0] : [0, 1]) vert(s, X + sd * w * 0.5, o ? h : 0, sd, 0, 0, [s, o ? h : 0, w, len], [1, 1, 0, 0]); } grid(2, m + 1, base); }
      base = pos.length / 3; const w = W(r.s1); // lip face
      for (let j = 0; j <= n; j++) { const x = X + w * (j / n - 0.5); vert(r.s1, x, 0, 0, 0, 1, [x, 0, w, len], [1, 1, 0, 0]); vert(r.s1, x, r.h + 0.012, 0, 0, 1, [x, r.h, w, len], [1, 1, 0, 0]); }
      for (let j = 0; j < n; j++) { const q = base + j * 2; idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
    }
    for (const is of F.islands) {
      const len = is.s1 - is.s0, m = Math.ceil(len / 1), H = 0.82;
      // outline pieces: [inset at bottom, h0, inset at top, h1, light]
      const pieces: [number, number, number, number, number][] = [[0, 0, 0.10, 0.62, 0], [0.10, 0.62, 0.14, 0.72, 1], [0.14, 0.72, 0.26, H, 0]];
      for (const sd of [-1, 1]) for (const [a0, h0, a1, h1, light] of pieces) {
        const base = pos.length / 3, l = Math.hypot(a1 - a0, h1 - h0);
        for (let i = 0; i <= m; i++) { const d = (len * i) / m, hw = islandHalf(is, Math.min(len - 1e-3, Math.max(1e-3, d))), nose = 1 - Math.min(1, Math.min(d, len - d) / 7); for (const o of sd > 0 ? [1, 0] : [0, 1]) { const ins = Math.min(hw * 0.7, o ? a1 : a0); vert(is.s0 + d, is.x + sd * (hw - ins), o ? h1 : h0, (sd * (h1 - h0)) / l, (a1 - a0) / l, 0, [d, o ? h1 : h0, hw, len], [2, light, nose, 0]); } }
        grid(2, m + 1, base);
      }
      let base = pos.length / 3;
      for (let i = 0; i <= m; i++) { const d = (len * i) / m, hw = islandHalf(is, Math.min(len - 1e-3, Math.max(1e-3, d))), nose = 1 - Math.min(1, Math.min(d, len - d) / 7); for (const sd of [-1, 1]) vert(is.s0 + d, is.x + sd * (hw - Math.min(hw * 0.7, 0.26)), H, 0, 1, 0, [d, H, hw, len], [2, 0, nose, 0]); }
      grid(2, m + 1, base);
      for (const e of [0, 1]) { base = pos.length / 3; const hw = islandHalf(is, 1e-3); for (const h of [0, H]) for (const sd of e ? [1, -1] : [-1, 1]) vert(e ? is.s1 : is.s0, is.x + sd * hw * 0.95, h, 0, 0, e ? 1 : -1, [sd * hw, h, hw, len], [2, 0, 1, 0]); grid(2, 2, base); }
    }
    // chevron boards on the outside of tight bends, from the braking zone to the apex
    if (this.style.rail !== 'none' && this.style.boards !== false) {
      const STEP = 3.4, n = Math.floor(L / STEP); let cool = 0;
      for (let i = 0; i < n; i++) {
        const s = i * STEP; let k = 0; for (let j = 0; j <= 9; j++) { const q = T.frameAt(s + j * 4, fr).kappa; if (Math.abs(q) > Math.abs(k)) k = q; }
        T.frameAt(s, fr); const fl = fr.flags;
        if (Math.abs(k) < 0.0095 || fl & (TrackFlag.Gap | TrackFlag.NoRail | TrackFlag.Grav) || Math.abs(fr.curl) * fr.width > 0.6) { cool = 0; continue; }
        cool++; if (cool > 16) continue;
        const sd = k > 0 ? -1 : 1, W = 2.7, H = 1.05, y0 = 1.42, base = pos.length / 3; // turning right: the board is on the left and points right. Seen from the road that is along the road on both sides; u runs along it on the left, against it on the right
        const lean = 0.10, hw = fr.width / 2 + 0.44;
        for (const v of [0, 1]) for (const u of [0, 1]) vert(s + (sd > 0 ? 1 - u : u) * W - W / 2, sd * (hw + lean * v), y0 + v * H, -sd, 0.1, 0, [(u - 0.5) * W, (v - 0.5) * H, W, H], [3, -sd, 0, 0]);
        idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        const b2 = pos.length / 3; for (const v of [0, 1]) for (const u of [0, 1]) vert(s + (sd > 0 ? u : 1 - u) * W - W / 2, sd * (hw + lean * v + 0.06), y0 + v * H, sd, 0, 0, [(u - 0.5) * W, (v - 0.5) * H, W, H], [3, 1, 0, 1]);
        idx.push(b2, b2 + 1, b2 + 2, b2 + 1, b2 + 3, b2 + 2);
      }
    }
    if (!idx.length) return;
    // split by position into a few meshes so culling still works
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(pos, 3)); g.setAttribute('normal', f(nor, 3)); g.setAttribute('tangent3', f(tan, 3)); g.setAttribute('aUv', f(uv, 4)); g.setAttribute('aKind', f(kind, 4)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'agRoadFeatures', vertexShader: FEATURE_VERT, fragmentShader: FEATURE_FRAG, uniforms: this.uniforms(), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    m.name = 'roadFeatures'; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = false; this.extra.push(g); this.mats.push(m.material as THREE.Material); this.group.add(m);
  }

  update(dt: number, time: number, race: RaceState | null) {
    const c = this.engine.cameraPos;
    for (const k of this.chunks) {
      const lod = k.center.distanceToSquared(c) < 210 * 210 ? 0 : 1;
      if (lod === k.lod) continue; k.lod = lod;
      for (const i of k.ids) { i.mesh.setVisibleAt(i.near, lod === 0); i.mesh.setVisibleAt(i.far, lod === 1); }
    }
    const cs = this.uCarS.value, em = this.uEmp.value;
    for (let i = 0; i < 8; i++) { const v = race?.cars[i]; if (v && v.h < 3 && v.respawnTime <= 0) cs[i].set(v.s, v.x, v.speed, 1); else cs[i].w = 0; }
    for (let i = 0; i < 4; i++) { const e = race?.emps[i]; if (e && e.alive) em[i].set(e.s, Math.min(1, e.age * 6), 0, 0); else em[i].y = 0; }
    this.pickups.update(dt, time, race);
  }

  dispose() {
    this.meshes.forEach((m) => m.dispose()); this.mats.forEach((m) => m.dispose()); this.extra.forEach((g) => g.dispose()); this.lineTex.dispose(); this.pickups.dispose();
    this.group.removeFromParent();
  }
}

/** Boost pads and ramps share one warm "go" colour unless the edge colour is already warm: then a cool one. */
function boostColor(s: RoadStyle): THREE.Color {
  const e = new THREE.Color(s.edge), h = { h: 0, s: 0, l: 0 }; e.getHSL(h);
  const warm = h.h < 0.17 || h.h > 0.92;
  return new THREE.Color(warm ? '#19d3c5' : '#ff7a18');
}
