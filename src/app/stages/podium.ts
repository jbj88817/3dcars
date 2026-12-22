/**
 * The podium: a sky deck above the clouds. Three cars on drums of light, the ring behind the winner, two banks of people.
 * One camera move: from the back of the crowd up over their heads and down to a low view of the winner, with the right side free for the results.
 */
import * as THREE from 'three';
import type { CarLibrary, FrameFx, Look, Quality, RenderEngine } from '../../core/types';
import { clamp01, createRng, lerp, smoothstep } from '../../core/math';
import { loadDecalFonts } from '../../cars/decals';
import { loadModel } from '../loader';
import { cityMesh, cloudSea, nightSky, traffic } from './city';
import { col, ease, fxLights, isRealEngine, setLens, spawnCar, trackMovers, type ShowCar, type StageSet } from './common';
import { confetti, crowd, searchlights, type Place } from './crowd';
import { ATELIER } from './garage';
import { floorMaterial, lightCard, setMaterial, setUniforms, type SetUniforms } from './material';
import { FloorMirror } from './mirror';
import type { PodiumEntry } from './stage';

const NIGHT: Look = {
  ...structuredClone(ATELIER), sunDir: [-0.48, 0.62, 0.62], sunColor: '#ffe9d2', sunIntensity: 1.9, hemiSky: '#8fb0dc', hemiGround: '#3a2a22', hemiIntensity: 0.10, exposure: 1,
  fog: { color: '#122236', density: 0.0016, heightFalloff: 0.03, baseY: 0, sunScatter: '#000000', sunScatterPower: 8, sunScatterStrength: 0, maxOpacity: 0.3 },
  bloom: { threshold: 1.0, knee: 0.6, strength: 0.30, radius: 0.76 }, vignette: 0.30, grain: 0.02,
  grade: { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1.06, contrast: 1.06, shadowTint: '#5f7fa6', highlightTint: '#94806a', tintStrength: 0.14 },
};
/** x, z, radius, height of the drums; heading of the cars. Same numbers as DRUMS in podium.py. */
const DRUMS = [[0, 0, 2.75, 0.92, 2.58], [-4.6, -4.0, 2.62, 0.62, 2.50], [4.6, -4.0, 2.62, 0.48, -2.50]] as const;
const STAND = { r: 12.6, rows: 7, dr: 0.92, dy: 0.46 }, LAND = 2.7, MOVE = 6.6;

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
varying vec2 vUv; varying vec3 vP; uniform sampler2D tMap; uniform vec4 uK; // gain, dots across, dots down, reveal 0..1
void main() { vec2 g = vUv * uK.yz, f = fract(g) - 0.5; float fw = max(fwidth(g.x), fwidth(g.y)); vec2 q = (floor(g) + 0.5) / uK.yz; vec3 c = mix(textureLod(tMap, q, 0.0).rgb, texture2D(tMap, vUv).rgb, smoothstep(0.25, 0.7, fw)); float dot_ = mix(smoothstep(0.50, 0.30, length(f)) * 1.45, 1.0, smoothstep(0.3, 0.75, fw));
  float on = smoothstep(0.0, 0.04, uK.w * 1.08 - vUv.x), edge = exp(-abs(uK.w * 1.08 - vUv.x) * 40.0) * step(uK.w, 0.995); c = c * on + vec3(1.0, 0.75, 0.5) * edge * step(0.02, max(on, edge)) * 0.8; gl_FragColor = vec4(c * dot_ * uK.x + 0.002, 0.0); }`;

export class PodiumSet implements StageSet {
  readonly group = new THREE.Group(); readonly look = structuredClone(NIGHT); readonly sky: THREE.Object3D; readonly camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 9000); readonly focus = new THREE.Vector3(0, 1.8, 0);
  loaded = false; private loading: Promise<void> | null = null; private real: boolean; private t = 0; private cars3: ShowCar[] = [];
  private u: SetUniforms; private scale = [1, 1, 1, 1]; private mirror: FloorMirror | null = null; private flat: THREE.Object3D[] = []; private glow = new THREE.Vector4(-0.10, 1.3, -1, 1.15);
  private team = { value: [new THREE.Vector3(1, 0.4, 0.2), new THREE.Vector3(0.4, 0.6, 1), new THREE.Vector3(0.7, 0.7, 0.7)] }; private lampC = [new THREE.Color(), new THREE.Color(), new THREE.Color()];
  private own = { uRing: { value: new THREE.Vector3() }, uTeam: this.team, uPulse: { value: 9 } }; private uCheer = { value: 0 }; private uKey = { value: new THREE.Vector3() }; private uKeyFar = { value: new THREE.Vector3() }; private uRim = { value: new THREE.Vector3() }; private uBurst = { value: 99 }; private uAmount = { value: 0.6 }; private uBeam = { value: new THREE.Vector3() };
  private faces: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; tall: boolean }[] = [];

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
    // people: two banks behind, a standing crowd in front of the stage
    const back: Place[] = [], pit: Place[] = []; const face = (x: number, z: number) => Math.atan2(-x, -1.5 - z);
    for (const s of [-1, 1]) for (let i = 0; i < STAND.rows; i++) { const r = STAND.r + i * STAND.dr + 0.26, step = (low ? 0.95 : 0.56) / r; for (let a = 0.50 + rng() * 0.02; a < 1.72; a += step * (0.85 + 0.3 * rng())) { if (rng() < 0.07) continue; const x = Math.sin(a) * r * s, z = -Math.cos(a) * r; back.push({ x, y: 0.30 + i * STAND.dy, z, yaw: face(x, z) }); } }
    for (let j = 0; j < 6; j++) { const r = 13.0 + j * 0.78; for (let a = -0.74 + rng() * 0.04; a < 0.74; a += (0.60 * (0.8 + 0.4 * rng())) / r) { const x = Math.sin(a) * (r + 0.24 * rng()), z = Math.cos(a) * (r + 0.24 * rng()); if (rng() < 0.08) continue; pit.push({ x, y: 0, z, yaw: face(x, z) }); } }
    const cu = { uCheer: this.uCheer, uKey: this.uKey, uRim: this.uRim, uTeam: this.team }; g.add(crowd(back, { ...cu, uKey: this.uKeyFar }), crowd(pit, cu, !low, 8));
    g.add(confetti(low ? 420 : 1100, { uTeam: this.team, uBurst: this.uBurst, uAmount: this.uAmount }));
    g.add(searchlights([{ p: [-13, 4, -19], tilt: -0.30, swing: 0.30, speed: 0.21, phase: 0 }, { p: [-8.5, 3, -20], tilt: 0.16, swing: 0.26, speed: 0.25, phase: 2.1 }, { p: [8.5, 3, -20], tilt: -0.16, swing: 0.26, speed: 0.23, phase: 4.0 }, { p: [13, 4, -19], tilt: 0.30, swing: 0.30, speed: 0.19, phase: 5.5 }, { p: [-40, -20, -120], tilt: 0.35, swing: 0.30, speed: 0.13, phase: 1.0 }, { p: [60, -20, -150], tilt: -0.30, swing: 0.34, speed: 0.12, phase: 3.0 }], this.engine.shared, this.uBeam));
    this.boards(); this.mirror = new FloorMirror(this.engine);
    let room: THREE.Group; try { [room] = await Promise.all([loadModel('stages/podium.glb'), loadDecalFonts().catch(() => {})]); } catch (e) { console.warn('podium set:', e); this.loaded = true; return; }
    this.scale = (room.userData.lit as number[] | undefined) ?? this.scale; const mat = setMaterial(this.u), floor = floorMaterial(this.u, this.mirror.uniforms, FLOOR, this.own);
    room.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = false; const f = m.name === 'floor'; m.material = f ? floor : mat; m.renderOrder = f ? 5 : 1; if (f) this.flat.push(m); });
    g.add(room); if (this.top.length) this.paint();
    try { await this.engine.renderer.compileAsync(g, this.camera, this.engine.scene); } catch (e) { console.warn('podium compile:', e); }
    this.loaded = true;
  }

  // ── LED faces ──
  private boards() {
    const add = (geo: THREE.BufferGeometry, w: number, h: number, dots: [number, number], tall: boolean) => { const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ name: 'stage-led', uniforms: { tMap: { value: tex }, uK: { value: new THREE.Vector4(1, dots[0], dots[1], 0) } }, vertexShader: 'varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: LED })); this.faces.push({ mesh, canvas, tex, tall }); this.group.add(mesh); return mesh; };
    for (const [x, z, r, h] of DRUMS) { const y0 = 0.165, y1 = h - 0.135, A = 1.02, g = new THREE.CylinderGeometry(r + 0.078, r + 0.078, y1 - y0, 64, 1, true, -A, A * 2); const W = 2 * A * (r + 0.078), H = y1 - y0, px = Math.round((2048 * H) / W); const m = add(g, 2048, px, [Math.round(W / (x ? 0.0105 : 0.0135)), Math.round(H / (x ? 0.0105 : 0.0135))], false); m.position.set(x, (y0 + y1) / 2, z); m.rotation.y = x > 0 ? -0.34 : x < 0 ? 0 : 0.16; /* clear of the cup and of the champion's name on the interface */ }
    for (const x of [-6.9, 6.9]) add(new THREE.PlaneGeometry(1.78, 5.7), 512, 1640, [81, 259], true).position.set(x, 3.08, -9.31);
  }
  private top: PodiumEntry[] = [];
  private paint() {
    const N = 'AGCarNumber', T = 'AGCarText';
    this.faces.forEach(({ canvas, tex, tall }, i) => {
      const k = tall ? i - 2 : i, e = this.top[k], c = canvas.getContext('2d')!, w = canvas.width, h = canvas.height; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, w, h); if (!e) { tex.needsUpdate = true; return; }
      const car = this.cars.specs.find((s) => s.id === e.carId)?.name ?? '', name = (!e.name || /^you$/i.test(e.name) ? car : e.name).toUpperCase(), glow = e.livery.glow, light = '#fff1e2'; c.textBaseline = 'alphabetic';
      if (!tall) {
        const s = h * (k ? 0.80 : 0.62); c.fillStyle = glow; c.textAlign = 'center'; const y = h * 0.5 + s * 0.355; c.font = `${s}px ${N}`; const num = String(k + 1), nw = c.measureText(num).width; c.font = `${s * 0.86}px ${T}`; const tw = Math.min(c.measureText(name).width, w * 0.62), gap = s * 0.30, x0 = w / 2 - (nw + gap + tw) / 2; c.textAlign = 'left'; c.font = `${s}px ${N}`; c.fillText(num, x0, y); c.fillStyle = light; c.font = `${s * 0.86}px ${T}`; c.fillText(name, x0 + nw + gap, h * 0.5 + s * 0.31, w * 0.62);
        // speed stripes out to both ends
        for (let j = 0; j < 4; j++) { const yy = h * (0.20 + 0.18 * j); for (const d of [-1, 1]) { const a = w / 2 + d * ((nw + gap + tw) / 2 + s * (0.5 + 0.22 * j)), b = d < 0 ? 0 : w; const g = c.createLinearGradient(a, 0, b, 0); g.addColorStop(0, glow); g.addColorStop(1, '#000'); c.globalAlpha = 0.75; c.fillStyle = g; c.fillRect(Math.min(a, b), yy, Math.abs(b - a), h * 0.055); c.globalAlpha = 1; } }
      } else {
        const g = c.createLinearGradient(0, h, 0, 0); g.addColorStop(0, glow); g.addColorStop(0.55, '#000'); c.globalAlpha = 0.35; c.fillStyle = g; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
        for (let j = 0; j < 5; j++) { c.fillStyle = glow; c.globalAlpha = 0.9 - j * 0.16; c.beginPath(); const y = h * 0.80 + j * 58; c.moveTo(0, y + 90); c.lineTo(w, y); c.lineTo(w, y + 26 - j * 3); c.lineTo(0, y + 116 - j * 3); c.fill(); } c.globalAlpha = 1;
        c.save(); c.translate(w / 2, h * 0.40); c.rotate(-Math.PI / 2); c.textAlign = 'center'; c.fillStyle = light; c.font = `400px ${T}`; const code = (e.code || name.slice(0, 3)).toUpperCase(); const m = c.measureText(code).width; const z = Math.min(1.25, (h * 0.68) / m); c.scale(z, z); c.fillText(code, 0, 138); c.restore();
      }
      tex.needsUpdate = true;
    });
  }

  // ── show ──
  show(top: PodiumEntry[]) {
    this.top = top; for (const c of this.cars3) { this.group.remove(c.visual.group); c.visual.dispose(); } this.cars3 = [];
    top.slice(0, 3).forEach((e, i) => { const c = spawnCar(this.cars, e.carId, e.livery, this.quality, 0); this.cars3.push(c); this.group.add(c.visual.group); this.lampC[i].set(e.livery.glow); this.team.value[i].set(this.lampC[i].r, this.lampC[i].g, this.lampC[i].b); });
    void this.load().then(() => this.paint()); this.restart(); this.track();
  }
  private restart() { this.t = 0; for (const l of fxLights(this.engine)) l.intensity = 0; }
  private track() { trackMovers(this.engine, this.cars3.map((c) => ({ object: c.visual.group, size: c.state.spec.size }))); }
  resume() { this.restart(); this.track(); }

  update(dt: number, time: number) {
    if (!this.loaded && this.real) dt = 0; dt = Math.min(dt, 0.05); this.t += dt; const t = this.t;
    this.cars3.forEach((c, i) => {
      const [x, z, , h, yaw] = DRUMS[i], s = c.state, t0 = i ? 0 : LAND - 1.5, k = clamp01((t - t0) / 1.5), hov = i ? 0 : 1 - ease(k), drop = i ? 0 : t - LAND; const b = drop > 0 ? -0.055 * Math.exp(-drop * 5) * Math.sin(drop * 15) : 0;
      s.h = hov * 0.75 + Math.sin(time * 2) * 0.012 * hov; s.pos.set(x, h + s.h, z); s.quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw + hov * 0.5); s.gravLock = i ? 0 : smoothstep(0.05, 0.55, hov); s.heave = b; s.grounded = hov < 0.02; s.steerVis = i === 2 ? -0.38 : 0.38; s.roll = s.pitch = s.speed = 0; s.input.throttle = hov > 0.1 ? 0.7 : 0; s.boostVis = 0; c.visual.update(s, dt, time);
    });
    this.lights(t); this.shoot(t);
    if (this.mirror && this.loaded) this.mirror.render(this.camera, this.flat, this.quality);
    const env = this.engine.updateReflections(PROBE); for (const c of this.cars3) c.visual.setEnvMap(env, this.look.envIntensity);
  }
  private lights(t: number) {
    const u = this.u, S = this.scale, on = smoothstep(0, 1.2, t), hit = t - LAND, pop = hit > 0 ? Math.exp(-hit * 1.6) : 0; this.own.uPulse.value = hit > 0 ? hit : 9; this.uBurst.value = hit > 0 ? hit : -1; this.uCheer.value = 0.35 * on + 0.65 * smoothstep(-0.4, 0.5, hit) * (0.55 + 0.45 * Math.exp(-Math.max(0, hit) * 0.12)); this.uAmount.value = 0.25 + 0.75 * smoothstep(0, 2, hit) * (0.5 + 0.5 * Math.exp(-Math.max(0, hit - 4) * 0.06));
    col('#fff0de', S[0] * (0.30 + 0.10 * pop) * on, u.uLight.value[0]); col('#ff9a52', S[1] * (0.62 + 0.5 * pop) * on, u.uLight.value[1]); col('#7fa6e0', S[2] * 0.40, u.uLight.value[2]);
    // the three drums share one baked group: tint it by the winner, the others show their own colour in their lamps
    const w = this.lampC[0]; u.uLight.value[3].set(w.r, w.g, w.b).multiplyScalar(S[3] * (0.34 + 0.5 * pop) * on);
    col('#ffa766', (2.6 + 1.6 * pop) * on, u.uEmi.value[1]); col('#ffa766', (1.5 + 0.8 * pop) * on, u.uEmi.value[2]); col('#fff2e2', 5.0 * on, u.uEmi.value[3]); col('#9fc4ff', 0.55, u.uEmi.value[4]); col('#cfe2ff', 0.75 * on, u.uEmi.value[8]); col('#dcebff', 1.25 * on, u.uEmi.value[9]);
    for (let i = 0; i < 3; i++) { const c = this.lampC[i]; u.uEmi.value[5 + i].set(c.r, c.g, c.b).multiplyScalar((1.6 + (i ? 0 : 2 * pop)) * on).addScalar(0.10 * on); } u.uSweep.value.set(0.5, 10, 1, 0); u.uCube.value = 5;
    this.own.uRing.value.set(1, 0.62, 0.34).multiplyScalar(on); this.uRim.value.set(1, 0.60, 0.36).multiplyScalar(on * 0.6); this.uKey.value.set(1.0, 0.86, 0.70).multiplyScalar(0.55 * on + 0.35 * pop); this.uKeyFar.value.copy(this.uKey.value).multiplyScalar(0.62); this.uBeam.value.set(0.62, 0.80, 1.0).multiplyScalar(on * 0.55);
    this.faces.forEach((f, i) => { const k = f.mesh.material.uniforms.uK.value as THREE.Vector4; k.x = f.tall ? 0.70 : 1.0; k.w = clamp01((t - (i === 0 ? LAND + 0.1 : i < 3 ? 0.5 + i * 0.35 : 0.6 + i * 0.2)) / 0.7); });
  }
  /** One move: behind the crowd, up over the heads, down to the winner; then it breathes. */
  private shoot(t: number) {
    const cam = this.camera, k = ease(clamp01((t - 0.15) / MOVE)), a = Math.max(0, t - MOVE) * 0.12, q = 1 - k;
    // cubic Bezier for the eye
    const B = (p0: number, p1: number, p2: number, p3: number) => q * q * q * p0 + 3 * q * q * k * p1 + 3 * q * k * k * p2 + k * k * k * p3; const drift = smoothstep(MOVE - 1, MOVE + 3, t);
    cam.position.set(B(-5.4, -5.2, -1.8, 0.12) + Math.sin(a) * 0.42 * drift, B(1.92, 3.9, 2.5, 1.34) + (1 - Math.cos(a * 0.8)) * 0.05 * drift, B(18.4, 16.0, 12.4, 11.5) + Math.sin(a * 0.7) * 0.14 * drift);
    cam.up.set(0, 1, 0); cam.lookAt(lerp(-0.6, 0.02, k), lerp(2.35, cam.position.y, smoothstep(0.35, 1, k)), 0); setLens(cam, lerp(25, 33.5, k), lerp(0, -0.006, k), lerp(0, -0.02, smoothstep(0.35, 1, k))); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  frameFx(fx: FrameFx) { fx.focus = this.focus; fx.speedFx = 0; fx.boost = 0; fx.dof.enabled = this.quality !== 'low'; const k = ease(clamp01(this.t / MOVE)); fx.dof.focusDistance = this.camera.position.distanceTo(this.focus) - lerp(0, 1.0, k); fx.dof.aperture = lerp(0.20, 0.0, k); }
  dispose() { for (const c of this.cars3) c.visual.dispose(); this.mirror?.dispose(); this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); } }); for (const f of this.faces) f.tex.dispose(); }
}
const PROBE = new THREE.Vector3(0, 2.0, 0.2);
