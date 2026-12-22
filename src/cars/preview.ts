/** Standalone turntable for the cars. Open /src/cars/preview.html; scripts drive it through window.__cars. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { CarVisual, Livery, VehicleState } from '../core/types';
import { carLibrary } from './index';

const canvas = document.querySelector('canvas')!, ui = document.querySelector('#ui')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.05, 400);

// ── environments ──
type EnvName = 'studio' | 'dusk' | 'night' | 'space' | 'zebra';
const pm = new THREE.PMREMGenerator(renderer);
function envScene(kind: EnvName): THREE.Scene {
  const s = new THREE.Scene(), box = (w: number, h: number, x: number, y: number, z: number, c: string, k: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); return m; };
  const dome = (top: string, mid: string, low: string, sun?: THREE.Vector3, sc = '#fff', extra = '') => {
    s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 64, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(mid) }, c: { value: new THREE.Color(low) }, d: { value: sun ?? new THREE.Vector3(0, -1, 0) }, e: { value: new THREE.Color(sc) } },
      vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform vec3 a,b,c,d,e; varying vec3 v; void main(){ vec3 n = normalize(v); float h = n.y; vec3 k = h > 0. ? mix(b, a, pow(h, .45)) : mix(b * .6, c, pow(min(1., -h * 4.), .5)); float s = max(0., dot(n, normalize(d))); k += e * (smoothstep(.9994, .9998, s) * 60. + pow(s, 60.) * .7 + pow(s, 8.) * .25); ${extra} gl_FragColor = vec4(k, 1.); }` })));
  };
  if (kind === 'studio') {
    dome('#0b0c0e', '#101215', '#050506');
    // softboxes with feathered edges: a long overhead, two edge lights, a cool rim behind and a warm kicker
    const soft = (w: number, h: number, x: number, y: number, z: number, c: string, k: number, roll = 0) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color(c).multiplyScalar(k) } },
        vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 c; varying vec2 v; void main(){ vec2 q = smoothstep(vec2(1.), vec2(.72), abs(v)); gl_FragColor = vec4(c * q.x * q.y, q.x * q.y); }' }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); m.rotateZ(roll); s.add(m);
    };
    soft(3.4, 15, 0, 9, 0, '#ffffff', 8); soft(15, 1.5, -10, 4.0, 1, '#e6efff', 10); soft(15, 1.5, 10, 4.0, 1, '#fff0de', 9);
    soft(12, 1.4, 0, 3.2, 13, '#ffffff', 5); soft(12, 1.6, 0, 4.2, -13, '#dfeaff', 6); soft(24, 2.2, -14, 0.7, 0, '#6f86a8', 0.8); soft(24, 2.2, 14, 0.7, 0, '#a88a6f', 0.8);
  } else if (kind === 'dusk') dome('#3c6ea6', '#f0b987', '#6b6157', new THREE.Vector3(-0.75, 0.28, -0.6), '#ffc27a');
  else if (kind === 'night') { dome('#05070c', '#141a26', '#060709'); const cols = ['#ff9a3c', '#3fe0c0', '#ff9a3c', '#e8ecff', '#ff4a3a', '#6fb0ff']; for (let i = 0; i < 22; i++) { const a = i * 2.39996, r = 18; box(1.2 + (i % 3), 2 + (i % 5) * 1.6, Math.cos(a) * r, 3 + (i % 4) * 2.4, Math.sin(a) * r, cols[i % cols.length], 3.5); } box(1.2, 30, 0, 11, 0, '#ffd9a8', 3); }
  else if (kind === 'space') dome('#020203', '#0a0908', '#241710', new THREE.Vector3(0.6, 0.5, 0.45), '#fff1d6');
  else dome('#000', '#000', '#000', undefined, '#fff', 'k = vec3(step(0., sin(n.y * 38.)));');
  return s;
}
const envs: Partial<Record<EnvName, THREE.Texture>> = {};
const getEnv = (k: EnvName) => (envs[k] ??= pm.fromScene(envScene(k), 0, 0.1, 100, { size: k === 'zebra' ? 1024 : 512 }).texture);

const sun = new THREE.DirectionalLight('#fff', 1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 40 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
const hemi = new THREE.HemisphereLight('#fff', '#333', 0.4); scene.add(sun, hemi);
const floorMat = new THREE.MeshStandardMaterial({ color: '#26282c', roughness: 0.42, metalness: 0 });
const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64).rotateX(-Math.PI / 2), floorMat); floor.receiveShadow = true; scene.add(floor);
const LOOKS: Record<EnvName, { bg: string; floor: string; rough: number; sun: [string, number, number, number, number]; hemi: number; exp: number; env: number }> = {
  studio: { bg: '#0c0d0f', floor: '#0b0c0d', rough: 0.34, sun: ['#ffffff', 1.0, 3, 9, 2], hemi: 0.05, exp: 0.95, env: 1 },
  dusk: { bg: '#c9a184', floor: '#6d675e', rough: 0.85, sun: ['#ffcf96', 4.2, -7.5, 4.6, -6], hemi: 0.35, exp: 0.62, env: 0.8 },
  night: { bg: '#0b0e14', floor: '#15171b', rough: 0.22, sun: ['#ffc58a', 0.7, 2, 9, 2], hemi: 0.12, exp: 1.15, env: 1 },
  space: { bg: '#050506', floor: '#1b1a1c', rough: 0.35, sun: ['#fff0d2', 5, 6, 5, 4.5], hemi: 0.1, exp: 0.9, env: 1 },
  zebra: { bg: '#30343a', floor: '#30343a', rough: 0.9, sun: ['#fff', 0, 0, 5, 0], hemi: 0, exp: 1, env: 1 },
};

// ── a state that behaves like the sim's ──
export function fakeState(livery: Livery): VehicleState {
  return { info: { id: 0, name: '', code: '', isPlayer: true, carId: '', livery }, s: 0, x: 0, h: 0, yaw: 0, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), vel: new THREE.Vector3(), speed: 0, slip: 0, topSpeed: 90,
    input: { throttle: 0, brake: 0, steer: 0, drift: false, item: false, lookBack: false, respawn: false }, steerVis: 0, roll: 0, pitch: 0, heave: 0, wheelSpin: 0, grounded: true, airTime: 0, gravLock: 0, drift: 0, driftCharge: 0, boostTime: 0, boostKind: null, boostVis: 0,
    slipstream: 0, trick: 0, shieldTime: 0, stunTime: 0, empTime: 0, cometTime: 0, respawnTime: 0, item: null, itemCount: 0, itemRoll: 0, photons: 0, lap: 1, progress: 0, rank: 1, lapTimes: [], finished: false, finishTime: 0, wrongWay: false, threat: 0 };
}
export interface Shot {
  car?: string; livery?: string; env?: EnvName; az?: number; el?: number; dist?: number; fov?: number; ty?: number; tz?: number; tx?: number; lod?: 0 | 1 | 2; t?: number;
  state?: Partial<Omit<VehicleState, 'input' | 'info'>>; input?: Partial<VehicleState['input']>; pose?: { x: number; z: number; yaw: number; h?: number; car: string; livery: string }[]; black?: boolean; fog?: boolean; bloom?: number; settle?: number;
}
const cars = new Map<string, { v: CarVisual; st: VehicleState }>();
function get(slot: string, car: string, livery: string) {
  const key = slot + car, l = carLibrary.liveries.find((x) => x.id === livery) ?? carLibrary.liveries[0]; let e = cars.get(key);
  if (!e) { e = { v: carLibrary.create(car, l, 'high'), st: fakeState(l) }; cars.set(key, e); e.v.group.userData.pool = 1; scene.add(e.v.group); }
  if ((e as { l?: string }).l !== l.id) { e.v.setLivery(l); (e as { l?: string }).l = l.id; }
  return e;
}
const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, target); const rp = new RenderPass(scene, camera), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.22, 0.5, 1.6);
composer.addPass(rp); composer.addPass(bloom); composer.addPass(new OutputPass());
let W = 0, H = 0;
function size(w: number, h: number) { if (w === W && h === H) return; W = w; H = h; renderer.setPixelRatio(1); renderer.setSize(w, h, false); canvas.style.width = `${w}px`; composer.setPixelRatio(1); composer.setSize(w, h); }
const black = new THREE.MeshBasicMaterial({ color: '#000' }); const DEG = Math.PI / 180;

function place(o: Shot) {
  const env = o.env ?? 'studio', L = LOOKS[env], tex = getEnv(env);
  scene.background = new THREE.Color(o.black ? '#fff' : L.bg); scene.fog = o.black || o.fog === false || env === 'zebra' ? null : new THREE.Fog(L.bg, env === 'studio' || env === 'night' ? 9 : 14, env === 'studio' || env === 'night' ? 24 : 42); scene.overrideMaterial = null;
  scene.environment = tex; scene.environmentIntensity = L.env; floor.visible = !o.black && env !== 'zebra'; floorMat.color.set(L.floor); floorMat.roughness = L.rough;
  sun.color.set(L.sun[0]); sun.intensity = L.sun[1]; sun.position.set(L.sun[2], L.sun[3], L.sun[4]); hemi.intensity = L.hemi; renderer.toneMappingExposure = L.exp; bloom.strength = o.black ? 0 : o.bloom ?? 0.22;
  for (const e of cars.values()) e.v.group.visible = false;
  const list = o.pose ?? [{ x: 0, z: 0, yaw: 0, car: o.car ?? 'aurelle', livery: o.livery ?? 'signal' }];
  list.forEach((p, i) => {
    const e = get(String(i), p.car, p.livery); e.v.group.visible = true; e.v.setLod(o.lod ?? 0); e.v.setEnvMap(tex, L.env);
    const st = e.st, base = fakeState(st.info.livery); Object.assign(st, base, { info: st.info, input: Object.assign(st.input, base.input, o.input), pos: st.pos, quat: st.quat }, o.state); st.h = p.h ?? st.h;
    st.pos.set(p.x, st.h, p.z); st.quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw * DEG);
    const T = o.t ?? 3, n = o.settle ?? 90; for (let k = 0; k < n; k++) e.v.update(st, 1 / 60, T - (n - k) / 60);
    e.v.group.traverse((m) => { const q = m as THREE.Mesh; if (!q.isMesh) return; q.userData.keep ??= q.material; q.material = o.black ? black : q.userData.keep; if (o.black && /pool|flame/.test(q.name)) q.visible = false; });
  });
  const az = (o.az ?? 212) * DEG, el = (o.el ?? 12) * DEG, d = o.dist ?? 7, tx = o.tx ?? 0, ty = o.ty ?? 0.5, tz = o.tz ?? 0;
  camera.fov = o.fov ?? 30; camera.position.set(tx + Math.sin(az) * Math.cos(el) * d, ty + Math.sin(el) * d, tz - Math.cos(az) * Math.cos(el) * d); camera.lookAt(tx, ty, tz); camera.updateProjectionMatrix();
}
const sheet = document.createElement('canvas'), g2 = sheet.getContext('2d')!;
const api = {
  ready: false, lib: carLibrary, renderer, scene, camera, cars,
  /** Renders a grid of shots into one PNG data URL. */
  shot(list: Shot[], cols = 2, w = 960, h = 540) {
    sheet.width = w * cols; sheet.height = h * Math.ceil(list.length / cols); size(w, h); camera.aspect = w / h; const info: { calls: number; tris: number }[] = [];
    list.forEach((o, i) => { place(o); renderer.info.autoReset = false; renderer.info.reset(); composer.render(0); info.push({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }); g2.drawImage(canvas, (i % cols) * w, Math.floor(i / cols) * h); });
    return { url: sheet.toDataURL('image/png'), info };
  },
};
(window as unknown as { __cars: typeof api }).__cars = api;
await carLibrary.load();
api.ready = true;

