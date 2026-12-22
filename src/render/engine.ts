/**
 * The frame, in one renderer.render() call:
 *   shadows → opaque (MSAA) ─ hook ─ gbuffer, AO + shafts, SSR, composite + fog → blended objects ─ hook ─ velocity, TAA,
 *   DOF, motion blur, bloom, lens, grade → canvas.
 * Two empty meshes at the ends of the transparent list are the hooks, so the scene graph is traversed only once and all
 * fullscreen passes run through renderBufferDirect.
 */
import * as THREE from 'three';
import type { FrameFx, Look, Quality, RenderEngine, ViewRect } from '../core/types';
import { installChunks } from './chunks';
import { F, FrameBlock } from './frame';
import { AG_CARS, AG_LIGHTS } from './glsl/common';
import * as G from './glsl/post';
import { FILTERS, GRADE, PRESENT } from './glsl/grade';
import { DEFAULT_LOOK, LK, LookState } from './look';
import { FS_VERT, fsMaterial, fsTri, GpuTimer, makeRT, Passes } from './pass';
import { ReflectionProbe } from './reflections';
import { SunShadows } from './shadows';
import { leanUniforms } from './uniforms';
import { createDetailTextures, type DetailTextures } from './textures';

installChunks();

interface Tier {
  scale: number; minScale: number; maxPixels: number; msaa: number; taa: boolean;
  ao: [slices: number, steps: number] | null; ssr: [steps: number, taps: number] | null; shafts: boolean;
  mb: number; bloomMips: number; probe: [size: number, samples: number, facesPerFrame: number]; lens: boolean; dofTaps: number;
}
const TIERS: Record<Quality, Tier> = {
  low: { scale: 0.75, minScale: 0.55, maxPixels: 1.3e6, msaa: 0, taa: true, ao: null, ssr: null, shafts: false, mb: 0, bloomMips: 5, probe: [128, 24, 0.5], lens: false, dofTaps: 24 },
  medium: { scale: 1, minScale: 0.6, maxPixels: 2.1e6, msaa: 0, taa: true, ao: [1, 3], ssr: [20, 5], shafts: true, mb: 5, bloomMips: 6, probe: [128, 32, 1], lens: true, dofTaps: 36 },
  high: { scale: 1, minScale: 0.66, maxPixels: 3.8e6, msaa: 4, taa: true, ao: [2, 3], ssr: [28, 7], shafts: true, mb: 7, bloomMips: 7, probe: [256, 40, 2], lens: true, dofTaps: 48 },
  ultra: { scale: 1, minScale: 0.75, maxPixels: 8.4e6, msaa: 4, taa: true, ao: [3, 4], ssr: [44, 9], shafts: true, mb: 9, bloomMips: 7, probe: [256, 64, 3], lens: true, dofTaps: 72 },
};

/** Rigid moving things (cars): used for motion vectors, contact shadows and reflections. */
export interface Mover { object: THREE.Object3D; half: THREE.Vector3; centerY: number; inv: THREE.Matrix4 }
export interface FxLight { pos: THREE.Vector3; color: THREE.Color; radius: number; intensity: number }

/** Everything the pipeline remembers about one camera between two frames. Split screen has two of these, all other modes one. */
class View {
  rect: ViewRect | null = null;
  readonly look = new LookState();
  /** False after a cut: temporal passes start over. */
  valid = false;
  frame = 0;
  readonly prevVP = new THREE.Matrix4(); readonly prevCam = new THREE.Vector3(1e9, 0, 0); readonly prevFwd = new THREE.Vector3();
  /** Where the movers were in this view's last frame, by slot. */
  readonly was = Array.from({ length: AG_CARS }, () => new THREE.Matrix4()); readonly wasOk = new Uint8Array(AG_CARS);
  hist: THREE.WebGLRenderTarget[] = []; ssr: THREE.WebGLRenderTarget[] = []; sun: THREE.WebGLRenderTarget[] = []; glow: THREE.WebGLRenderTarget[] = [];
  histI = 0; ssrI = 0; sunI = 0; glowI = 0;
  probe: ReflectionProbe | null = null; probeAcc = 0;
  cut() { this.valid = false; this.wasOk.fill(0); }
}

// three's own orders, but answering with whole numbers: a fractional result is boxed on every comparison (6 KB per frame).
interface Item { id: number; groupOrder: number; renderOrder: number; material: THREE.Material; materialVariant: number; z: number }
const sortOpaque = (a: Item, b: Item) => a.groupOrder !== b.groupOrder ? (a.groupOrder < b.groupOrder ? -1 : 1) : a.renderOrder !== b.renderOrder ? (a.renderOrder < b.renderOrder ? -1 : 1) : a.material.id !== b.material.id ? a.material.id - b.material.id
  : a.materialVariant !== b.materialVariant ? a.materialVariant - b.materialVariant : a.z !== b.z ? (a.z < b.z ? -1 : 1) : a.id - b.id;
const sortBlended = (a: Item, b: Item) => a.groupOrder !== b.groupOrder ? (a.groupOrder < b.groupOrder ? -1 : 1) : a.renderOrder !== b.renderOrder ? (a.renderOrder < b.renderOrder ? -1 : 1) : a.z !== b.z ? (a.z > b.z ? -1 : 1) : a.id - b.id;

const HALTON: [number, number][] = [];
for (let i = 1; i <= 8; i++) { const h = (b: number) => { let f = 1, r = 0, n = i; while (n > 0) { f /= b; r += f * (n % b); n = Math.floor(n / b); } return r; }; HALTON.push([h(2) - 0.5, h(3) - 0.5]); }

/** Bloom level that carries the glow from frame to frame. */
const KEEP = 3;

const hookMat = new THREE.ShaderMaterial({ name: 'agHook', vertexShader: 'void main() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }', fragmentShader: 'void main() { discard; }', depthTest: false, depthWrite: false, colorWrite: false });
const hookMatT = hookMat.clone(); hookMatT.transparent = true;

