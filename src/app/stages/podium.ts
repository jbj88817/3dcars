/**
 * The podium: a sky deck above the clouds. Three cars on drums of light, the ring behind the winner, two banks of people.
 * Three drivers stand by their cars; the champion lifts the cup. Three shots: over the crowd, a low push on the champion, and a wide view that
 * keeps the lower third and the right free for the interface.
 */
import * as THREE from 'three';
import type { CarLibrary, FrameFx, Look, Quality, RenderEngine } from '../../core/types';
import { clamp01, createRng, lerp, smoothstep } from '../../core/math';
import { loadDecalFonts } from '../../cars/decals';
import { loadModel } from '../loader';
import { cityMesh, cloudSea, nightSky, traffic } from './city';
import { col, ease, fxLights, isRealEngine, setLens, spawnCar, trackMovers, type ShowCar, type StageSet } from './common';
import { confetti, crowd, searchlights, type Place } from './crowd';
import { aloft, clap, cupMesh, Driver, fists, hoist, idle, loadDrivers, mixPose, wave, type Pose } from './driver';
import { ATELIER } from './garage';
import { floorMaterial, lightCard, setMaterial, setUniforms, SUN_ON, sunUniforms, type SetUniforms } from './material';
import { FloorMirror } from './mirror';
import { Fireworks, floods, ribbons, SCREEN_FRAG, sparks } from './show';
import type { PodiumEntry } from './stage';

const NIGHT: Look = {
  ...structuredClone(ATELIER), sunDir: [-0.48, 0.62, 0.62], sunColor: '#ffe9d2', sunIntensity: 1.9, hemiSky: '#8fb0dc', hemiGround: '#3a2a22', hemiIntensity: 0.10, exposure: 1,
  fog: { color: '#122236', density: 0.0016, heightFalloff: 0.03, baseY: 0, sunScatter: '#000000', sunScatterPower: 8, sunScatterStrength: 0, maxOpacity: 0.3 },
  bloom: { threshold: 1.0, knee: 0.6, strength: 0.30, radius: 0.76 }, vignette: 0.30, grain: 0.02,
  grade: { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1.06, contrast: 1.06, shadowTint: '#5f7fa6', highlightTint: '#94806a', tintStrength: 0.14 },
};
/** x, z, radius, height of the drums; heading of the cars. Same numbers as DRUMS in podium.py. */
const DRUMS = [[0, 0, 2.75, 0.92, 2.58], [-5.36, -3.14, 2.62, 0.62, 2.73], [5.36, -3.14, 2.62, 0.48, -2.73]] as const;
const STAND = { r: 12.6, rows: 7, dr: 0.92, dy: 0.46 };
const SCREEN = [8.35, 4.95, -9.5, 6.6, 3.3, 24] as const; // SCREEN as in podium.py
/** The running order in seconds: the car lands, cut to the champion, the cup goes up, the camera pulls back, everything stands. */
const LAND = 2.5, CUT = 3.3, LIFT = 5.0, PULL = 7.6, END = 11.4;
/** Where the drivers stand (on their drums) and where they look: x, z, heading. */
const MARKS = [[1.42, 1.02, 0.10], [-3.56, -1.74, 0.16], [3.56, -1.74, -0.16]] as const;
/** Lamp heads at the tips of the six blades. */
const HEADS = [31, 61, 91].flatMap((a) => [-1, 1].map((k): [number, number, number] => { const r = 14.2, w = (a * Math.PI) / 180; return [Math.sin(w) * r * k, 13.4, -Math.cos(w) * r]; }));

