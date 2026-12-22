/** SHINKAI-9: the environment. plan.ts places the kit, city.ts shades it, light.ts lights it, field.ts decides what is drawn. */
import * as THREE from 'three';
import { assetImage } from '../../core/assets';
import type { EnvContext, TrackEnvironment, TrackModule } from '../../core/types';
import { cityMaterial } from './city';
import { Field, readKit } from './field';
import { glows, shafts, steam, trafficLights } from './fx';
import { def } from './layout';
import { Holograms } from './holo';
import { LightGrid } from './light';
import { look, moods, road } from './look';
import { Movers } from './movers';
import { roadLight } from './overlay';
import { Path, rng } from './path';
import { C, plan } from './plan';
import { createSky } from './sky';

/** Trains on the track beside the expressway: metres per second, how many on the line, cars each. */
/** Speed of the koi on their wheel, metres per second. */
const WHEEL = 15;
const TRAIN = { v: 62, n: 4, cars: 13 };
const SMALL = new Set(['person0', 'person1', 'person2', 'person3', 'clutter0', 'clutter1', 'scooter', 'hydro', 'marshal', 'wall_lamp', 'stall0', 'stall1']);
/** Where a piece switches to simpler levels and where it ends, metres. */
function lodFor(name: string, r: number) {
  if (name.startsWith('mega')) return { d1: 1e5, d2: 1e5, far: 1e5 };
  if (name.startsWith('tower')) return { d1: 110, d2: 330, far: 2600 };
  if (SMALL.has(name)) return { d1: 20, d2: 45, far: name.startsWith('person') ? 120 : 150 };
  if (name === 'gate' || name === 'shrine' || name === 'portal' || name === 'colossal_lantern' || name === 'gantry') return { d1: 130, d2: 320, far: 1500 };
  if (name === 'box' || name === 'ledge') return { d1: 1e4, d2: 1e5, far: 2200 };
  if (name === 'parapet') return { d1: 26, d2: 90, far: 420 };
  if (name === 'crowd') return { d1: 1e4, d2: 1e5, far: 170 };
  if (name.startsWith('tree')) return { d1: 45, d2: 110, far: 420 };
  if (name.startsWith('lantern') || name.startsWith('cables')) return { d1: 45, d2: 120, far: 420 };
  if (name.startsWith('sign') || name.startsWith('screen')) return { d1: 1e4, d2: 1e5, far: 620 };
  if (name === 'viaduct' || name === 'viaduct_deck' || name === 'tunnel') return { d1: 60, d2: 160, far: 1300 };
  if (r > 5) return { d1: 34, d2: 105, far: 900 };                       // facades, shops, bridges
  return { d1: 40, d2: 110, far: 500 };
}

/** The box the baked light covers: the lap and what stands beside it. */
function bounds(path: Path): [THREE.Vector3, THREE.Vector3] { const a = new THREE.Vector3(1e9, 26, 1e9), b = new THREE.Vector3(-1e9, 156, -1e9); for (let s = 0; s < path.L; s += 10) { const p = path.at(s); a.x = Math.min(a.x, p.x - 100); a.z = Math.min(a.z, p.z - 100); b.x = Math.max(b.x, p.x + 100); b.z = Math.max(b.z, p.z + 100); } return [a, b]; }