// ── interactive mode ──
if (!location.search.includes('shot')) {
  const o: Shot = { car: 'aurelle', livery: 'signal', env: 'studio' }, st = { grav: false, boost: false, brake: false, drift: false, drive: false }; let az = 215, el = 14, dist = 7;
  const sel = (vals: string[], fn: (v: string) => void) => { const s = document.createElement('select'); for (const v of vals) s.add(new Option(v)); s.onchange = () => fn(s.value); ui.append(s); };
  sel(carLibrary.specs.map((s) => s.id), (v) => (o.car = v)); sel(carLibrary.liveries.map((l) => l.id), (v) => (o.livery = v)); sel(['studio', 'dusk', 'night', 'space', 'zebra'], (v) => (o.env = v as EnvName));
  for (const k of Object.keys(st) as (keyof typeof st)[]) { const b = document.createElement('button'); b.textContent = k; b.onclick = () => { st[k] = !st[k]; b.style.color = st[k] ? '#ffb42e' : ''; }; ui.append(b); }
  canvas.onpointermove = (e) => { if (e.buttons) { az -= e.movementX * 0.35; el = Math.max(-8, Math.min(85, el + e.movementY * 0.25)); } }; canvas.onwheel = (e) => { dist = Math.max(2, Math.min(20, dist * (1 + e.deltaY * 0.001))); };
  const s = fakeState(carLibrary.liveries[0]); let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; size(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight;
    s.gravLock = Math.max(0, Math.min(1, s.gravLock + (st.grav ? dt : -dt) / 0.6)); s.boostVis += ((st.boost ? 1 : 0) - s.boostVis) * 0.1; s.speed = st.drive || st.boost ? 70 : 0; s.wheelSpin += (s.speed / 0.36) * dt; s.drift = st.drift ? 1 : 0; s.driftCharge = st.drift ? (s.driftCharge + dt) % 3.9 : 0; s.steerVis = st.drift ? 0.8 : Math.sin(now / 900) * 0.3;
    place({ ...o, az, el, dist, fov: 32, settle: 0 }); const e = get('0', o.car!, o.livery!); Object.assign(e.st, s, { info: e.st.info, input: { ...s.input, brake: st.brake ? 1 : 0, throttle: st.drive ? 1 : 0 }, pos: e.st.pos, quat: e.st.quat }); if (st.brake) e.st.speed = 60; e.v.update(e.st, dt, now / 1000); composer.render(dt);
  });
}
