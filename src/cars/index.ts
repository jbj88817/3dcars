/**
 * Cars: four modelled hypercars, their liveries and the runtime that drives them from VehicleState.
 *
 * Notes for the other modules
 *  - `update()` writes group.position/quaternion from the state; add `visual.group` straight to the scene.
 *  - Opaque materials define `AG_GLOSS 0.0`, so they write 0 into the SSR reflectivity channel. Transparent ones
 *    (glass, flame, light pool) keep the destination alpha.
 *  - Meshes are named car-paint / car-tech / car-glass / car-flame / car-pool. `car-pool` is the underglow plus contact
 *    shadow quad on the road; hide it if the road shader already draws its own.
 */
import type { CarLibrary } from '../core/types';
import { loadDecalFonts } from './decals';
import { liveries } from './liveries';
import { loadModel, type CarModel } from './model';
import { specs } from './specs';
import { createVisual } from './visual';

const models = new Map<string, CarModel>();
let loading: Promise<void> | null = null;

export const carLibrary: CarLibrary = {
  specs, liveries,
  load(progress) {
    return loading ??= (async () => {
      const p = specs.map(() => 0), tell = () => progress?.(p.reduce((a, b) => a + b, 0) / p.length);
      await Promise.all([loadDecalFonts(), ...specs.map(async (s, i) => {
        // one broken file must not take the others down; create() throws for the missing car and the app has a stand-in
        try { models.set(s.id, await loadModel(s.id, (v) => { p[i] = v * 0.95; tell(); })); } catch (e) { console.warn(`car ${s.id}:`, e); }
        p[i] = 1; tell();
      })]);
      if (!models.size) throw new Error('no car models could be loaded');
    })().catch((e) => { loading = null; throw e; });
  },
  create(carId, livery, quality) {
    const spec = specs.find((s) => s.id === carId) ?? specs[0], model = models.get(spec.id);
    if (!model) throw new Error(`car ${spec.id} is not loaded`);
    return createVisual(model, spec, livery, quality);
  },
};
