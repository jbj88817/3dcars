/**
 * Loads the visual, UI and audio modules one by one. Each may fail on its own (missing file, exception on import):
 * the game then runs with a plain stand-in instead of a blank page.
 */
import type { AudioEngine, CarLibrary, GameUI } from '../core/types';
import type * as RenderModule from '../render/index';
import { nullVfx } from './fallback';

export interface Modules {
  render: Pick<typeof RenderModule, 'createRenderEngine' | 'createRoad' | 'createVfx' | 'makeHologram'>;
  cars: CarLibrary;
  createAudio: () => AudioEngine;
  createUI: (root: HTMLElement, app: never) => GameUI;
}

const stop = (what: string) => () => { throw new Error(`${what} module is not available`); };
const silent: AudioEngine = { async unlock() {}, bind() {}, setRace() {}, music() {}, setIntensity() {}, setVolumes() {}, setPaused() {}, update() {} };

/** Sound must never stop the game: exceptions and rejections from the audio module are logged (once per message) and dropped. */
function guarded(a: AudioEngine): AudioEngine {
  const seen = new Set<string>(), report = (e: unknown) => { const m = String((e as Error)?.message ?? e); if (!seen.has(m)) { seen.add(m); console.error('audio:', e); } };
  return new Proxy(a, { get(t, k) { const f = Reflect.get(t, k, t) as unknown; if (typeof f !== 'function') return f; return (...args: unknown[]) => { try { const r = f.apply(t, args); if (r instanceof Promise) return r.catch(report); return r; } catch (e) { report(e); } }; } });
}

export async function loadModules(plain = false): Promise<Modules> {
  const get = async <T, R>(name: string, p: Promise<T>, pick: (m: T) => R, alt: R): Promise<R> => { try { return pick(await p); } catch (e) { console.warn(`${name} module failed to load:`, (e as Error).message); return alt; } };
  const [render, cars, createAudio, createUI] = await Promise.all([
    get('render', plain ? Promise.reject(new Error('plain=1')) : import('../render/index'), (m) => ({ createRenderEngine: m.createRenderEngine, createRoad: m.createRoad, createVfx: m.createVfx, makeHologram: m.makeHologram }), { createRenderEngine: stop('render'), createRoad: stop('render'), createVfx: nullVfx, makeHologram: stop('render') } as unknown as Modules['render']),
    get('cars', import('../cars/index'), (m) => m.carLibrary, { specs: [], liveries: [], async load() {}, create: stop('cars') } as CarLibrary),
    get('audio', import('../audio/index'), (m) => () => { try { return guarded(m.createAudio()); } catch (e) { console.error('audio:', e); return silent; } }, () => silent),
    get('ui', import('../ui/index'), (m) => m.createUI as unknown as Modules['createUI'], (() => ({ show() {}, update() {}, nav() {} })) as Modules['createUI']),
  ]);
  return { render, cars, createAudio, createUI };
}
