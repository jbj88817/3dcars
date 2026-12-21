// STUB: owned by the render agent. Keep these export names and signatures.
import type * as THREE from 'three';
import type { Quality, RenderEngine, RoadStyle, RoadView, TrackRuntime, VfxSystem } from '../core/types';
export function createRenderEngine(_canvas: HTMLCanvasElement, _quality: Quality): RenderEngine { throw new Error('render stub'); }
export function createRoad(_track: TrackRuntime, _style: RoadStyle, _engine: RenderEngine): RoadView { throw new Error('render stub'); }
export function createVfx(_engine: RenderEngine): VfxSystem { throw new Error('render stub'); }
export type { THREE };