export class Engine implements RenderEngine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly shared: Record<string, THREE.IUniform> = {
    uTime: { value: 0 }, uDt: { value: 0 }, uResolution: { value: new THREE.Vector2(1, 1) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 1, 1) }, uSpeedFx: { value: 0 },
    agShadow0: { value: null }, agShadow1: { value: null }, agShadow2: { value: null },
    agEnv: { value: null }, agEnvLod: { value: 5 },
    /** Resolved opaque scene colour (before fog) and depth: refraction and soft particles in blended materials. */
    agSceneColor: { value: null }, agSceneDepth: { value: null }, agProjZ: { value: new THREE.Vector2() },
    /** Tiling detail maps: asphalt (rg slope, b tone, a height; 1.5 m), noise (r, g fbm, b streaks along v, a blotches), animated rain ripples (rg slope; 2.4 m). */
    agAsphalt: { value: null }, agNoiseTex: { value: null }, agRipple: { value: null },
  };
  quality: Quality = 'high';
  /** Objects hidden while the reflection cubemap renders (cars, effects). */
  readonly noReflect = new Set<THREE.Object3D>();
  /** Extra scene rendered into the screen distortion buffer (heat haze, shock waves). Materials output uv offsets in rg, additive. */
  readonly distort = new THREE.Scene();
  distortActive = false;
  readonly movers: Mover[] = [];
  readonly fxLights: FxLight[] = [];
  readonly block: FrameBlock;
  readonly timer: GpuTimer;
  readonly cameraPos = new THREE.Vector3();
  /** Called by warmup so pooled effects can draw one instance of everything. */
  readonly warmers: ((on: boolean) => void)[] = [];
  /** debug view: '', 'ao', 'ssr', 'vel', 'gloss', 'bloom' */
  debug = '';
  dynamicScale = true;
  /** Car light rig (agCarRig): light on a surface of albedo 1 as it reaches the screen, so the values do not depend on the exposure. */
  readonly rig = { night: 0.50, day: 1.1, rim: 0.9, box: 4.5, rival: 1.2, tint: 0.18 };
  /** Wetness of the current road surface (set by the road view), 0..1. */
  roadWet = 0;
  /** How far outside the edge of the road the inner face of the rail stands at bumper height (set by the road view). */
  railAt = 0.12;
  /** 0 daylight .. 1 night, from the key light of the current look. */
  get darkness() { const v = this.view.look.v, l = Math.max(v[LK.sun], v[LK.sun + 1], v[LK.sun + 2]) * Math.max(0, Math.min(1, v[1] * 4 + 0.6)); return Math.min(1, Math.max(0, (1.7 - l) / 1.2)); }
  readonly weather = { rain: 0, snow: 0, dust: 0, embers: 0 };
  /** Profiling switches: 'shadow','cube','ao','ssr','taa','dof','motion','bloom','streak','final'. */
  readonly skip = new Set<string>();
  /** Frame index override so tests can render reproducible frames. */
  frameIndex = 0;

  private gl: WebGL2RenderingContext;
  private reversed: boolean;
  private tier = TIERS.high;
  private passes: Passes;
  private shadows: SunShadows;
  private views = [new View()];
  /** The view that setLook, updateReflections, resetView and render act on. */
  private view = this.views[0];
  private hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private sky: THREE.Object3D | null = null;
  private empty = new THREE.Scene();
  private runner = new THREE.Scene();
  private runMesh: THREE.Mesh;
  private hookStart: THREE.Group; private hookMid: THREE.Group; private hookEnd: THREE.Group;
  private inFrame = false;
  private w = 1; private h = 1; private dpr = 1; private scale = 1; private rw = 0; private rh = 0;
  private rtMain!: THREE.WebGLRenderTarget; private rtHdr!: THREE.WebGLRenderTarget; private rtG!: THREE.WebGLRenderTarget;
  private rtAO: THREE.WebGLRenderTarget[] = []; private rtSSR: THREE.WebGLRenderTarget[] = [];
  private rtVel!: THREE.WebGLRenderTarget; private rtTile: THREE.WebGLRenderTarget[] = [];
  private rtMB: THREE.WebGLRenderTarget[] = []; private rtDown: THREE.WebGLRenderTarget[] = []; private rtUp: THREE.WebGLRenderTarget[] = [];
  private rtStreak: THREE.WebGLRenderTarget[] = []; private rtLens!: THREE.WebGLRenderTarget; private rtDistort!: THREE.WebGLRenderTarget;
  private rtDof: THREE.WebGLRenderTarget[] = []; private rtLdr!: THREE.WebGLRenderTarget;
  private m: Record<string, THREE.ShaderMaterial> = {};
  private depthU: Record<string, THREE.IUniform>;
  private camera!: THREE.PerspectiveCamera; private fx!: FrameFx; private dt = 1 / 60;
  private baseProj = new THREE.Matrix4(); private vp = new THREE.Matrix4();
  private jx = 0; private jy = 0;
  private gpuAvg = 0; private dtAvg = 16.6;
  private lastCalls = 0; private lastTris = 0;
  private skyRestore: (() => void)[] = [];
  private black: THREE.DataTexture;
  readonly detail: DetailTextures;

  constructor(readonly canvas: HTMLCanvasElement, quality: Quality) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', reversedDepthBuffer: true });
    r.debug.checkShaderErrors = !!(import.meta.env?.DEV);
    r.toneMapping = THREE.NoToneMapping;
    r.outputColorSpace = THREE.LinearSRGBColorSpace; // the grade pass encodes
    r.autoClear = false; r.info.autoReset = false; r.setClearColor(0x000000, 0);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.sortObjects = true; r.setOpaqueSort(sortOpaque as never); r.setTransparentSort(sortBlended as never);
    this.gl = r.getContext() as WebGL2RenderingContext;
    this.reversed = r.capabilities.reversedDepthBuffer;
    this.block = new FrameBlock(this.gl);
    this.timer = new GpuTimer(this.gl);
    this.passes = new Passes(r);
    this.shadows = new SunShadows(this.scene, this.shared, this.block, this.reversed);
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    canvas.addEventListener('webglcontextrestored', () => { this.block.create(); for (const v of this.views) { v.cut(); v.probe?.invalidate(); } });

    this.hemi.position.set(0, 1, 0);
    this.scene.add(this.hemi);
    this.distort.matrixWorldAutoUpdate = true;
    this.runMesh = this.hook(hookMat, () => {});
    this.runner.add(this.runMesh);
    this.block.upload();
    this.detail = createDetailTextures(this.passes, (fn) => this.run(fn), Math.min(16, r.capabilities.getMaxAnisotropy()));
    this.shared.agAsphalt.value = this.detail.asphalt; this.shared.agNoiseTex.value = this.detail.noise; this.shared.agRipple.value = this.detail.ripple.texture;
    const group = (order: number, mat: THREE.ShaderMaterial, fn: () => void) => { const g = new THREE.Group(); g.renderOrder = order; g.name = 'agHook'; const m = this.hook(mat, fn); m.renderOrder = order; g.add(m); this.scene.add(g); return g; };
    this.hookStart = group(-1e9, hookMat, () => this.onOpaqueStart());
    this.hookMid = group(-1e9, hookMatT, () => this.onOpaqueDone());
    this.hookEnd = group(1e9, hookMatT, () => this.onSceneDone());
    this.setHooks(false);

    for (let i = 0; i < AG_LIGHTS; i++) this.fxLights.push({ pos: new THREE.Vector3(), color: new THREE.Color(), radius: 1, intensity: 0 });
    this.depthU = { uP: { value: new THREE.Vector4() }, uPZ: this.shared.agProjZ, uCamW: { value: new THREE.Matrix4() } };
    this.view.look.set(DEFAULT_LOOK);
    this.setQuality(quality);
  }

  private hook(mat: THREE.ShaderMaterial, fn: () => void) {
    const m = new THREE.Mesh(fsTri, mat); m.frustumCulled = false; m.onBeforeRender = fn; return m;
  }
  private setHooks(on: boolean) { this.hookStart.visible = this.hookMid.visible = this.hookEnd.visible = on; }
  /** Execute fullscreen passes outside of the main frame. */
  run(fn: () => void) { this.runMesh.onBeforeRender = fn; this.renderer.setRenderTarget(null); this.renderer.render(this.runner, this.passes.cam); this.renderer.setRenderTarget(null); }

  setQuality(q: Quality) {
    this.quality = q; this.tier = TIERS[q];
    this.shadows.configure(q);
    this.makeProbes();
    this.buildMaterials();
    this.scale = this.tier.scale;
    this.allocate(true);
  }

  /** One reflection cube per view. Materials only ever know the first one; `bindProbe` puts the current view's image behind it. */
  private makeProbes() {
    const [size, samples] = this.tier.probe;
    for (const v of this.views) if (!v.probe || v.probe.size !== size) { v.probe?.dispose(); v.probe = new ReflectionProbe(this.renderer, size, samples, this.reversed); }
    const p = this.views[0].probe!; this.shared.agEnv.value = p.texture; this.shared.agEnvLod.value = p.maxLod; this.scene.environment = p.texture;
  }
  /** Exchanging the texture object itself would send every lit material through three's program lookup twice a frame. */
  private bindProbe(v: View) {
    if (this.views.length < 2) return; const P = this.renderer.properties, a = P.get(this.views[0].probe!.texture) as { __webglTexture?: WebGLTexture }, b = P.get(v.probe!.texture) as { __webglTexture?: WebGLTexture };
    this.probeTex ??= a.__webglTexture ?? null; if (v === this.views[0]) { if (this.probeTex) a.__webglTexture = this.probeTex; this.probeTex = null; } else if (b.__webglTexture) a.__webglTexture = b.__webglTexture; else this.probeTex = null;
  }
  private probeTex: WebGLTexture | null = null;

  /**
   * Split screen. One rectangle per camera in canvas pixels, origin at the bottom left, all of the same size; null = one view over
   * the whole canvas. Every view has its own temporal history, look, reflections and cut detection. Per frame and view:
   * `useView(i)`, `setLook`, `updateReflections`, `render`. View 0 comes first and is the current one again after the last.
   */
  setViews(rects: ViewRect[] | null) {
    const n = Math.max(1, rects?.length ?? 1), more = n !== this.views.length;
    this.useView(0); while (this.views.length > n) { const v = this.views.pop()!; this.killView(v); v.probe?.dispose(); }
    while (this.views.length < n) { const v = new View(); v.look.v.set(this.views[0].look.v); this.views.push(v); }
    this.views.forEach((v, i) => { v.rect = rects?.[i] ?? null; });
    if (more) { this.makeProbes(); this.shadows.invalidate(); } this.allocate(more);
  }
  useView(i: number) { this.view = this.views[Math.min(i, this.views.length - 1)]; }
  /** The current view starts over: after a cut or a teleport that the engine cannot see by itself (it notices jumps of more than 40 m). */
  resetView() { this.view.cut(); this.view.probe?.invalidate(); }

  resize(w: number, h: number, dpr: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h); this.dpr = dpr;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(Math.round(this.w * dpr), Math.round(this.h * dpr), false);
    this.allocate();
  }

  /** User render scale on top of the quality tier, 0.5..1.5. */
  renderScale = 1;

  private allocate(force = false) {
    const q = this.views[0].rect, cw = q?.w ?? Math.round(this.w * this.dpr), ch = q?.h ?? Math.round(this.h * this.dpr), t = this.tier;
    const n = this.views.length, cap = Math.min(1, Math.sqrt(t.maxPixels * (n > 1 && t.scale === 1 ? 1.5 : 1) / (cw * ch * n))); // split screen runs one tier down: above `low`, part of that goes back into sharpness
    const s = this.scale * cap * this.renderScale;
    const w = Math.max(16, Math.round(cw * s / 2) * 2), h = Math.max(16, Math.round(ch * s / 2) * 2);
    if (!force && w === this.rw && h === this.rh) return;
    this.rw = w; this.rh = h;
    this.disposeTargets();
    const hw = w / 2, hh = h / 2, N = THREE.NearestFilter;
    const small = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } as const;
    const depth = () => { const d = new THREE.DepthTexture(w, h, THREE.FloatType); d.minFilter = d.magFilter = N; return d; };
    this.rtMain = makeRT(w, h, { depthBuffer: true, samples: t.msaa }); this.rtMain.depthTexture = depth();
    this.rtHdr = makeRT(w, h, { depthBuffer: true }); this.rtHdr.depthTexture = depth();
    this.rtG = makeRT(hw, hh, { type: THREE.FloatType, minFilter: N, magFilter: N });
    if (t.ao || t.shafts) this.rtAO = [0, 1].map(() => makeRT(hw, hh, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat }));
    if (t.ssr) this.rtSSR = [0, 1, 2].map(() => makeRT(hw, hh)); // rays, blur, result
    this.rtVel = makeRT(w, h, { minFilter: N, magFilter: N });
    for (const v of this.views) {
      v.cut(); if (t.taa) v.hist = [0, 1].map(() => makeRT(w, h)); if (t.taa && t.ssr) v.ssr = [0, 1].map(() => makeRT(hw, hh));
      v.sun = [0, 1].map(() => makeRT(1, 1, { minFilter: N, magFilter: N })); v.glow = [0, 1].map(() => makeRT(hw >> KEEP, hh >> KEEP, small));
    }
    this.rtTile = [0, 1].map(() => makeRT(Math.ceil(w / 16), Math.ceil(h / 16)));
    this.rtMB = [0, 1].map(() => makeRT(w, h));
    this.rtDown = []; this.rtUp = [];
    for (let i = 0, x = hw, y = hh; i < t.bloomMips; i++, x = Math.max(1, x >> 1), y = Math.max(1, y >> 1)) { this.rtDown.push(makeRT(x, y, small)); this.rtUp.push(makeRT(x, y, small)); }
    this.rtStreak = [0, 1].map(() => makeRT(w / 8, h / 3, small));
    this.rtLens = makeRT(w / 4, h / 4); this.rtDistort = makeRT(w / 4, h / 4);
    this.rtDof = [makeRT(hw, hh), makeRT(w, h), makeRT(hw, hh, { minFilter: N, magFilter: N })];
    this.rtLdr = makeRT(w, h, { type: THREE.UnsignedByteType });
    this.shared.agSceneColor.value = this.rtMain.texture; this.shared.agSceneDepth.value = this.rtMain.depthTexture;
    this.shared.uResolution.value.set(w, h);
  }
  private killView(v: View) { for (const a of [v.hist, v.ssr, v.sun, v.glow]) { a.forEach(kill); a.length = 0; } }
  private disposeTargets() {
    [this.rtMain, this.rtHdr, this.rtG, this.rtVel, this.rtLens, this.rtDistort, this.rtLdr].forEach(kill);
    [this.rtAO, this.rtSSR, this.rtMB, this.rtTile, this.rtDown, this.rtUp, this.rtStreak, this.rtDof].forEach((a) => a.forEach(kill)); this.views.forEach((v) => this.killView(v));
    this.rtAO = []; this.rtSSR = [];
  }

  private buildMaterials() {
    for (const k in this.m) this.m[k].dispose();
    const t = this.tier, D = this.depthU, S = this.shared, tex = () => ({ value: null as THREE.Texture | null }), v4 = () => ({ value: new THREE.Vector4() });
    const mats4 = () => ({ value: Array.from({ length: 8 }, () => new THREE.Matrix4()) }), vecs4 = () => ({ value: Array.from({ length: 8 }, () => new THREE.Vector4()) });
    const f = (name: string, src: string, u: Record<string, THREE.IUniform>, defines: Record<string, string | number> = {}, extra = {}) => { this.m[name] = fsMaterial(`ag_${name}`, src, u, { defines, ...extra }); };
    f('gbuf', G.GBUF, { ...D, tDepth: tex(), tColor: tex() });
    f('ao', G.AO, { ...D, tG: tex(), uAO: { value: new THREE.Vector2() }, uShaft: { value: 0 }, agShadow1: S.agShadow1, agShadow2: S.agShadow2 }, { AO_ON: t.ao ? 1 : 0, AO_SLICES: t.ao?.[0] ?? 1, AO_STEPS: t.ao?.[1] ?? 1, SHAFTS_ON: t.shafts ? 1 : 0 });
    f('aoBlur', G.AO_BLUR, { ...D, tG: tex(), tAO: tex() });
    f('ssr', G.SSR, { ...D, tG: tex(), tColor: tex(), uClamp: { value: 10 }, agEnv: S.agEnv, agEnvLod: S.agEnvLod, tRipple: S.agRipple }, { SSR_STEPS: t.ssr?.[0] ?? 1 });
    f('ssrTemporal', G.SSR_TEMPORAL, { ...D, tG: tex(), tSSR: tex(), tHist: tex(), uPrevVP: { value: this.view.prevVP }, uJit: v4(), uReset: { value: 1 } });
    f('ssrBlur', G.SSR_BLUR, { ...D, tG: tex(), tSSR: tex(), uAxis: { value: 0 } }, { SSR_TAPS: t.ssr?.[1] ?? 1 });
    f('composite', G.COMPOSITE, { ...D, tColor: tex(), tDepth: tex(), tG: tex(), tAO: tex(), tSSR: tex(), uK: v4() }, { SSR_ON: t.ssr ? 1 : 0 }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
    f('velocity', G.VELOCITY, { ...D, tDepth: tex(), uPrevVP: { value: this.view.prevVP }, uJit: v4(), uMovN: { value: 0 }, uMovInv: mats4(), uMovPrev: mats4(), uMovExt: vecs4(), uMovC: vecs4() });
    f('taa', G.TAA, { tColor: tex(), tHist: tex(), tVel: tex(), uJit: v4(), uReset: { value: 1 } });
    f('tileMax', G.TILE_MAX, { tVel: tex(), uRad: { value: new THREE.Vector3() } });
    f('tileNb', G.TILE_NB, { tVel: tex() });
    f('motion', G.MOTION, { tColor: tex(), tVel: tex(), tTile: tex(), uRad: { value: new THREE.Vector3() }, uSpan: { value: 1 } }, { MB_TAPS: Math.max(1, t.mb) });
    f('bloomFirst', G.BLOOM_DOWN, { tSrc: tex(), uT: v4() }, { FIRST: 1 });
    f('bloomDown', G.BLOOM_DOWN, { tSrc: tex(), uT: v4() }, { FIRST: 0 });
    f('bloomKeep', G.BLOOM_KEEP, { ...D, tSrc: tex(), tPrev: tex(), uPrevVP: { value: this.view.prevVP }, uK: { value: 1 } });
    f('bloomUp', G.BLOOM_UP, { tSrc: tex(), tBase: tex(), uW: { value: 1 } });
    f('streak', G.STREAK, { tSrc: tex(), uS: { value: new THREE.Vector2() } });
    f('sunVis', G.SUN_VIS, { tDepth: tex(), tPrev: tex(), uSun: v4(), uK: { value: 1 } });
    f('lens', G.LENS, { uRain: { value: new THREE.Vector3() } });
    const uDof = v4(); f('dofPre', G.DOF_PRE, { tColor: tex(), tVel: tex(), uDof }); f('dof', G.DOF, { tPre: tex(), uDof }, { DOF_TAPS: t.dofTaps });
    f('dofMix', G.DOF_MIX, { tColor: tex(), tDof: tex(), uFill: { value: new THREE.Vector2() } });
    f('grade', GRADE, {
      tColor: tex(), tBloom: tex(), tStreak: tex(), tSunVis: tex(), tLens: tex(), tDistort: tex(), uBloom: v4(), uSun: v4(), uSunTint: { value: new THREE.Vector3() }, uOptics: v4(),
      uLift: { value: new THREE.Vector3() }, uGamma: { value: new THREE.Vector3(1, 1, 1) }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uShadowTint: { value: new THREE.Vector3() }, uHighTint: { value: new THREE.Vector3() }, uTone: v4(),
      uFlash: v4(), uFade: { value: 1 }, uFilter: { value: 0 },
    });
    f('present', PRESENT, { tSrc: tex(), uG: v4() }, { USE_FXAA: t.msaa ? 0 : 1 });
    f('blit', 'varying vec2 vUv; uniform sampler2D tSrc; uniform vec4 uK; void main() { gl_FragColor = vec4(abs(textureLod(tSrc, vUv, 0.0).rgb) * uK.rgb + (uK.a > 0.0 ? textureLod(tSrc, vUv, 0.0).aaa * uK.a : vec3(0.0)), 1.0); }', { tSrc: tex(), uK: { value: new THREE.Vector4(1, 1, 1, 0) } });
    void FS_VERT;
  }

  setLook(look: Look) { this.view.look.set(look); }
  /** Jump to the current look target instead of fading (loading, camera cuts). */
  snapLook() { this.view.look.snap(); this.shadows.invalidate(); this.view.cut(); }

  setSky(sky: THREE.Object3D | null) {
    this.skyRestore.forEach((f) => f()); this.skyRestore.length = 0;
    if (this.sky && this.sky.parent === this.scene) this.scene.remove(this.sky);
    this.sky = sky; for (const v of this.views) v.probe?.invalidate();
    if (!sky) return;
    if (!sky.parent) this.scene.add(sky);
    // Sky meshes draw last among the opaque objects, at the far plane, whatever their real size.
    const gl = this.gl, far = this.reversed ? 0 : 1; let order = 0;
    sky.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh && !(o as THREE.Points).isPoints) return;
      m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false;
      const base = 1e6 + m.renderOrder * 100 + order++; m.renderOrder = base;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        mat.depthWrite = false; mat.depthTest = true;
        if (mat.transparent) { // keep it in the opaque list so it is behind everything, but still blended
          if (mat.blending === THREE.NormalBlending) { mat.blending = THREE.CustomBlending; mat.blendSrc = mat.premultipliedAlpha ? THREE.OneFactor : THREE.SrcAlphaFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor; mat.blendSrcAlpha = THREE.ZeroFactor; mat.blendDstAlpha = THREE.ZeroFactor; }
          mat.transparent = false; mat.needsUpdate = true;
        }
      }
      const b = m.onBeforeRender, a = m.onAfterRender;
      m.onBeforeRender = function (...args) { b.apply(this, args); gl.depthRange(far, far); };
      m.onAfterRender = function (...args) { gl.depthRange(0, 1); a.apply(this, args); };
      this.skyRestore.push(() => { m.onBeforeRender = b; m.onAfterRender = a; });
    });
  }

  /**
   * three shares one depth material between all shadow casters. Its program depends on the kind of mesh, instance colours, sidedness and
   * colour map of whatever is drawn, so a mixed scene rebuilds the program key on every switch (~30 KB of garbage per frame) and links new
   * combinations mid-race. One material per combination makes the set of programs a property of the scene, which warmup can build.
   */
  private splitDepth(root: THREE.Object3D) {
    root.traverse((o) => {
      const m = o as THREE.Mesh & { isSkinnedMesh?: boolean; isInstancedMesh?: boolean; isBatchedMesh?: boolean; instanceColor?: unknown; _colorsTexture?: unknown }; if (!m.isMesh || !m.castShadow || m.customDepthMaterial || Array.isArray(m.material)) return;
      const x = m.material as THREE.MeshStandardMaterial; if (x.alphaTest > 0 || x.alphaToCoverage || x.displacementMap || x.clippingPlanes) return; // three clones a depth material for these
      const kind = m.isSkinnedMesh ? 'skinned' : m.isBatchedMesh ? 'batched' : m.isInstancedMesh ? 'instanced' : 'plain';
      const key = `${kind}|${x.shadowSide ?? x.side}|${m.instanceColor || m._colorsTexture ? 'c' : ''}|${x.map ? 'm' : ''}|${m.geometry.morphAttributes.position ? 'p' : ''}|${m.geometry.attributes.normal ? 'n' : ''}`;
      m.customDepthMaterial = this.depthMats[key] ??= new THREE.MeshDepthMaterial({ name: `depth ${key}` });
    });
  }
  private depthMats: Record<string, THREE.MeshDepthMaterial> = {};

  /** Cars and other rigid movers; index 0 = player (kept sharp, full light rig) unless a view names another one. Boxes are in the object's local space, wheels at y = 0. */
  setMovers(list: { object: THREE.Object3D; size: [number, number, number] }[]) {
    for (const m of this.movers) this.noReflect.delete(m.object);
    this.movers.length = 0; for (const v of this.views) v.wasOk.fill(0);
    for (const { object, size } of list.slice(0, AG_CARS)) {
      this.movers.push({ object, half: new THREE.Vector3(size[0] * 0.5 + 0.12, size[1] * 0.5 + 0.27, size[2] * 0.5 + 0.2), centerY: size[1] * 0.5 + 0.31, /* generous on top: roof gear and raised wings */ inv: new THREE.Matrix4() });
      this.noReflect.add(object); this.splitDepth(object);
    }
  }

  updateReflections(center: THREE.Vector3): THREE.Texture {
    const w = this.view, p = w.probe!; let n = this.tier.probe[2] / this.views.length;
    // the player's contact point is often passed in: lift the probe off the road
    const pl = this.hero(); if (pl && _v.setFromMatrixPosition(pl.object.matrixWorld).distanceToSquared(center) < 1) center = _pc.copy(center).addScaledVector(_v.set(0, 1, 0).transformDirection(pl.object.matrixWorld), 0.85);
    w.probeAcc += n; n = Math.floor(w.probeAcc); w.probeAcc -= n;
    if (n > 0 && !this.skip.has('cube')) this.renderProbe(p, center, n);
    return this.views[0].probe!.texture;
  }
  /** The car this view follows. */
  private hero(): Mover | undefined { const f = this.view.rect?.focus; if (f) for (const m of this.movers) if (m.object === f) return m; return this.movers[0]; }
  private renderProbe(p: ReflectionProbe, center: THREE.Vector3, n: number) {
    const hidden: THREE.Object3D[] = this._hidden; hidden.length = 0;
    for (const o of this.noReflect) if (o.visible) { o.visible = false; hidden.push(o); }
    this.setHooks(false);
    if (this.sky) { this.sky.position.copy(center); this.sky.updateMatrixWorld(true); }
    const d = this.block.data; d[F.cam + 3] = 1; this.block.upload();
    if (this.timer.profile) { this.timer.section('cube'); }
    p.update(this.scene, center, n, this.passes, (fn) => this.run(fn));
    d[F.cam + 3] = 0;
    for (const o of hidden) o.visible = true;
  }
  private _hidden: THREE.Object3D[] = [];

  /**
   * Links every program and draws everything once, hidden objects included. The app keeps running while the driver compiles and its
   * updates hide pooled effects again, so visibility is only forced inside the two synchronous parts, never across the `await`.
   */
  async warmup(camera: THREE.Camera): Promise<void> {
    const r = this.renderer, cam = camera as THREE.PerspectiveCamera, hidden: THREE.Object3D[] = [], culled: THREE.Object3D[] = [];
    const reveal = (on: boolean) => {
      if (on) {
        for (const root of [this.scene, this.distort]) root.traverse((o) => { if (!o.visible && !o.userData.agKeepHidden) { hidden.push(o); o.visible = true; } if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
      } else { for (const o of hidden) o.visible = false; for (const o of culled) o.frustumCulled = true; hidden.length = culled.length = 0; }
      this.warmers.forEach((f) => f(on)); this.setHooks(on);
    };
    this.splitDepth(this.scene); this.snapLook();
    reveal(true); r.setRenderTarget(this.rtMain);
    const jobs = [r.compileAsync(this.scene, cam)]; r.setRenderTarget(this.rtDistort); jobs.push(r.compileAsync(this.distort, cam));
    r.setRenderTarget(null); reveal(false);
    try { await Promise.all(jobs); } catch (e) { console.warn('render: warmup compile', e); }
    // draw everything once: uploads buffers and textures, and makes the driver build its pipelines
    const fx: FrameFx = { speedFx: 1, boost: 1, flash: 0, flashColor: '#ffffff', fade: 0, glitch: 0.5, focus: null, dof: { enabled: true, focusDistance: 8, aperture: 0.5 }, motionBlur: 1, exposureBias: 0, filter: null };
    const hist = this.dynamicScale; this.dynamicScale = false;
    this.splitDepth(this.scene); reveal(true); this.distortActive = true;
    for (let i = 0; i < 2; i++) { this.snapLook(); this.updateReflections(cam.position); this.render(cam, fx, 1 / 60, 0.1 * i); }
    // programs nothing drew in these two frames (fade variants, rare effects) are resolved here, or their first use blocks a frame mid-race
    leanUniforms(r);
    this.gl.finish();
    reveal(false); this.distortActive = false; this.dynamicScale = hist;
    this.gpuAvg = 0; for (const v of this.views) { v.cut(); v.probe?.invalidate(); }
  }

  // ───────────────────────── frame ─────────────────────────

  render(camera: THREE.PerspectiveCamera, fx: FrameFx, dt: number, time: number): void {
    const r = this.renderer, g = this.gl, w = this.view; if (g.isContextLost()) return;
    if (w === this.views[0]) { this.timer.frameStart(); this.adapt(); r.info.reset(); }
    this.camera = camera; this.fx = fx; this.dt = Math.max(dt, 1e-4); this.frameIndex++; w.frame++;
    w.look.update(dt); this.bindProbe(w);
    const wx = this.weather, lv = w.look.v; wx.rain = lv[LK.rain]; wx.snow = lv[LK.snow]; wx.dust = lv[LK.dust]; wx.embers = lv[LK.embers];

    // camera: reversed infinite-ish depth, jitter
    const cr = camera as unknown as { _reversedDepth: boolean };
    camera.layers.enable(1);
    if (camera.far < 40000) camera.far = 40000;
    cr._reversedDepth = this.reversed; camera.updateProjectionMatrix();
    if (!camera.parent) camera.updateMatrixWorld();
    this.baseProj.copy(camera.projectionMatrix);
    this.vp.multiplyMatrices(this.baseProj, camera.matrixWorldInverse);
    this.cameraPos.setFromMatrixPosition(camera.matrixWorld);
    const e = camera.projectionMatrix.elements;
    if (this.tier.taa) { const h = HALTON[w.frame & 7]; this.jx = h[0]; this.jy = h[1]; } else this.jx = this.jy = 0;
    e[8] -= (2 * this.jx) / this.rw; e[9] -= (2 * this.jy) / this.rh;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    this.depthU.uP.value.set(e[0], e[5], e[8], e[9]); (this.depthU.uPZ.value as THREE.Vector2).set(e[10], e[14]);
    (this.depthU.uCamW.value as THREE.Matrix4).copy(camera.matrixWorld);
    // camera cut → drop history
    _v.set(0, 0, -1).transformDirection(camera.matrixWorld);
    if (w.prevCam.distanceTo(this.cameraPos) > 40 || _v.dot(w.prevFwd) < 0.5) w.cut();
    if (!w.valid) w.prevVP.copy(this.vp);
    w.prevCam.copy(this.cameraPos); w.prevFwd.copy(_v);

    this.fillBlock(camera, fx, dt, time);
    this.updateMovers();
    if (this.sky) { this.sky.position.copy(this.cameraPos); this.sky.updateMatrixWorld(true); }

    this.passes.cam.matrixWorld.copy(camera.matrixWorld); this.passes.cam.matrixWorldInverse.copy(camera.matrixWorldInverse);
    if (lv[LK.rain] > 0.01 && w === this.views[0] || this.frameIndex < 3) this.run(() => this.passes.draw(this.detail.rippleMat, this.detail.ripple));
    const q = w.rect; if (q) r.setViewport(q.x, q.y, q.w, q.h);
    this.setHooks(true); this.inFrame = true;
    this.timer.section('shadow');
    r.setRenderTarget(this.rtMain);
    r.render(this.scene, camera);
    r.setRenderTarget(null);
    this.setHooks(false); this.inFrame = false;
    if (q) r.setViewport(0, 0, this.canvas.width, this.canvas.height);
    if (w === this.views[this.views.length - 1]) { this.timer.frameEnd(); this.bindProbe(this.views[0]); }

    camera.projectionMatrix.copy(this.baseProj); camera.projectionMatrixInverse.copy(this.baseProj).invert();
    w.prevVP.copy(this.vp); w.valid = true;
    this.lastCalls = r.info.render.calls; this.lastTris = r.info.render.triangles;
  }

  private fillBlock(camera: THREE.PerspectiveCamera, fx: FrameFx, dt: number, time: number) {
    const b = this.block, v = this.view.look.v, S = this.shared;
    const exposure = v[LK.exposure] * Math.pow(2, fx.exposureBias);
    b.set(F.time, time, dt, this.view.frame & 1023, fx.speedFx);
    b.set(F.res, this.rw, this.rh, 1 / this.rw, 1 / this.rh);
    b.set(F.cam, this.cameraPos.x, this.cameraPos.y, this.cameraPos.z, 0);
    b.set(F.sunDir, v[0], v[1], v[2], this.tier.taa ? this.view.frame & 7 : 0);
    b.set(F.sunColor, v[LK.sun], v[LK.sun + 1], v[LK.sun + 2], 0);
    b.set(F.sky, v[LK.hemiS], v[LK.hemiS + 1], v[LK.hemiS + 2], 0);
    b.set(F.ground, v[LK.hemiG], v[LK.hemiG + 1], v[LK.hemiG + 2], 0);
    b.set(F.fogA, v[LK.fogC], v[LK.fogC + 1], v[LK.fogC + 2], v[LK.fogD]);
    b.set(F.fogB, v[LK.fogF], v[LK.fogB], v[LK.fogM], v[LK.scatP]);
    b.set(F.fogC, v[LK.scatC], v[LK.scatC + 1], v[LK.scatC + 2], v[LK.env]);
    b.set(F.weather, v[LK.rain], v[LK.snow], v[LK.dust], v[LK.embers]);
    this.fillRig(exposure);
    let n = 0;
    for (const l of this.fxLights) if (l.intensity > 0.001 && n < AG_LIGHTS) {
      b.set(F.lightPos + n * 4, l.pos.x, l.pos.y, l.pos.z, l.radius);
      b.set(F.lightCol + n * 4, l.color.r * l.intensity, l.color.g * l.intensity, l.color.b * l.intensity, 0); n++;
    }
    b.set(F.misc, n, v[LK.ssrR], this.shadows.count, exposure);
    _sun.set(v[0], v[1], v[2]);
    const si = Math.max(v[LK.sun], v[LK.sun + 1], v[LK.sun + 2]);
    _c.setRGB(v[LK.sun], v[LK.sun + 1], v[LK.sun + 2]); if (si > 0) _c.multiplyScalar(1 / si);
    if (!this.skip.has('shadow')) this.shadows.update(camera, _sun, _c, si); else this.shadows.idle();
    this.hemi.color.setRGB(v[LK.hemiS], v[LK.hemiS + 1], v[LK.hemiS + 2]); this.hemi.groundColor.setRGB(v[LK.hemiG], v[LK.hemiG + 1], v[LK.hemiG + 2]);
    this.scene.environmentIntensity = v[LK.env];
    S.uTime.value = time; S.uDt.value = dt; S.uSpeedFx.value = fx.speedFx; S.uSunDir.value.copy(_sun); S.uSunColor.value.setRGB(v[LK.sun], v[LK.sun + 1], v[LK.sun + 2]);
    b.upload();
  }

  /** Colours of the car rig: near white, leaning towards the light of the place; the rim takes the sky, or the sun when it stands behind the car. */
  private fillRig(exposure: number) {
    const b = this.block, v = this.view.look.v, R = this.rig, k = v[LK.rig], e = exposure > 0 && k > 0.001 ? 1 / exposure : 0, p = this.hero();
    if (p) _v.setFromMatrixPosition(p.object.matrixWorld).addScaledVector(_pc.set(0, 1, 0).transformDirection(p.object.matrixWorld), 0.5); else _v.set(0, -1e5, 0);
    b.set(F.rigHero, _v.x, _v.y, _v.z, e);
    const back = Math.max(0, _v.set(0, 0, -1).applyQuaternion(this.camera.quaternion).dot(_sun.set(v[0], v[1], v[2]))) * (1 - this.darkness);
    // the darker the place, the less light it takes to stand out: fog and sky colour as they reach the screen
    const l = Math.max(1e-4, lum(v, LK.hemiS)), s = Math.max(1e-4, lum(v, LK.sunTint)), place = (0.6 * lum(v, LK.fogC) + 0.4 * l) * exposure;
    const q = Math.min(1, Math.max(0, (Math.log2(place + 1e-5) + 6) / 5)), key = (R.night + (R.day - R.night) * q) * k * e, rim = R.rim * key;
    const b0 = (1 - back) / l, b1 = back / s, t0 = R.tint, t1 = 0.8;
    const cr = Math.min(2.5, v[LK.hemiS] * b0 + v[LK.sunTint] * b1), cg = Math.min(2.5, v[LK.hemiS + 1] * b0 + v[LK.sunTint + 1] * b1), cb = Math.min(2.5, v[LK.hemiS + 2] * b0 + v[LK.sunTint + 2] * b1);
    b.set(F.rigKey, key * (1 - t0 + t0 * cr), key * (1 - t0 + t0 * cg), key * (1 - t0 + t0 * cb), R.rival);
    b.set(F.rigRim, rim * (1 - t1 + t1 * cr), rim * (1 - t1 + t1 * cg), rim * (1 - t1 + t1 * cb), R.box);
  }

  private updateMovers() {
    const u = this.m.velocity.uniforms, w = this.view, hero = this.hero(), at = hero ? this.movers.indexOf(hero) : 0; let n = 0;
    for (let k = 0; k < this.movers.length; k++) {
      const i = k === 0 ? at : k <= at ? k - 1 : k, m = this.movers[i], was = w.was[i]; m.object.updateWorldMatrix(true, false); // the hero goes into slot 0 of the shader
      const cur = m.object.matrixWorld, moved = w.wasOk[i] && w.valid; _v.setFromMatrixPosition(cur);
      if (k === 0 || m.object.visible && _v.distanceToSquared(this.cameraPos) < 220 * 220) {
        u.uMovInv.value[n].copy(m.inv.copy(cur).invert()); u.uMovPrev.value[n].copy(moved ? was : cur);
        u.uMovExt.value[n].set(m.half.x, m.half.y, m.half.z, m.centerY); u.uMovC.value[n].set(_v.x, _v.y, _v.z, m.half.lengthSq() * 1.7); n++;
      }
      was.copy(cur); w.wasOk[i] = 1;
    }
    u.uMovN.value = n;
  }

  /** Depth copy, reflection sampler etc. have to be valid before the first opaque draw. */
  private onOpaqueStart() {
    if (!this.inFrame) return;
    this.shadows.bindSamplers();
    this.renderer.clear(true, true, false);
    this.timer.section('opaque');
  }

  private onOpaqueDone() {
    if (!this.inFrame) return;
    const r = this.renderer, P = this.passes, m = this.m, t = this.tier, v = this.view.look.v;
    if (t.msaa) r.render(this.empty, P.cam); // resolves the multisampled target
    const col = this.rtMain.texture, dep = this.rtMain.depthTexture;
    const need = !!(t.ao || t.ssr || t.shafts) && !this.skip.has('ao');
    if (need) {
      this.timer.section('ao');
      m.gbuf.uniforms.tDepth.value = dep; m.gbuf.uniforms.tColor.value = col; P.draw(m.gbuf, this.rtG);
      m.ao.uniforms.tG.value = this.rtG.texture; (m.ao.uniforms.uAO.value as THREE.Vector2).set(v[LK.aoS], v[LK.aoR]); m.ao.uniforms.uShaft.value = v[LK.god];
      P.draw(m.ao, this.rtAO[0]);
      m.aoBlur.uniforms.tG.value = this.rtG.texture; m.aoBlur.uniforms.tAO.value = this.rtAO[0].texture; P.draw(m.aoBlur, this.rtAO[1]);
    }
    if (t.ssr && v[LK.ssrS] > 0.001 && !this.skip.has('ssr')) {
      this.timer.section('ssr');
      const u = m.ssr.uniforms; u.tG.value = this.rtG.texture; u.tColor.value = col; u.uClamp.value = 14 / Math.max(0.05, v[LK.exposure]);
      P.draw(m.ssr, this.rtSSR[0]);
      const b = m.ssrBlur.uniforms; b.tG.value = this.rtG.texture;
      let rays = this.rtSSR[0];
      if (t.taa && !this.skip.has('ssrT')) {
        const h = m.ssrTemporal.uniforms, w = this.view, dst = w.ssr[w.ssrI]; w.ssrI ^= 1;
        h.tG.value = this.rtG.texture; h.tSSR.value = rays.texture; h.tHist.value = w.ssr[w.ssrI].texture; h.uPrevVP.value = w.prevVP; (h.uJit.value as THREE.Vector4).set(this.jx / this.rw, this.jy / this.rh, 0, 0); h.uReset.value = w.valid ? 0 : 1;
        P.draw(m.ssrTemporal, dst); rays = dst;
      }
      b.tSSR.value = rays.texture; b.uAxis.value = 1; P.draw(m.ssrBlur, this.rtSSR[1]);
      b.tSSR.value = this.rtSSR[1].texture; b.uAxis.value = 0; P.draw(m.ssrBlur, this.rtSSR[2]);
    }
    this.timer.section('composite');
    const u = m.composite.uniforms; u.tColor.value = col; u.tDepth.value = dep; u.tG.value = need ? this.rtG.texture : this.black; u.tAO.value = need ? this.rtAO[1].texture : this.black; u.tSSR.value = t.ssr ? this.rtSSR[2].texture : this.black;
    (u.uK.value as THREE.Vector4).set(t.ao ? v[LK.aoS] : 0, v[LK.ssrS], t.shafts ? v[LK.god] * 0.35 : 0, 1);
    P.draw(m.composite, this.rtHdr);
    this.timer.section('blended');
  }

  private onSceneDone() {
    if (!this.inFrame) return;
    const P = this.passes, m = this.m, t = this.tier, v = this.view.look.v, fx = this.fx, r = this.renderer, w = this.view;
    // velocity
    this.timer.section('taa');
    const vu = m.velocity.uniforms; vu.tDepth.value = this.rtHdr.depthTexture; (vu.uJit.value as THREE.Vector4).set(this.jx / this.rw, this.jy / this.rh, this.jx, this.jy); vu.uPrevVP.value = w.prevVP;
    P.draw(m.velocity, this.rtVel);
    let color = this.rtHdr.texture;
    if (t.taa && !this.skip.has('taa')) {
      const u = m.taa.uniforms, dst = w.hist[w.histI], src = w.hist[w.histI ^ 1]; w.histI ^= 1;
      u.tColor.value = color; u.tHist.value = src.texture; u.tVel.value = this.rtVel.texture; (u.uJit.value as THREE.Vector4).copy(vu.uJit.value as THREE.Vector4); u.uReset.value = w.valid ? 0 : 1;
      P.draw(m.taa, dst); color = dst.texture;
    }
    // depth of field
    if (fx.dof.enabled && !this.skip.has('dof')) {
      this.timer.section('dof');
      const u = m.dofPre.uniforms; u.tColor.value = color; u.tVel.value = this.rtVel.texture; m.dof.uniforms.tPre.value = this.rtDof[2].texture;
      const focus = fx.focus && fx.dof.focusDistance <= 0 ? fx.focus.distanceTo(this.cameraPos) : Math.max(0.2, fx.dof.focusDistance);
      (u.uDof.value as THREE.Vector4).set(focus, 0.5 + fx.dof.aperture * 2.4, 0.004 + 0.034 * Math.min(1, fx.dof.aperture), this.rw / this.rh);
      P.draw(m.dofPre, this.rtDof[2]); P.draw(m.dof, this.rtDof[0]);
      m.dofMix.uniforms.tColor.value = color; m.dofMix.uniforms.tDof.value = this.rtDof[0].texture; const gap = (u.uDof.value as THREE.Vector4).z * 0.95 * Math.sqrt(Math.PI / t.dofTaps) * 0.68; (m.dofMix.uniforms.uFill.value as THREE.Vector2).set(gap * this.rh / this.rw, gap); P.draw(m.dofMix, this.rtDof[1]); color = this.rtDof[1].texture;
    }
    // motion blur, normalised to a 60 Hz shutter so it looks the same at any frame rate
    if (t.mb > 0 && fx.motionBlur > 0.01 && !this.skip.has('motion')) {
      this.timer.section('motion');
      const shutter = 0.55 * fx.motionBlur * Math.min(1.5, (1 / 60) / this.dt), rad = 0.05 * fx.speedFx * fx.motionBlur * (1 + 0.6 * fx.boost);
      (m.tileMax.uniforms.uRad.value as THREE.Vector3).set(rad, shutter, 0.045); (m.motion.uniforms.uRad.value as THREE.Vector3).set(rad, shutter, 0.045);
      m.tileMax.uniforms.tVel.value = this.rtVel.texture; P.draw(m.tileMax, this.rtTile[0]);
      m.tileNb.uniforms.tVel.value = this.rtTile[0].texture; P.draw(m.tileNb, this.rtTile[1]);
      const u = m.motion.uniforms; u.tVel.value = this.rtVel.texture; u.tTile.value = this.rtTile[1].texture;
      u.tColor.value = color; u.uSpan.value = 1; P.draw(m.motion, this.rtMB[0]);
      u.tColor.value = this.rtMB[0].texture; u.uSpan.value = 1 / t.mb; P.draw(m.motion, this.rtMB[1]); color = this.rtMB[1].texture;
    }
    // bloom
    this.timer.section('bloom');
    const n = this.rtDown.length;
    m.bloomFirst.uniforms.tSrc.value = color; (m.bloomFirst.uniforms.uT.value as THREE.Vector4).set(v[LK.blT], Math.max(1e-3, v[LK.blK]), 90, 0); P.draw(m.bloomFirst, this.rtDown[0]);
    const keep = w.glow[w.glowI ^= 1], ku = m.bloomKeep.uniforms; // from level KEEP on (1/16 of the picture) the glow has a memory
    for (let i = 1; i < n; i++) {
      m.bloomDown.uniforms.tSrc.value = i === KEEP + 1 ? keep.texture : this.rtDown[i - 1].texture; P.draw(m.bloomDown, this.rtDown[i]);
      if (i === KEEP) { ku.tSrc.value = this.rtDown[i].texture; ku.tPrev.value = w.glow[w.glowI ^ 1].texture; ku.uPrevVP.value = w.prevVP; ku.uK.value = w.valid ? 1 - Math.exp(-this.dt / 0.09) : 1; P.draw(m.bloomKeep, keep); }
    }
    const spread = 0.55 + 0.6 * v[LK.blR]; let up = this.rtDown[n - 1].texture, norm = 1;
    for (let i = n - 2; i >= 0; i--) { const u = m.bloomUp.uniforms; u.tSrc.value = up; u.tBase.value = i === KEEP ? keep.texture : this.rtDown[i].texture; u.uW.value = spread; P.draw(m.bloomUp, this.rtUp[i]); up = this.rtUp[i].texture; norm = norm * spread + 1; }
    const flareAmt = v[LK.flare];
    const streakOn = (flareAmt > 0.01 || fx.boost > 0.01) && !this.skip.has('streak');
    if (streakOn) {
      let s = this.rtDown[0].texture;
      for (let i = 0; i < 3; i++) { m.streak.uniforms.tSrc.value = s; (m.streak.uniforms.uS.value as THREE.Vector2).set(i === 0 ? 1.6 : i === 1 ? 3 : 10, i === 0 ? 1 : 0); P.draw(m.streak, this.rtStreak[i & 1]); s = this.rtStreak[i & 1].texture; }
    }
    // sun
    this.timer.section('final');
    _v4.set(this.cameraPos.x + v[0] * 1e4, this.cameraPos.y + v[1] * 1e4, this.cameraPos.z + v[2] * 1e4, 1).applyMatrix4(this.vp);
    const su = _v4.x / _v4.w * 0.5 + 0.5, sv = _v4.y / _v4.w * 0.5 + 0.5, front = _v4.w > 0 && Math.abs(su - 0.5) < 0.62 && Math.abs(sv - 0.5) < 0.62 && v[LK.sun] > 0.01 ? 1 : 0;
    const sd = w.sun[w.sunI], sp = w.sun[w.sunI ^ 1]; w.sunI ^= 1;
    m.sunVis.uniforms.tDepth.value = this.rtHdr.depthTexture; m.sunVis.uniforms.tPrev.value = sp.texture; m.sunVis.uniforms.uK.value = w.valid ? 1 - Math.exp(-this.dt / 0.09) : 1;
    (m.sunVis.uniforms.uSun.value as THREE.Vector4).set(su, sv, front, this.rh / this.rw); P.draw(m.sunVis, sd);
    const rain = t.lens ? v[LK.rain] : 0;
    const lensOn = t.lens && (rain > 0.01 || flareAmt > 0.01);
    if (lensOn) { (m.lens.uniforms.uRain.value as THREE.Vector3).set(rain, this.rw / this.rh, 1 + 2.5 * fx.speedFx); P.draw(m.lens, this.rtLens); }
    if (this.distortActive) { r.setRenderTarget(this.rtDistort); r.clear(true, false, false); r.render(this.distort, this.camera); }
    // grade
    const u = m.grade.uniforms;
    u.tColor.value = color; u.tBloom.value = up; u.tStreak.value = streakOn ? this.rtStreak[0].texture : this.black; u.tSunVis.value = sd.texture; u.tLens.value = this.rtLens.texture; u.tDistort.value = this.rtDistort.texture;
    (u.uBloom.value as THREE.Vector4).set(v[LK.blS] * 2.2 / norm * 2.0, (flareAmt * 0.22 + fx.boost * 0.03), lensOn ? Math.min(1, 0.35 + rain) : 0, this.distortActive ? 1 : 0);
    (u.uSun.value as THREE.Vector4).set(su, sv, front, flareAmt);
    (u.uSunTint.value as THREE.Vector3).set(v[LK.sunTint], v[LK.sunTint + 1], v[LK.sunTint + 2]);
    (u.uOptics.value as THREE.Vector4).set(0.002 + 0.0035 * fx.speedFx + 0.0045 * fx.boost, v[LK.vig], this.rw / this.rh, fx.glitch);
    (u.uLift.value as THREE.Vector3).fromArray(v as unknown as number[], LK.lift); (u.uGamma.value as THREE.Vector3).fromArray(v as unknown as number[], LK.gamma); (u.uGain.value as THREE.Vector3).fromArray(v as unknown as number[], LK.gain);
    (u.uShadowTint.value as THREE.Vector3).fromArray(v as unknown as number[], LK.shT); (u.uHighTint.value as THREE.Vector3).fromArray(v as unknown as number[], LK.hiT);
    (u.uTone.value as THREE.Vector4).set(v[LK.sat], v[LK.con], v[LK.tS], 0);
    if (fx.flash > 0) { _c.set(fx.flashColor); (u.uFlash.value as THREE.Vector4).set(_c.r, _c.g, _c.b, Math.min(1, fx.flash)); } else (u.uFlash.value as THREE.Vector4).set(0, 0, 0, 0);
    u.uFade.value = 1 - Math.min(1, Math.max(0, fx.fade));
    u.uFilter.value = fx.filter ? FILTERS.indexOf(fx.filter as never) + 1 : 0;
    P.draw(m.grade, this.rtLdr);
    if (this.debug) return this.drawDebug();
    m.present.uniforms.tSrc.value = this.rtLdr.texture; (m.present.uniforms.uG.value as THREE.Vector4).set(v[LK.grain], !t.taa ? 0.05 : this.rw < this.canvas.width * 0.9 ? 0.16 : 0.115, 0, 0);
    P.draw(m.present, null);
  }

  private drawDebug() {
    const u = this.m.blit.uniforms, k = u.uK.value as THREE.Vector4;
    const pick: Record<string, [THREE.Texture | undefined, number, number, number, number]> = {
      ao: [this.rtAO[1]?.texture, 1, 0, 0, 0], shaft: [this.rtAO[1]?.texture, 0, 1, 0, 0], ssr: [this.rtSSR[2]?.texture, 1, 1, 1, 0], ssr0: [this.rtSSR[0]?.texture, 1, 1, 1, 0], vel: [this.rtVel.texture, 20, 20, 0, 0.5], gloss: [this.rtMain.texture, 0, 0, 0, 1],
      normal: [this.rtG.texture, 0, 1, 1, 0], bloom: [this.rtUp[0].texture, 0.2, 0.2, 0.2, 0], hdr: [this.rtHdr.texture, 0.5, 0.5, 0.5, 0], reactive: [this.rtHdr.texture, 0, 0, 0, 1], lens: [this.rtLens.texture, 20, 20, 1, 0], opaque: [this.rtMain.texture, 0.5, 0.5, 0.5, 0], distort: [this.rtDistort.texture, 20, 20, 0, 0],
    };
    const p = pick[this.debug]; if (!p?.[0]) return;
    u.tSrc.value = p[0]; k.set(p[1], p[2], p[3], p[4]); this.passes.draw(this.m.blit, null);
  }

  /**
   * Dynamic resolution, driven by the time between frames only. GPU timers cannot be trusted for this: an idle GPU clocks down and a
   * shared one is interrupted, and both report long frames that are not our doing. So: drop a step when frames are late, take it back
   * and wait when that did not help (the processor or another program is the cause), try the better step again after a calm while.
   */
  private adapt() {
    const now = performance.now(), ms = now - this.last; this.last = now; this.gpuAvg = this.timer.ms.frame;
    if (!this.dynamicScale || this.timer.profile || ms > 100) { this.calm = this.late = 0; return; }
    this.dtAvg += (ms - this.dtAvg) * 0.05; this.since++; if (this.since < 45) return;
    const t = this.tier, slow = this.dtAvg > 18.4;
    if (this.before && this.since > 120) { // was the last step down worth it?
      if (this.dtAvg > this.before * 0.95) { this.hold = 3600; this.before = 0; this.step(this.scale / 0.86); return; } this.before = 0;
    }
    if (this.hold > 0) { this.hold--; return; }
    if (slow) { this.late++; this.calm = 0; } else { this.calm++; this.late = Math.max(0, this.late - 1); }
    if (this.late > 60 && this.scale > t.minScale) { if (this.since < 400 && this.tried) this.patience = Math.min(36000, this.patience * 2); this.tried = false; this.before = this.dtAvg; this.step(this.scale * 0.86); }
    else if (this.calm > this.patience && this.scale < t.scale) { this.tried = true; this.step(this.scale / 0.86); }
  }
  private step(k: number) { this.scale = Math.min(this.tier.scale, Math.max(this.tier.minScale, k)); this.since = this.late = this.calm = 0; this.allocate(); }
  private last = 0; private late = 0; private calm = 0; private since = 0; private before = 0; private hold = 0; private tried = false; private patience = 900;

  async capture(): Promise<Blob> {
    // draw the last frame again so the drawing buffer is valid without preserveDrawingBuffer
    this.run(() => { if (this.debug) return this.drawDebug(); this.m.present.uniforms.tSrc.value = this.rtLdr.texture; this.passes.draw(this.m.present, null); });
    return new Promise((res, rej) => this.canvas.toBlob((b) => (b ? res(b) : rej(new Error('capture failed'))), 'image/png'));
  }

  /** `gpuMs` is the wall time between the first and the last GPU command of a frame, see GpuTimer: right on a busy GPU, too high on an idle or shared one. */
  stats() { return { gpuMs: this.gpuAvg, calls: this.lastCalls, tris: this.lastTris, scale: this.rw / Math.max(1, this.views[0].rect?.w ?? Math.round(this.w * this.dpr)) }; }

  dispose() { this.disposeTargets(); for (const v of this.views) v.probe?.dispose(); for (const k in this.m) this.m[k].dispose(); for (const k in this.depthMats) this.depthMats[k].dispose(); this.block.dispose(); this.renderer.dispose(); }
}
const lum = (v: Float64Array, o: number) => 0.25 * v[o] + 0.6 * v[o + 1] + 0.15 * v[o + 2];
const kill = (r?: THREE.WebGLRenderTarget) => { if (r) { r.depthTexture?.dispose(); r.dispose(); } };
const _v = new THREE.Vector3(), _pc = new THREE.Vector3(), _sun = new THREE.Vector3(), _c = new THREE.Color(), _v4 = new THREE.Vector4();
