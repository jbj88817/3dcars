/** Plain stand-ins so the game always runs, even when a visual module is missing or fails to start. */
import * as THREE from 'three';
import type { CarLibrary, CarVisual, EnvContext, Livery, Look, Quality, RenderEngine, RoadStyle, RoadView, TrackEnvironment, TrackRuntime, VfxSystem } from '../core/types';
import { TrackFlag } from '../core/types';
import { FALLBACK_LIVERIES, FALLBACK_SPECS } from '../sim/fallbackSpecs';

export const DEFAULT_LOOK: Look = {
  sunDir: [0.45, 0.55, 0.35], sunColor: '#fff0d8', sunIntensity: 3.2, hemiSky: '#a9c8ea', hemiGround: '#6d6256', hemiIntensity: 0.9, envIntensity: 0.8, exposure: 1,
  fog: { color: '#b9cadb', density: 0.0009, heightFalloff: 0.01, baseY: 0, sunScatter: '#ffe2b8', sunScatterPower: 8, sunScatterStrength: 0.5, maxOpacity: 0.95 },
  bloom: { threshold: 1.1, knee: 0.5, strength: 0.35, radius: 0.6 },
  grade: { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1.05, contrast: 1.04, shadowTint: '#2a3a55', highlightTint: '#fff2dd', tintStrength: 0.12 },
  ssr: { strength: 0.3, maxRoughness: 0.5 }, ao: { strength: 0.8, radius: 2 }, godrays: 0.3, flare: 0.3, vignette: 0.25, grain: 0.02, weather: { kind: 'none', intensity: 0 },
};
export const DEFAULT_ROAD: RoadStyle = { kind: 'asphalt', base: '#3a3d43', line: '#f3f1ea', edge: '#ff8a3a', edgeEmissive: 1.5, kerbA: '#e9e4da', kerbB: '#d5482f', roughness: 0.75, wetness: 0, rail: 'barrier', railColor: '#cfd4da' };

export function fallbackEngine(canvas: HTMLCanvasElement, quality: Quality): RenderEngine {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene(), shared = { uTime: { value: 0 } } as Record<string, THREE.IUniform>;
  const sun = new THREE.DirectionalLight('#ffffff', 3), hemi = new THREE.HemisphereLight('#ffffff', '#777777', 1);
  scene.add(sun, hemi);
  const pm = new THREE.PMREMGenerator(renderer); let env: THREE.Texture = new THREE.Texture(), skyObj: THREE.Object3D | null = null, cube: THREE.WebGLCubeRenderTarget | null = null;
  const probe = new THREE.Scene();
  const refresh = () => { if (!skyObj) return; const parent = skyObj.parent; probe.add(skyObj); env = pm.fromScene(probe, 0, 1, 9000).texture; parent?.add(skyObj); scene.environment = env; };
  void cube;
  return {
    renderer, scene, shared, quality,
    setQuality(q) { this.quality = q; },
    resize(w, h, dpr) { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); },
    setLook(l) { sun.position.set(...l.sunDir).normalize().multiplyScalar(100); sun.color.set(l.sunColor); sun.intensity = l.sunIntensity; hemi.color.set(l.hemiSky); hemi.groundColor.set(l.hemiGround); hemi.intensity = l.hemiIntensity; renderer.toneMappingExposure = l.exposure; scene.fog = new THREE.FogExp2(l.fog.color, l.fog.density); },
    setSky(s) { if (skyObj) scene.remove(skyObj); skyObj = s; if (s) { scene.add(s); refresh(); } },
    updateReflections() { return env; },
    async warmup(camera) { await renderer.compileAsync(scene, camera); },
    render(camera, fx, _dt, time) { shared.uTime.value = time; renderer.domElement.style.filter = fx.fade > 0.001 ? `brightness(${1 - fx.fade})` : ''; if (skyObj) skyObj.position.copy(camera.position); renderer.render(scene, camera); },
    capture() { return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('capture failed'))), 'image/png')); },
    stats() { return { gpuMs: 0, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, scale: 1 }; },
  };
}