async function build(ctx: EnvContext): Promise<TrackEnvironment> {
  const { track, shared, quality } = ctx, low = quality === 'low', density = low ? 0.35 : quality === 'medium' ? 0.7 : 1, detail = low ? 0.55 : quality === 'medium' ? 0.8 : quality === 'ultra' ? 1.3 : 1;
  const tex = (n: string) => assetImage(`shinkai/${n}`).then((u) => new THREE.TextureLoader().loadAsync(u)).then((t) => { t.colorSpace = THREE.NoColorSpace; t.anisotropy = low ? 1 : 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; });
  const files = Promise.all([ctx.loadModel('shinkai/kit.glb'), ctx.loadModel('shinkai/dancer.glb'), tex('signs.webp'), tex('rooms.webp')]);
  const group = new THREE.Group(); group.name = 'shinkai'; const t0 = performance.now();
  const path = new Path(track), light = new LightGrid(...bounds(path)); ctx.progress(0.1);
  const [root, dancer, signs, rooms] = await files; ctx.progress(0.45); const kit = readKit(root), t1 = performance.now();

  const flash = { value: 0 }, flashDir = { value: new THREE.Vector2(0, -1) }, start = { value: 0 };
  const plazaU = { value: new THREE.Vector4() }, holoU = { value: new THREE.Vector4(0, -1e4, 0, 1) };
  const vol = light.uniforms, cityU = (inst: THREE.IUniform) => ({ uInst: inst, uSigns: { value: signs }, uRooms: { value: rooms }, uFlash: flash, uStart: start, uPlaza: plazaU, uHolo: holoU, agNoiseTex: shared.agNoiseTex, agRipple: shared.agRipple, agEnv: shared.agEnv, agEnvLod: shared.agEnvLod, ...vol });
  const mats: THREE.Material[] = [], keep = <T extends THREE.Material>(m: T) => { mats.push(m); return m; };
  const instTex: THREE.IUniform = { value: null }, mCity = keep(cityMaterial(cityU(instTex))), mLeaf = keep(cityMaterial(cityU(instTex), { double: true })), mFlat = keep(cityMaterial(cityU({ value: null }), { flat: true }));
  const field = new Field(kit, (n) => (n.startsWith('tree') || n === 'stand' ? mLeaf : mCity), lodFor), P = plan(path, field, light, density); ctx.progress(0.7); const t2 = performance.now();
  field.finish(); instTex.value = field.tex.value; light.finish(); light.free(); const t3 = performance.now(); group.add(field.group); ctx.progress(0.8);
  for (const s of P.sheets) { const m = new THREE.Mesh(s.build(), mFlat); m.layers.set(1); m.matrixAutoUpdate = false; m.name = 'pavement'; group.add(m); }

  // trains and flying cars
  const r = rng(5), movers = new Movers(kit), moveTex: THREE.IUniform = { value: null }, mMove = keep(cityMaterial(cityU(moveTex), { move: true }));
  P.rail.forEach((l, k) => { for (const dir of [1, -1]) { const ox = -l.dz * 2.1 * dir, oz = l.dx * 2.1 * dir, x = l.x + ox + (dir < 0 ? l.dx * l.len : 0), z = l.z + oz + (dir < 0 ? l.dz * l.len : 0), v = k ? 24 : dir > 0 ? TRAIN.v : 38, n = k ? 1 : dir > 0 ? TRAIN.n : 3, cars = k ? 6 : dir > 0 ? TRAIN.cars : 8; for (let q = 0; q < n; q++) for (let c = 0; c < cars; c++) movers.add(c === cars - 1 ? 'train_nose' : 'train', x, l.y, z, l.dx * dir, l.dz * dir, l.len, (q * l.len) / n + c * 19.9 + (dir < 0 ? 210 : 0), v, 10 + q * 40 + c * 7); } });
  const lane = (x: number, y: number, z: number, dx: number, dz: number, len: number, n: number, speed: number, spread: number) => { const l = Math.hypot(dx, dz); dx /= l; dz /= l; for (let i = 0; i < n; i++) { const c = r() < 0.5 ? C.ivory : r() < 0.6 ? C.steel : C.orange; movers.add(`skiff${Math.floor(r() * 3)}`, x + (r() - 0.5) * spread, y + (r() - 0.5) * spread * 0.4, z + (r() - 0.5) * spread, dx, dz, len, (i + r() * 0.6) * (len / n), speed, r() * 255, [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 1], 0.4); } };
  { const a = path.at(path.m('exp', -100)), b = path.at(path.m('sweepIn')), dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) + 700, ux = dx / Math.hypot(dx, dz), uz = dz / Math.hypot(dx, dz), k = low ? 0.4 : 1;
    for (const [o, h, d, n] of [[46, 14, 1, 14], [58, 24, -1, 16], [-58, 20, 1, 14], [-72, 34, -1, 12], [30, -16, 1, 9]] as const) lane(a.x - uz * o - (d > 0 ? ux : -ux * ((L - 350) / 350)) * 350, a.y + h, a.z + ux * o - (d > 0 ? uz : -uz * ((L - 350) / 350)) * 350, ux * d, uz * d, L, Math.round(n * k), 42, 9);
    const w = path.at(path.m('roof', 60)), e = path.at(path.m('drop.lip')); for (const [x, y, z, tx, tz, n] of [[w.x + 150, w.y + 18, w.z - 200, e.x + 190, e.z + 260, 20], [e.x - 170, w.y + 26, e.z + 260, w.x - 190, w.z - 200, 18], [w.x - 500, w.y + 34, -560, w.x + 900, -420, 18], [w.x + 900, w.y + 44, -300, w.x - 500, -470, 16]] as const) lane(x, y, z, tx - x, tz - z, Math.hypot(tx - x, tz - z), Math.round(n * k), 46, 12);
    const p = P.plaza; for (const [x, y, z, tx, tz, n] of [[p.x - 420, p.y + 66, p.z - 60, p.x + 420, p.z + 40, 11], [p.x + 40, p.y + 82, p.z - 420, p.x - 30, p.z + 420, 10], [900, 118, -1420, 420, -760, 13], [380, 132, -760, 860, -1440, 12]] as const) lane(x, y, z, tx - x, tz - z, Math.hypot(tx - x, tz - z), Math.round(n * k), 38, 10);
    const mk = path.at(path.m('market', 20)), sh = path.at(path.m('shrineIn')); lane(mk.x - 6, mk.y + 58, mk.z + 260, sh.x - mk.x, sh.z - mk.z - 260, 1100, Math.round(12 * k), 36, 8); const cn = path.at(path.m('canyon2')), un = path.at(path.m('under')); lane(cn.x, cn.y + 64, cn.z - 200, un.x - cn.x, un.z - cn.z + 200, 640, Math.round(9 * k), 34, 8); lane(16, 112, 560, -20, -1500, 1500, Math.round(18 * k), 40, 12); }
  movers.finish(mMove, (n) => (n.startsWith('train') || low ? 0 : 1)); moveTex.value = movers.tex.value; group.add(movers.group);

  const lanes: Parameters<typeof trafficLights>[0] = []; { const q = rng(9); for (let i = 0; i < (low ? 8 : 26); i++) { const a = q() * 6.283, d = 300 + q() * 900, x = 520 + Math.sin(a) * d, z = -560 + Math.cos(a) * d, t = a + 1.57 + (q() - 0.5) * 0.9, len = 1400 + q() * 900; lanes.push({ x: x - Math.sin(t) * len / 2, y: 70 + q() * 190, z: z - Math.cos(t) * len / 2, dx: Math.sin(t), dy: 0, dz: Math.cos(t), len, speed: 34 + q() * 20, n: 46 + Math.floor(q() * 40), spread: 14 }); } }
  const soft = { agNoiseTex: shared.agNoiseTex, agSceneDepth: shared.agSceneDepth, agProjZ: shared.agProjZ, ...vol };
  const l0 = P.rail[0], W = P.wheel, M = P.moon, discU = { uRail: { value: new THREE.Vector4(l0.x - l0.dz * 2.1, l0.y, l0.z + l0.dx * 2.1, l0.len / TRAIN.n) }, uRailV: { value: new THREE.Vector4(l0.dx, l0.dz, TRAIN.v, TRAIN.cars * 19.9) }, uWheel: { value: new THREE.Vector4(W.x, W.y, W.z, W.r) }, uWheelN: { value: new THREE.Vector4(W.ax, 0, W.az, WHEEL / W.r) }, uMoon: { value: new THREE.Vector4(M.x, M.y, M.z, M.r) }, uMoonN: { value: new THREE.Vector4(M.ax, 0, M.az, 0) } };
  const fx = [steam(P.steam, low ? 2 : 4, soft), shafts(P.shafts, soft), glows(P.glows, soft), trafficLights(lanes), roadLight(track, { agNoiseTex: shared.agNoiseTex, agRipple: shared.agRipple, uTun: { value: path.m('under', -27) }, uHolo: holoU, ...discU, ...vol }, [path.m('under', -34), path.m('underX', 6)], [path.m('exp', 30), path.m('sweepIn', 20)])]; for (const f of fx) { group.add(f); mats.push(f.material as THREE.Material); }

  // holograms
  const q = P.plaza, stage = new THREE.Vector3(P.stage.x, P.stage.y + 1.2, P.stage.z), dance = 68; plazaU.value.set(q.x, q.y, q.z, q.r); holoU.value.set(stage.x, stage.y, stage.z, 128); P.proxy.quad(stage.x, stage.y + 64, stage.z, 0.7, 0.7, 40, 124, C.jade, 0.5); P.proxy.quad(stage.x, stage.y + 64, stage.z, -0.7, 0.7, 40, 124, C.jade, 0.5);
  let body: THREE.BufferGeometry | null = null; dancer.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) body = m.geometry; });
  const holo = new Holograms(body!, stage, dance, shared.agNoiseTex, [q.x, q.y + 34, q.z, 118, 118, 7, 0.4, 13, 26, q.x, q.y + 46, q.z, 132, 132, 6, 2.6, 13, 19, q.x, q.y + 28, q.z, 100, 104, 5, 4.4, 13, 21, 700, 152, -640, 210, 150, 14, 1.0, -15, 44, 60, 108, -300, 70, 190, 9, 2.0, 12, 24], { wheel: { at: new THREE.Vector3(W.x, W.y, W.z), axis: new THREE.Vector3(W.ax, 0, W.az), r: W.r, len: 70, speed: WHEEL, n: 2 }, moon: { at: new THREE.Vector3(M.x, M.y, M.z), axis: new THREE.Vector3(M.ax, 0, M.az), r: M.r }, lotus: new THREE.Vector4(q.x, q.y + 3, q.z, 82) }); group.add(holo.group); mats.push(...holo.mats); holo.update(0);

  const proxy = new THREE.Mesh(P.proxy.build(), keep(new THREE.ShaderMaterial({ name: 'shinkaiProxy', vertexColors: true, side: THREE.DoubleSide, vertexShader: 'varying vec3 vK; void main() { vK = color; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 vK; void main() { gl_FragColor = vec4(vK, 0.0); }' }))); proxy.layers.set(2); proxy.frustumCulled = false; proxy.matrixAutoUpdate = false; group.add(proxy);
  const sky = createSky(shared, flash, flashDir); mats.push(sky.material as THREE.Material); ctx.progress(1);
  const t4 = performance.now(), dbg = { field, plan: P, ms: { path: Math.round(t1 - t0), plan: Math.round(t2 - t1), finish: Math.round(t3 - t2), rest: Math.round(t4 - t3) }, lights: light.lights }; if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__shinkai = dbg;

  const mood = moods(path);
  return {
    group, sky, look, road, lookAt: mood,
    update(_dt, time, camera, race) {
      field.cull(camera, detail); holo.update(time);
      const k = Math.floor(time / 23), h = Math.abs(Math.sin(k * 91.7)), t = time - k * 23 - 4 - h * 12, p = (x: number) => (x < 0 ? 0 : (1 - Math.exp(-x * 13)) * Math.exp(-x * 3.4)); flash.value = 1.25 * (p(t) + 0.55 * p(t - 0.55)); flashDir.value.set(Math.sin(k * 2.4), Math.cos(k * 2.4));
      start.value = race?.phase === 'countdown' ? Math.max(0, Math.min(5, 5 + Math.floor(race.time * 1.6))) : race?.phase === 'racing' && race.time < 4 ? -1 : 0;
    },
    dispose() { field.dispose(); movers.dispose(); light.uniforms.uVol.value?.dispose(); signs.dispose(); rooms.dispose(); for (const m of mats) m.dispose(); group.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g && o.name !== '') g.dispose(); }); (sky.geometry as THREE.BufferGeometry).dispose(); },
  };
}
export const module: TrackModule = { def, build };