const FLOOR = /* glsl */`
float farFade(vec3 p, float d) { return 1.0; }
uniform vec3 uRing; uniform vec3 uTeam[3]; uniform float uPulse;
void floorDetail(vec3 p, inout vec3 alb, inout vec3 emi, inout float spread, inout float shine, inout vec2 bend) {
  float r = length(p.xz), fr = fwidth(r), a = atan(p.x, p.z), w = (fwidth(p.x) + fwidth(p.z)) / max(r, 0.5) / 6.2831853; float n = agFbm(p.xz * 0.8);
  alb *= 0.75 + 0.5 * n; spread = mix(0.04, 0.10, smoothstep(0.35, 0.75, n)) + 0.012 * agNoise(p.xz * 6.0); bend = (vec2(agNoise(p.xz * 1.3 + 7.0), agNoise(p.xz * 1.3 + 31.0)) - 0.5) * 0.0006;
  // plates: rings and spokes
  float q = r / 2.4, sp = floor(q) < 2.0 ? 12.0 : 24.0, k = a / 6.2831853 * sp; float seam = max(agLine(abs(fract(q) - 0.5) - 0.5, 0.0022, fr / 2.4), agLine(abs(fract(k) - 0.5) - 0.5, 0.0018 * 6.0 / max(r, 1.0) * sp / 24.0, w * sp)); shine *= 1.0 - 0.7 * seam; alb *= 1.0 - 0.6 * seam;
  // hairlines of light set into the deck, a pulse runs out from the winner when the car lands
  float ln = agLine(r - 5.62, 0.010, fr) * step(-0.2, p.z) + agLine(r - 9.9, 0.008, fr) * 0.6; emi += uRing * ln * 0.55; emi += uTeam[0] * exp(-agSq((r - 2.6 - uPulse * 7.0) * 1.7)) * exp(-uPulse * 1.9) * 0.9;
  // paper on the floor
  vec2 g = p.xz * 7.0, id = floor(g), f = fract(g) - 0.5; float h = agHash21(id); if (h > 0.952 && r < 11.0) { float b = agHash21(id + 5.0) * 6.28, c = cos(b), s = sin(b); vec2 z = f - (vec2(agHash21(id + 1.0), agHash21(id + 2.0)) - 0.5) * 0.5; z = vec2(z.x * c - z.y * s, z.x * s + z.y * c); vec2 e = fwidth(g) * 0.5 + 0.02; float m = smoothstep(e.x, -e.x, abs(z.x) - 0.20) * smoothstep(e.y, -e.y, abs(z.y) - 0.11) * (1.0 - smoothstep(0.25, 0.8, max(fwidth(g.x), fwidth(g.y)))); float t = agHash21(id + 9.0); vec3 pc = t < 0.4 ? uTeam[0] : t < 0.7 ? vec3(0.95, 0.62, 0.22) : vec3(0.8); alb = mix(alb, pc * 0.55, m); shine *= 1.0 - m; }
}
`;
const LED = /* glsl */`
#include <ag_common>
varying vec2 vUv; varying vec3 vP; uniform sampler2D tMap; uniform vec4 uK; uniform vec4 uPre; // gain, dots across, dots down, reveal 0..1; colour and strength of the arrows that run before the name comes
void main() { vec2 g = vUv * uK.yz, f = fract(g) - 0.5; float fw = max(fwidth(g.x), fwidth(g.y)); vec2 q = (floor(g) + 0.5) / uK.yz; vec3 c = mix(textureLod(tMap, q, 0.0).rgb, texture2D(tMap, vUv).rgb, smoothstep(0.25, 0.7, fw)); float dot_ = mix(smoothstep(0.50, 0.30, length(f)) * 1.45, 1.0, smoothstep(0.3, 0.75, fw));
  float on = smoothstep(0.0, 0.04, uK.w * 1.08 - vUv.x), edge = exp(-abs(uK.w * 1.08 - vUv.x) * 40.0) * step(uK.w, 0.995); float ar = fract(abs(q.x - 0.5) * 13.0 * uK.y / 420.0 + abs(q.y - 0.5) * 0.55 - agTime.x * 0.55); c = mix(uPre.rgb * uPre.w * smoothstep(0.0, 0.05, ar) * exp(-ar * 4.5) * smoothstep(0.5, 0.2, abs(q.x - 0.5)), c, on) + vec3(1.0, 0.75, 0.5) * edge * step(0.02, max(on, edge)) * 0.8; gl_FragColor = vec4(c * dot_ * uK.x + 0.002, 0.0); }`;