/** Road, walls, ramps, pads and islands as plain meshes. */
export function fallbackRoad(track: TrackRuntime, style: RoadStyle): RoadView {
  const group = new THREE.Group(), N = Math.round(track.length / 4), X = 16, pos: number[] = [], col: number[] = [], idx: number[] = [], p = new THREE.Vector3();
  const base = new THREE.Color(style.base), line = new THREE.Color(style.line), edge = new THREE.Color(style.edge), c = new THREE.Color();
  for (let i = 0; i <= N; i++) { const s = (i / N) * track.length, w = track.frameAt(s, track.makeFrame()).width; for (let j = 0; j <= X; j++) { const x = (j / X - 0.5) * w; track.toWorld(s, x, track.rampHeight(s - 0.01, x), p); pos.push(p.x, p.y, p.z); c.copy(j === 0 || j === X ? edge : j === X / 2 && i % 4 < 2 ? line : base); if (Math.abs(track.delta(s, track.startS)) < 3) c.copy(line); col.push(c.r, c.g, c.b); } }
  for (let i = 0; i < N; i++) { if (track.flagsAt((i + 0.5) * track.length / N) & TrackFlag.Gap) continue; for (let j = 0; j < X; j++) { const a = i * (X + 1) + j, b = a + X + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: style.roughness, side: THREE.DoubleSide })));
  // rails
  const rp: number[] = [], ri: number[] = [], f = track.makeFrame();
  for (const sd of [-1, 1]) { const b0 = rp.length / 3; for (let i = 0; i <= N; i++) { const s = (i / N) * track.length; track.frameAt(s, f); for (const h of [0, 0.9]) { track.toWorld(s, (sd * f.width) / 2, h, p); rp.push(p.x, p.y, p.z); } if (i < N && !(f.flags & (TrackFlag.Gap | TrackFlag.NoRail)) && f.curl * f.width < 6) { const a = b0 + i * 2; ri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setIndex(ri); rg.computeVertexNormals();
  group.add(new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: style.railColor, side: THREE.DoubleSide, roughness: 0.5 })));
  const slab = (s: number, x: number, w: number, l: number, h: number, color: string, e: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: e })); const up = new THREE.Vector3(), rt = new THREE.Vector3(); track.toWorld(s, x, h / 2 + 0.02, m.position, up, rt); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(rt, up, new THREE.Vector3().crossVectors(rt, up))); group.add(m); };
  for (const b of track.features.boosts) slab(b.s, b.x, b.w, b.len, 0.05, '#ffb020', 1.5);
  for (const is of track.features.islands) for (let s = is.s0 + 3; s < is.s1; s += 6) slab(s, is.x, is.w, 6.1, 1, '#d8d4cc', 0);
  return { group, update() {}, dispose() { group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); } };
}

export function fallbackCar(livery: Livery, size: [number, number, number]): CarVisual {
  const group = new THREE.Group(), body = new THREE.Group(), [w, h, l] = size;
  const paint = new THREE.MeshPhysicalMaterial({ color: livery.base, roughness: 0.35, metalness: 0.2, clearcoat: 1 }), dark = new THREE.MeshStandardMaterial({ color: '#0d0f12', roughness: 0.25 }), glow = new THREE.MeshBasicMaterial({ color: livery.glow });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, p: THREE.Object3D = body) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); p.add(q); return q; };
  add(new THREE.BoxGeometry(w * 0.9, h * 0.38, l * 0.96), paint, 0, h * 0.42, 0); add(new THREE.BoxGeometry(w * 0.62, h * 0.38, l * 0.42), dark, 0, h * 0.76, l * 0.06); add(new THREE.BoxGeometry(w * 0.8, 0.07, 0.06), glow, 0, h * 0.5, l * 0.485); add(new THREE.BoxGeometry(w * 0.95, 0.06, 0.4), paint, 0, h * 0.95, l * 0.43);
  const wheels: THREE.Mesh[] = [], wg = new THREE.CylinderGeometry(0.35, 0.35, 0.3, 20).rotateZ(Math.PI / 2);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) wheels.push(add(wg, dark, x * w * 0.44, 0.35, z * l * 0.31, group));
  group.add(body);
  const V = () => new THREE.Vector3(), a = { wheels: [V(), V(), V(), V()] as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3], exhausts: [V(), V()], tail: [V(), V()] as [THREE.Vector3, THREE.Vector3] };
  return {
    group, anchors: a,
    update(car) {
      group.position.copy(car.pos); group.quaternion.copy(car.quat); body.rotation.set(car.pitch, 0, -car.roll); body.position.y = car.heave;
      wheels.forEach((m, i) => { m.rotation.set(-car.wheelSpin, i < 2 ? -car.steerVis * 0.4 : 0, 0, 'YXZ'); });
      group.updateMatrixWorld(); wheels.forEach((m, i) => a.wheels[i].setFromMatrixPosition(m.matrixWorld).addScaledVector(group.up.set(0, 1, 0).applyQuaternion(car.quat), -0.34));
      a.exhausts[0].set(-0.4, 0.4, l / 2).applyMatrix4(group.matrixWorld); a.exhausts[1].set(0.4, 0.4, l / 2).applyMatrix4(group.matrixWorld); a.tail[0].set(-w * 0.4, h * 0.5, l / 2).applyMatrix4(group.matrixWorld); a.tail[1].set(w * 0.4, h * 0.5, l / 2).applyMatrix4(group.matrixWorld);
    },
    setLivery(q) { paint.color.set(q.base); glow.color.set(q.glow); }, setEnvMap() {}, setLod() {}, dispose() { paint.dispose(); dark.dispose(); glow.dispose(); },
  };
}

