/** Small things every set needs. No static import of src/render here: the app must still start when that module is missing. */
import * as THREE from 'three';
import type { CarLibrary, CarVisual, FrameFx, Livery, Look, Quality, RenderEngine } from '../../core/types';
import { FALLBACK_SPECS } from '../../sim/fallbackSpecs';
import { createCar, type Car } from '../../sim/vehicle';

/** Premultiplied output: rgb = light, a = how much of the background is hidden. Same as PREMULT in src/render. */
export const PREMULT = {
  transparent: true, depthWrite: false, depthTest: true, toneMapped: false, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
} as const satisfies THREE.ShaderMaterialParameters;

/** What the app needs from a set. */
export interface StageSet {
  readonly group: THREE.Group; readonly look: Look; readonly sky: THREE.Object3D; readonly camera: THREE.PerspectiveCamera; readonly focus: THREE.Vector3; readonly loaded: boolean;
  update(dt: number, time: number): void; frameFx(fx: FrameFx): void; resume(): void; dispose(): void;
}
export interface ShowCar { visual: CarVisual; state: Car; carId: string; livery: Livery }

export function spawnCar(lib: CarLibrary, carId: string, livery: Livery, quality: Quality, lod: 0 | 1 = 0): ShowCar {
  const spec = lib.specs.find((s) => s.id === carId) ?? lib.specs[0] ?? FALLBACK_SPECS[0], visual = lib.create(spec.id, livery, quality);
  const state = createCar({ id: 0, name: '', code: '', isPlayer: true, carId: spec.id, livery }, spec, 'pro'); visual.setLod(lod); return { visual, state, carId, livery };
}
/** The real engine keeps a list of moving bodies (contact shadows, motion vectors); the stand-in does not have it. */
export function trackMovers(engine: RenderEngine, list: { object: THREE.Object3D; size: [number, number, number] }[]) { (engine as unknown as { setMovers?: (l: typeof list) => void }).setMovers?.(list); }
export interface FxLight { pos: THREE.Vector3; color: THREE.Color; radius: number; intensity: number }
/** The engine's pool of small lights. Effects of a race may have left some burning. */
export const fxLights = (engine: RenderEngine): FxLight[] => (engine as unknown as { fxLights?: FxLight[] }).fxLights ?? [];
/** False for the plain stand-in renderer, which knows nothing of the shader chunks the sets are written with. */
export const isRealEngine = (engine: RenderEngine) => 'agEnv' in engine.shared;

/** Lens shift in fractions of the picture: verticals stay vertical while the subject moves off centre. Keeps the horizontal field on narrow windows. */
export function setLens(cam: THREE.PerspectiveCamera, fov: number, sx: number, sy: number, minAspect = 1.7) {
  const k = Math.max(1, minAspect / cam.aspect); cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * k)); shiftLens(cam, sx, sy);
}
/** Moves the picture by fractions of its size: positive sx = subject further left, positive sy = subject further up. Keeps the aspect ratio, which `setViewOffset` overwrites with fullWidth / fullHeight. */
export function shiftLens(cam: THREE.PerspectiveCamera, sx: number, sy: number) { const w = cam.aspect; cam.setViewOffset(w, 1, sx * w, sy, w, 1); }
/** Critically damped spring step. */
export function spring(x: number, v: number, target: number, smooth: number, dt: number): [number, number] {
  const w = 2 / smooth, k = w * dt, e = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k), c = x - target, t = (v + w * c) * dt; return [target + (c + t) * e, (v - w * t) * e];
}
export const ease = (x: number) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * x * (x * (x * 6 - 15) + 10); };
export const col = (hex: string, k: number, out = new THREE.Vector3()) => { const c = new THREE.Color(hex); return out.set(c.r * k, c.g * k, c.b * k); };