export class PodiumSet implements StageSet {
  readonly group = new THREE.Group(); readonly look = structuredClone(NIGHT); readonly sky: THREE.Object3D; readonly camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 9000); readonly focus = new THREE.Vector3(0, 1.8, 0);
  loaded = false; private loading: Promise<void> | null = null; private real: boolean; private t = 0; private cars3: ShowCar[] = [];
  private u: SetUniforms; private scale = [1, 1, 1, 1]; private mirror: FloorMirror | null = null; private flat: THREE.Object3D[] = []; private glow = new THREE.Vector4(-0.10, 1.3, -1, 1.15);
  private team = { value: [new THREE.Vector3(1, 0.4, 0.2), new THREE.Vector3(0.4, 0.6, 1), new THREE.Vector3(0.7, 0.7, 0.7)] }; private lampC = [new THREE.Color(), new THREE.Color(), new THREE.Color()];
  private own = { uRing: { value: new THREE.Vector3() }, uTeam: this.team, uPulse: { value: 9 } }; private uCheer = { value: 0 }; private uKey = { value: new THREE.Vector3() }; private uKeyFar = { value: new THREE.Vector3() }; private uRim = { value: new THREE.Vector3() }; private uBurst = { value: 99 }; private uAmount = { value: 0.6 }; private uBeam = { value: new THREE.Vector3() };
  private faces: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; big: boolean }[] = [];
  private people: Driver[] = []; private cup: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial> | null = null; private fire: Fireworks | null = null; private uHead = { value: new THREE.Vector3() }; private uGain = { value: 1 }; private uAim = { value: new THREE.Vector3(0, 1.4, 0) }; private uFan = { value: 1 }; private uFlood = { value: new THREE.Vector3() }; private uSparks = { value: new THREE.Vector2(-1, 1) };
  private screenU = { uBase: { value: new THREE.Vector3() }, uAcc: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Vector3() } }; private shot = -1;

  constructor(private engine: RenderEngine, private cars: CarLibrary, private quality: Quality) {
    this.real = isRealEngine(engine); this.group.name = 'podium-set'; this.u = setUniforms(engine, [new THREE.Vector3(-20, 0, -20), new THREE.Vector3(20, 14, 20)]); this.u.uProbe.value.set(0, 2, 0);
    this.sky = this.real ? nightSky(this.glow) : new THREE.Group(); if (!this.real) { const f = new THREE.Mesh(new THREE.CircleGeometry(22, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#20242c', roughness: 0.4 })); this.group.add(f); for (const [x, z, r, h] of DRUMS) { const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 48), new THREE.MeshStandardMaterial({ color: '#30353f' })); d.position.set(x, h / 2, z); this.group.add(d); } this.loaded = true; }
  }
  /** Downloads and compiles the set; safe to call early and often. */
  load(): Promise<void> { return this.loading ??= this.real ? this.build() : Promise.resolve(); }

  private async build() {
    const g = this.group, low = this.quality === 'low', rng = createRng(21);
    g.add(cityMesh({ seed: 29, altitude: 240, count: low ? 160 : 300, rMin: 420, rMax: 6500, sector: 1.0, rise: [40, 640], cloud: -34 }, this.glow), cloudSea(this.glow, -34), traffic(60, [{ from: [-300, 26, -420], to: [300, 40, -460], speed: 24 }, { from: [260, 60, -700], to: [-260, 48, -640], speed: 28 }, { from: [-60, -14, -180], to: [120, 60, -900], speed: 34 }]));
    const card = (w: number, h: number, c: string, k: number, fall: number, p: [number, number, number]) => { const m = lightCard(w, h, c, k, fall); m.position.set(...p); m.lookAt(0, 1.8, 0); g.add(m); };
    card(12, 0.40, '#fff6ea', 15, 0, [0, 5.6, 1.4]); card(13, 0.40, '#dfeaff', 14, 0, [0, 4.9, -5.2]); card(14, 0.75, '#ffeedd', 10, 0.7, [0, 4.6, 9.2]); card(0.4, 4, '#ffd9b8', 9, 0.6, [-9.4, 3.2, 3.6]); card(0.4, 4, '#cfe0ff', 9, 0.6, [9.4, 3.2, 3.6]);
    this.fire = new Fireworks(low ? 110 : 260, this.team); g.add(this.fire.group, ribbons(low ? 160 : 340, { uTeam: this.team, uHead: this.uHead, uGain: this.uGain }), floods(HEADS, this.engine.shared, { uAim: this.uAim, uFan: this.uFan, uK: this.uFlood }));
    g.add(sparks([-1.25, -0.72, -0.2, 0.32, 0.84].map((a) => [Math.sin(Math.PI + a) * 2.5, DRUMS[0][3], Math.cos(Math.PI + a) * 2.5] as [number, number, number]), low ? 60 : 150, this.uSparks));
    // people: two banks behind, a standing crowd in front of the stage
    const back: Place[] = [], pit: Place[] = []; const face = (x: number, z: number) => Math.atan2(-x, -1.5 - z);
    for (const s of [-1, 1]) for (let i = 0; i < STAND.rows; i++) { const r = STAND.r + i * STAND.dr + 0.26, step = (low ? 0.95 : 0.56) / r; for (let a = 0.50 + rng() * 0.02; a < 1.945; a += step * (0.85 + 0.3 * rng())) { if (rng() < 0.07) continue; const x = Math.sin(a) * r * s, z = -Math.cos(a) * r; back.push({ x, y: 0.30 + i * STAND.dy, z, yaw: face(x, z) }); } }
    for (let j = 0; j < 6; j++) { const r = 13.0 + j * 0.78; for (let a = -0.74 + rng() * 0.04; a < 0.74; a += (0.60 * (0.8 + 0.4 * rng())) / r) { const x = Math.sin(a) * (r + 0.24 * rng()), z = Math.cos(a) * (r + 0.24 * rng()); if (rng() < 0.08) continue; pit.push({ x, y: 0, z, yaw: face(x, z) }); } }
    const cu = { uCheer: this.uCheer, uKey: this.uKey, uRim: this.uRim, uTeam: this.team }; const front = crowd(pit, cu, !low, 8); g.add(crowd(back, { ...cu, uKey: this.uKeyFar }), front);
    g.add(confetti(low ? 520 : 1900, { uTeam: this.team, uBurst: this.uBurst, uAmount: this.uAmount }));
    g.add(searchlights([{ p: [-13, 4, -19], tilt: -0.30, swing: 0.30, speed: 0.21, phase: 0 }, { p: [-8.5, 3, -20], tilt: 0.16, swing: 0.26, speed: 0.25, phase: 2.1 }, { p: [8.5, 3, -20], tilt: -0.16, swing: 0.26, speed: 0.23, phase: 4.0 }, { p: [13, 4, -19], tilt: 0.30, swing: 0.30, speed: 0.19, phase: 5.5 }, { p: [-40, -20, -120], tilt: 0.35, swing: 0.30, speed: 0.13, phase: 1.0 }, { p: [60, -20, -150], tilt: -0.30, swing: 0.34, speed: 0.12, phase: 3.0 }], this.engine.shared, this.uBeam));
    g.traverse((o) => { if (o === front || /^(confetti|sparks|floods)$/.test(o.name)) this.flat.push(o); }); // too faint in the floor to pay for them twice
    this.boards(); this.mirror = new FloorMirror(this.engine);
    let room: THREE.Group; const kit = loadDrivers().catch((e) => { console.warn('podium drivers:', e); return null; }); try { [room] = await Promise.all([loadModel('stages/podium.glb'), loadDecalFonts().catch(() => {})]); } catch (e) { console.warn('podium set:', e); this.loaded = true; return; }
    this.scale = (room.userData.lit as number[] | undefined) ?? this.scale; const su = { ...this.u, ...sunUniforms(this.engine) }, mat = setMaterial(su, 'stage-set-sun', SUN_ON), floor = floorMaterial(su, this.mirror.uniforms, FLOOR, this.own, SUN_ON);
    room.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = false; const f = m.name === 'floor'; m.material = f ? floor : mat; m.renderOrder = f ? 5 : 1; if (f) this.flat.push(m); });
    g.add(room); const k = await kit; if (k) { this.cup = cupMesh(k); this.cup.scale.setScalar(1.28); this.cup.visible = false; g.add(this.cup); this.cast = (i, e) => new Driver(k, e.livery, code3(e), hash(e.code || e.name || e.carId), [1, 0.975, 1.02][i]);
      const l = { id: '', name: '', base: '#888', accent: '#fff', glow: '#fff', finish: 'gloss' as const }, s = (this.spare = this.cast(0, { carId: '', livery: l })); s.setEnv(this.engine.shared.agEnv.value as THREE.Texture, 1); s.group.visible = false; g.add(s.group); /* never shown: it keeps the program of the suits alive, so the first ceremony does not stop to compile it */ }
    if (this.top.length) { this.paint(); this.people3(); }
    try { await this.engine.renderer.compileAsync(g, this.camera, this.engine.scene); } catch (e) { console.warn('podium compile:', e); }
    this.loaded = true;
  }
  private spare: Driver | null = null; private cast: ((i: number, e: PodiumEntry) => Driver) | null = null;

  // ── LED faces ──
  private boards() {
    const vert = 'varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
    const add = (geo: THREE.BufferGeometry, w: number, h: number, dots: [number, number], big: boolean) => { const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ name: big ? 'stage-screen' : 'stage-led', uniforms: { tMap: { value: tex }, uK: { value: new THREE.Vector4(1, dots[0], dots[1], 0) }, ...(big ? { ...this.screenU, uT: { value: 0 } } : { uPre: { value: new THREE.Vector4() } }) }, vertexShader: vert, fragmentShader: big ? SCREEN_FRAG : LED })); this.faces.push({ mesh, canvas, tex, big }); this.group.add(mesh); return mesh; };
    for (const [x, z, r, h] of DRUMS) { const y0 = 0.165, y1 = h - 0.135, A = 1.02, g = new THREE.CylinderGeometry(r + 0.078, r + 0.078, y1 - y0, 64, 1, true, -A, A * 2); const W = 2 * A * (r + 0.078), H = y1 - y0, px = Math.round((2048 * H) / W); const m = add(g, 2048, px, [Math.round(W / (x ? 0.0105 : 0.0135)), Math.round(H / (x ? 0.0105 : 0.0135))], false); m.position.set(x, (y0 + y1) / 2, z); m.rotation.y = x > 0 ? -0.34 : x < 0 ? 0.10 : 0; }
    const [x, y, z, w, h, a] = SCREEN; for (const k of [-1, 1]) { const m = add(new THREE.PlaneGeometry(w, h), 1024, 1024, [248, 124], true); m.position.set(x * k, y, z); m.rotation.y = (-k * a * Math.PI) / 180; m.updateMatrixWorld(); }
  }
  private top: PodiumEntry[] = [];
  private paint() {
    const N = 'AGCarNumber', T = 'AGCarText', light = '#fff1e2';
    this.faces.forEach(({ canvas, tex, big }, i) => {
      const e = this.top[big ? 0 : i], c = canvas.getContext('2d')!, w = canvas.width, h = canvas.height; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, w, h); if (!e) { tex.needsUpdate = true; return; }
      const k = i, car = this.cars.specs.find((s) => s.id === e.carId)?.name ?? '', name = (!e.name || /^you$/i.test(e.name) ? car : e.name).toUpperCase(), glow = e.livery.glow; c.textBaseline = 'alphabetic';
      if (!big) {
        const s = h * (k ? 0.80 : 0.62); c.fillStyle = glow; c.textAlign = 'center'; const y = h * 0.5 + s * 0.355; c.font = `${s}px ${N}`; const num = String(k + 1), nw = c.measureText(num).width; c.font = `${s * 0.86}px ${T}`; const tw = Math.min(c.measureText(name).width, w * 0.62), gap = s * 0.30, x0 = w / 2 - (nw + gap + tw) / 2; c.textAlign = 'left'; c.font = `${s}px ${N}`; c.fillText(num, x0, y); c.fillStyle = light; c.font = `${s * 0.86}px ${T}`; c.fillText(name, x0 + nw + gap, h * 0.5 + s * 0.31, w * 0.62);
        // speed stripes out to both ends
        for (let j = 0; j < 4; j++) { const yy = h * (0.20 + 0.18 * j); for (const d of [-1, 1]) { const a = w / 2 + d * ((nw + gap + tw) / 2 + s * (0.5 + 0.22 * j)), b = d < 0 ? 0 : w; const g = c.createLinearGradient(a, 0, b, 0); g.addColorStop(0, glow); g.addColorStop(1, '#000'); c.globalAlpha = 0.75; c.fillStyle = g; c.fillRect(Math.min(a, b), yy, Math.abs(b - a), h * 0.055); c.globalAlpha = 1; } }
      } else { // two pages: the code, and the number one with the car
        const fit = (t: string, f: string, px: number, max: number, x: number, y: number, style: string) => { c.font = `${px}px ${f}`; const q = Math.min(1, max / c.measureText(t).width); c.save(); c.translate(x, y); c.scale(q, 1); c.fillStyle = style; c.fillText(t, 0, 0); c.restore(); return c.measureText(t).width * q; };
        c.textAlign = 'center'; fit(code3(e), T, 430, 900, w / 2, 410, light); c.fillStyle = glow; c.fillRect(62, 446, 900, 16);
        c.textAlign = 'left'; const nw = fit('1', N, 520, 300, 70, 512 + 440, glow); fit(car.toUpperCase(), T, 118, w - nw - 190, 70 + nw + 60, 512 + 236, light); fit('CHAMPION', T, 118, w - nw - 190, 70 + nw + 60, 512 + 366, light); c.fillStyle = glow; c.fillRect(70 + nw + 60, 512 + 398, w - nw - 190, 14);
      }
      tex.needsUpdate = true;
    });
    const l = this.top[0]?.livery; if (l) { col(l.base, 1, this.screenU.uBase.value); col(l.accent, 1, this.screenU.uAcc.value); col(l.glow, 1, this.screenU.uGlow.value); }
  }

  // ── show ──
  show(top: PodiumEntry[]) {
    this.top = top; for (const c of this.cars3) { this.group.remove(c.visual.group); c.visual.dispose(); } this.cars3 = [];
    top.slice(0, 3).forEach((e, i) => { const c = spawnCar(this.cars, e.carId, e.livery, this.quality, 0); this.cars3.push(c); this.group.add(c.visual.group); this.lampC[i].set(e.livery.glow); this.team.value[i].set(this.lampC[i].r, this.lampC[i].g, this.lampC[i].b); });
    this.people3(); void this.load().then(() => this.paint()); this.restart(); this.track();
  }
  /** The drivers get out: a figure for each car, and nobody left in the seat. */
  private people3() {
    for (const p of this.people) { this.group.remove(p.group); p.dispose(); } this.people = []; if (!this.cast) return; const seen = new Set<number>();
    this.top.slice(0, 3).forEach((e, i) => { const d = this.cast!(i, e); let k = hash(code3(e)) % 5; while (seen.has(k)) k = (k + 1) % 5; seen.add(k); d.dress(e.livery, code3(e), k); const [x, z, yaw] = MARKS[i]; d.group.position.set(x, DRUMS[i][3], z); d.group.rotation.y = yaw; this.people.push(d); this.group.add(d.group); });
    this.cars3.forEach((c) => c.visual.group.traverse((o) => { const s = (o as THREE.SkinnedMesh).skeleton; if (s) for (const b of s.bones) if (b.name === 'head') b.scale.setScalar(1e-4); })); this.track();
  }
  private restart() { this.t = 0; this.shot = -1; this.fire?.restart(); for (const l of fxLights(this.engine)) l.intensity = 0; }
  private track() { trackMovers(this.engine, [...this.cars3.map((c) => ({ object: c.visual.group as THREE.Object3D, size: c.state.spec.size })), ...this.people.map((p) => ({ object: p.group as THREE.Object3D, size: [0.7, 1.9, 0.5] as [number, number, number] }))]); }
  resume() { this.restart(); this.track(); }

  update(dt: number, time: number) {
    if (!this.loaded && this.real) dt = 0; dt = Math.min(dt, 0.05); this.t += dt; const t = this.t;
    this.cars3.forEach((c, i) => {
      const [x, z, , h, yaw] = DRUMS[i], s = c.state, t0 = i ? 0 : LAND - 1.5, k = clamp01((t - t0) / 1.5), hov = i ? 0 : 1 - ease(k), drop = i ? 0 : t - LAND; const b = drop > 0 ? -0.055 * Math.exp(-drop * 5) * Math.sin(drop * 15) : 0;
      s.h = hov * 0.75 + Math.sin(time * 2) * 0.012 * hov; s.pos.set(x, h + s.h, z); s.quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw + hov * 0.5); s.gravLock = i ? 0 : smoothstep(0.05, 0.55, hov); s.heave = b; s.grounded = hov < 0.02; s.steerVis = i === 2 ? -0.38 : 0.38; s.roll = s.pitch = s.speed = 0; s.input.throttle = hov > 0.1 ? 0.7 : 0; s.boostVis = 0; c.visual.update(s, dt, time);
    });
    this.act(t, time); this.lights(t); this.shoot(t);
    if (this.mirror && this.loaded) this.mirror.render(this.camera, this.flat, this.quality);
    const env = this.engine.updateReflections(PROBE); for (const c of this.cars3) c.visual.setEnvMap(env, this.look.envIntensity); for (const p of this.people) { p.setEnv(env, this.look.envIntensity); const fl = this.fire?.flash ?? ZERO; p.back.set(1.0, 0.50, 0.24).multiplyScalar(2.4).addScaledVector(fl, 0.9); p.key.set(1.0, 0.90, 0.78).multiplyScalar(0.95); }
  }
  /** What the three do. The champion waits with the cup at the chest, lifts it, then salutes the stands with it. */
  private act(t: number, time: number) {
    const [a, b, c] = this.people; if (!a) { return; } for (const p of this.people) p.time = time;
    const up = clamp01((t - LIFT + 0.55) / 0.9), one = loop(t - PULL - 1.2, 15, 9), pa = mixPose(hoist(t, up), aloft(t), ease(one)); a.pose(pa);
    const cup = this.cup; if (cup) { cup.visible = true; const r = a.hold(cup, 0, 'R'), l = a.hold(cup, 0, 'L'), k = ease(one); _y.lerpVectors(UP, r.up, 0.35 + 0.65 * k).normalize(); _z.set(Math.sin(a.group.rotation.y + 0.25 * k), 0, Math.cos(a.group.rotation.y + 0.25 * k)); /* the O always faces the people */ _z.addScaledVector(_y, -_z.dot(_y)).normalize(); _x.crossVectors(_y, _z); _m.makeBasis(_x, _y, _z); cup.quaternion.setFromRotationMatrix(_m); cup.position.lerpVectors(l.grip, r.grip, 0.5 + 0.5 * k).addScaledVector(_y, -lerp(0.235, 0.20, k)); const u = cup.material.userData.u as { uGlow: { value: THREE.Color }; uTime: { value: number }; uPow: { value: number } }; u.uGlow.value.copy(this.lampC[0]); u.uTime.value = time; u.uPow.value = 0.7 + 0.5 * smoothstep(-0.2, 0.4, t - LIFT); }
    if (b) b.pose(cycle(t - 0.4, [[5.2, clap(time, 0.55)], [5.0, wave(time, -1)], [4.2, clap(time + 3, 0.5)], [5.0, idle(time, -1)]]));
    if (c) c.pose(cycle(t, [[4.9, clap(time * 0.93 + 1, -0.55)], [3.4, fists(time)], [4.6, clap(time * 0.95, -0.5)], [5.2, wave(time * 0.92 + 2, 1)], [4.0, idle(time + 5, 1)]]));
  }
  private lights(t: number) {
    const u = this.u, S = this.scale, on = smoothstep(0, 1.0, t), hit = t - LAND, pop = hit > 0 ? Math.exp(-hit * 1.6) : 0, lift = t - LIFT, cheer = lift > 0 ? Math.exp(-lift * 0.10) : 0, lp = lift > 0 ? Math.exp(-lift * 1.3) : 0;
    this.own.uPulse.value = lift > 0 ? lift : hit > 0 ? hit : 9; this.uBurst.value = lift > 0 ? lift : -1; this.uCheer.value = 0.35 * on + 0.65 * smoothstep(-0.4, 0.5, hit) * (0.6 + 0.4 * cheer); this.uAmount.value = 0.15 + 0.85 * smoothstep(0, 2, lift) * (0.45 + 0.55 * Math.exp(-Math.max(0, lift - 6) * 0.05));
    this.fire?.update(t); const fl = this.fire?.flash ?? ZERO, w = this.lampC[0], pool = fxLights(this.engine);
    col('#fff0de', S[0] * (0.26 + 0.10 * pop + 0.10 * lp) * on, u.uLight.value[0]); col('#ff9a52', S[1] * (0.62 + 0.4 * pop) * on, u.uLight.value[1]); col('#7fa6e0', S[2] * 0.40, u.uLight.value[2]).addScaledVector(fl, S[2] * 0.55);
    // the three drums share one baked group: tint it by the winner, the others show their own colour in their lamps
    u.uLight.value[3].set(w.r, w.g, w.b).multiplyScalar(S[3] * (0.34 + 0.4 * pop + 0.4 * lp) * on);
    col('#ffa766', (2.6 + 1.4 * pop) * on, u.uEmi.value[1]); col('#ffa766', (1.5 + 0.8 * pop) * on, u.uEmi.value[2]); col('#fff2e2', 6.0 * on, u.uEmi.value[3]); col('#9fc4ff', 0.55, u.uEmi.value[4]); col('#cfe2ff', 0.75 * on, u.uEmi.value[8]); col('#dcebff', 1.25 * on, u.uEmi.value[9]);
    for (let i = 0; i < 3; i++) { const c = this.lampC[i]; u.uEmi.value[5 + i].set(c.r, c.g, c.b).multiplyScalar((1.6 + (i ? 0 : 2 * pop)) * on).addScalar(0.10 * on); } u.uSweep.value.set(0.5, 10, 1, 0); u.uCube.value = 5;
    this.own.uRing.value.set(1, 0.62, 0.34).multiplyScalar(on); this.uRim.value.set(1, 0.60, 0.36).multiplyScalar(on * 0.6).addScaledVector(fl, 0.35); this.uKey.value.set(1.0, 0.86, 0.70).multiplyScalar(0.55 * on + 0.35 * pop); this.uKeyFar.value.copy(this.uKey.value).multiplyScalar(0.62).addScaledVector(fl, 0.25); this.uBeam.value.set(0.62, 0.80, 1.0).multiplyScalar(on * 0.42);
    // the floods wander over the stands, find the car when it lands, and open again after the lift
    this.uFan.value = 1 - ease(clamp01((t - LAND + 1.2) / 1.3)) * (1 - 0.55 * ease(clamp01((t - END) / 4))); this.uAim.value.set(lerp(0, 0.7, smoothstep(CUT - 0.4, CUT, t)), 1.5, 0.3); this.uFlood.value.set(1.0, 0.90, 0.76).multiplyScalar(on * (0.15 - 0.07 * smoothstep(CUT - 0.3, CUT, t) + 0.05 * lp));
    this.uHead.value.set(clamp01((t - 1.0) / 6.0) * 1.05, clamp01((t - 3.2) / 6.5) * 1.05, clamp01((t - 4.0) / 6.5) * 1.05);
    // sparks: as the car lands, for the lift, then every twelve seconds
    const f = t < LIFT - 0.1 ? t - LAND + 0.1 : t < END + 6 ? t - LIFT + 0.1 : (t - END - 6) % 12; this.uSparks.value.set(f, t < LIFT - 0.1 ? 1.5 : 2.8); const sp = smoothstep(0, 0.3, f) * (1 - smoothstep(this.uSparks.value.y, this.uSparks.value.y + 0.5, f));
    if (pool.length > 1) { const a = pool[0], b = pool[1]; a.pos.set((this.fire?.from.x ?? 0) * 10, 8.5, -10); a.color.setRGB(fl.x, fl.y, fl.z); a.radius = 34; a.intensity = 26; b.pos.set(0, DRUMS[0][3] + 1.3, -2.5); b.color.setRGB(1, 0.66, 0.36); b.radius = 8; b.intensity = 9 * sp * (0.85 + 0.15 * Math.sin(t * 47)); }
    this.faces.forEach((f, i) => { const m = f.mesh.material.uniforms, k = m.uK.value as THREE.Vector4; if (f.big) { k.x = 0.62; m.uT.value = t - LAND - 0.1 - (i - 3) * 0.12; } else { k.x = 1; const c = this.lampC[i], q = smoothstep(0, 0.6, t - (i ? 0.2 : LAND)); (m.uPre.value as THREE.Vector4).set(c.r, c.g, c.b, 0.75 * q); k.w = clamp01((t - (i === 0 ? END - 1.9 : 0.5 + i * 0.35)) / 0.7); } });
  }
  /** Over the crowd; low and close on the champion; back to the whole stage, which then breathes. */
  private shoot(t: number) {
    const cam = this.camera; cam.up.set(0, 1, 0); const shot = t < CUT ? 0 : 1; if (shot !== this.shot) { if (this.shot >= 0) (this.engine as unknown as { snapLook?: () => void }).snapLook?.(); this.shot = shot; }
    if (!shot) { const k = smoothstep(-0.6, CUT + 0.8, t); cam.position.set(lerp(-4.4, -0.7, k), lerp(2.0, 4.6, k), lerp(20.5, 17.0, k)); cam.lookAt(lerp(-0.6, 0, k), lerp(4.1, 3.2, k), -4); setLens(cam, lerp(38, 35, k), lerp(0, 0.05, k), lerp(0, 0.06, k)); }
    else {
      const k = clamp01((t - CUT) / (PULL - CUT)), e = ease(clamp01((t - PULL) / (END - PULL))), a = Math.max(0, t - PULL - 1.5) * 0.11, d = smoothstep(PULL + 1.5, END + 2, t), s = 1 - (1 - k) * (1 - k);
      // hero: from the knees of the champion to the chest
      const hx = lerp(2.85, 2.15, s), hy = lerp(1.0, 1.18, s), hz = lerp(8.3, 7.0, s), ex = -0.25 + Math.sin(a) * 0.5 * d, ey = 2.5 + (1 - Math.cos(a * 0.8)) * 0.08 * d, ez = 11.84 + Math.sin(a * 0.7) * 0.12 * d; cam.position.set(lerp(hx, ex, e), lerp(hy, ey, e) + 0.5 * Math.sin(Math.PI * e), lerp(hz, ez, e));
      const tx = lerp(lerp(0.85, 0.80, s), -0.09, e), ty = lerp(lerp(1.75, 1.95, s), ey, e); cam.lookAt(tx, ty, lerp(0.9, 0, e)); setLens(cam, lerp(lerp(34, 31, s), 44.8, e), lerp(0.0, 0.07, e), lerp(0.05, 0.09, e));
    }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const m = MARKS[0]; this.focus.set(lerp(m[0], 0.4, ease(clamp01((t - PULL) / 3))), 2.2, t < CUT ? 0 : m[1]);
  }
  frameFx(fx: FrameFx) { fx.focus = this.focus; fx.speedFx = 0; fx.boost = 0; fx.dof.enabled = this.quality !== 'low'; const t = this.t, e = ease(clamp01((t - PULL) / (END - PULL))); fx.dof.focusDistance = this.camera.position.distanceTo(this.focus) - 0.2; fx.dof.aperture = t < CUT ? 0.10 : lerp(0.085, 0, e); }
  dispose() { for (const c of this.cars3) c.visual.dispose(); for (const p of this.people) p.dispose(); this.spare?.dispose(); this.mirror?.dispose(); this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); } }); for (const f of this.faces) f.tex.dispose(); }
}
const ZERO = new THREE.Vector3(); const PROBE = new THREE.Vector3(0, 2.0, 0.2), UP = new THREE.Vector3(0, 1, 0), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
const code3 = (e: PodiumEntry) => (e.code || (e.name || e.carId).slice(0, 3)).toUpperCase();
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 8; };
/** 0 before the start, then 1 for `on` seconds of every `period`, with soft ends. */
const loop = (t: number, period: number, on: number) => { if (t < 0) return 0; const x = t % period; return smoothstep(0, 1.0, x) * (1 - smoothstep(on, on + 1.1, x)); };
/** One pose after the other, round and round, half a second of blending between them. */
function cycle(t: number, list: [number, Pose][]): Pose { let sum = 0; for (const l of list) sum += l[0]; let x = Math.max(0, t) % sum; for (let i = 0; i < list.length; i++) { if (x < list[i][0]) return mixPose(list[i][1], list[(i + 1) % list.length][1], ease(clamp01((x - list[i][0] + 0.55) / 0.55))); x -= list[i][0]; } return list[0][1]; }