/** Wraps the real library; uses boxes where it has nothing (yet) or throws. */
export function safeCars(lib: CarLibrary): CarLibrary {
  const real = lib.specs.length > 0;
  return {
    specs: real ? lib.specs : FALLBACK_SPECS, liveries: lib.liveries.length ? lib.liveries : FALLBACK_LIVERIES,
    async load(p) { if (real) try { await lib.load(p); } catch (e) { console.warn('car models failed to load, using boxes:', e); } },
    create(id, liv, q) {
      if (real) try { return lib.create(id, liv, q); } catch (e) { console.warn(`car ${id}:`, (e as Error).message); }
      return fallbackCar(liv, (this.specs.find((s) => s.id === id) ?? this.specs[0]).size);
    },
  };
}

export const nullVfx = (): VfxSystem => ({ group: new THREE.Group(), bind() {}, update() {}, dispose() {} });

export function skyDome(top: string, horizon: string, ground: string, sunDir: [number, number, number], sun: string): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, name: 'fallback-sky',
    uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(horizon) }, c: { value: new THREE.Color(ground) }, d: { value: new THREE.Vector3(...sunDir).normalize() }, e: { value: new THREE.Color(sun) } },
    vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 a,b,c,d,e; varying vec3 v; void main(){ vec3 n = normalize(v); float h = n.y; vec3 k = h > 0.0 ? mix(b, a, pow(h, 0.5)) : mix(b, c, pow(min(1.0, -h * 5.0), 0.6)); float s = max(0.0, dot(n, d)); k += e * (pow(s, 900.0) * 14.0 + pow(s, 24.0) * 0.35); gl_FragColor = vec4(k, 1.0); }',
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 24), m); mesh.frustumCulled = false; mesh.renderOrder = -100; return mesh;
}

/** Neutral place for a layout that has no scenery yet: ground, sky, pillars under the road. */
export async function fallbackEnvironment(ctx: EnvContext): Promise<TrackEnvironment> {
  const group = new THREE.Group(), { track } = ctx, f = track.makeFrame(); let minY = Infinity;
  for (let s = 0; s < track.length; s += 10) minY = Math.min(minY, track.frameAt(s, f).pos.y);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(5000, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8f8a7d', roughness: 1 })); ground.position.y = minY - 6; group.add(ground);
  const pts: THREE.Vector3[] = []; for (let s = 0; s < track.length; s += 45) { track.frameAt(s, f); if (f.u.y > 0.8) pts.push(f.pos.clone()); }
  const pillars = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.3, 1, 10), new THREE.MeshStandardMaterial({ color: '#c9c4b8', roughness: 0.9 }), pts.length), m = new THREE.Matrix4();
  pts.forEach((p, i) => { const h = Math.max(0.5, p.y - minY + 5); m.makeScale(1, h, 1).setPosition(p.x, p.y - 0.8 - h / 2, p.z); pillars.setMatrixAt(i, m); }); group.add(pillars);
  const look = structuredClone(DEFAULT_LOOK), sky = skyDome('#3f78b8', '#cfdce6', '#8f8a7d', look.sunDir, '#ffe9c4'); ctx.progress(1);
  return { group, sky, look, road: DEFAULT_ROAD, update() {}, dispose() { ground.geometry.dispose(); pillars.dispose(); } };
}
