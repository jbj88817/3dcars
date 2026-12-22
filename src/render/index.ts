/** Rendering: pipeline, road and effects. See docs/RENDERING.md. */
import type { Quality, RenderEngine, RoadStyle, RoadView, TrackRuntime, VfxSystem } from '../core/types';
import { Engine } from './engine';
import { Road } from './road';
import { Vfx } from './vfx';

export function createRenderEngine(canvas: HTMLCanvasElement, quality: Quality): RenderEngine { return new Engine(canvas, quality); }
export function createRoad(track: TrackRuntime, style: RoadStyle, engine: RenderEngine): RoadView { return new Road(track, style, engine as Engine); }
export function createVfx(engine: RenderEngine): VfxSystem { return new Vfx(engine as Engine); }
export { Engine } from './engine';
export { FILTERS } from './glsl/grade';
export { DEFAULT_LOOK } from './look';
export { createHologramMaterial, makeHologram, TIER as DRIFT_TIER_COLORS } from './vfx';
export { PREMULT } from './vfx/pools';
