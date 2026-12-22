/**
 * MERIDIAN BAY environment.
 *   site.ts   height field of land and sea bed, derived from the track     place.ts   where every piece stands
 *   kit.ts    GLB kit, batches, sweeps                                      life.ts    crowd, boats, trains, airships, gulls
 *   ocean.ts  waves, water shading      land.ts  terrain                    tunnel.ts  everything under water
 *   inlay.ts  coloured stone and lettering in the road
 *   glsl.ts   kit, foliage and land shaders     sky.ts / look.ts  mood      assets: tools/blender/meridian
 */
import * as THREE from 'three';
import type { EnvContext, RaceState, TrackEnvironment, TrackModule } from '../../core/types';
import { def, marks } from './layout';
import { Inlay } from './inlay';
import { Kit, TIER, texture } from './kit';
import { buildLand } from './land';
import { buildLife } from './life';
import { LOOK, ROAD, makeLookAt } from './look';
import { Ocean } from './ocean';
import { World, populate } from './place';
import { buildSite } from './site';
import { makeSky } from './sky';
import { buildTunnel } from './tunnel';

export const module: TrackModule = {
  def,
  async build(ctx: EnvContext): Promise<TrackEnvironment> {
    const T = ctx.track, tier = TIER[ctx.quality], S = (m: string, d = 0) => T.nodeToS(marks[m]) + d, density = [0.4, 0.7, 1, 1][tier], kit = new Kit(), group = new THREE.Group(); group.name = 'meridian'; ctx.progress(0.05);
    const [pano, leaves, signs, words] = await Promise.all([texture('sky.webp', { repeat: 's', scale: tier === 0 ? 0.5 : 1, aniso: 1 }), texture('leaves.webp', { srgb: true, repeat: 'both', scale: tier === 0 ? 0.5 : 1 }), texture('signs.webp', { srgb: true, repeat: 'none', scale: tier === 0 ? 0.5 : 1, aniso: 8 }), texture('road.webp', { repeat: 'none', scale: tier === 0 ? 0.5 : 1, aniso: 16 })]);
    await kit.load(ctx, { pano, leaves, signs }); ctx.progress(0.4);
    const under = { value: 0 }, site = buildSite(T, S), above = new THREE.Group(), below = new THREE.Group(), ribs = new THREE.Group(); above.name = 'above'; below.name = 'below'; ribs.name = 'ribs'; group.add(above, below, ribs); ctx.progress(0.55);
    const land = buildLand(ctx, site); above.add(land.land, land.twin); below.add(land.bed);
    const ocean = new Ocean(ctx, site, pano, under, tier); group.add(ocean.mesh);
    const w = new World(T, S, site, kit, density); populate(w, kit); ctx.progress(0.75);
    const life = buildLife(ctx, w, kit, above); for (const b of [w.big, w.prop, w.veg, w.low, w.far]) b.build(above); const sweeps = w.sweep.batch(kit, 'sweeps', above, { layer: 0, shadow: true });
    const tunnel = buildTunnel(ctx, w, kit, below, ribs), sky = makeSky(pano, under), [, t1, t2] = site.tun, inlay = new Inlay(T, S, words); group.add(inlay.mesh); ctx.progress(1);
    let hint = S('start'), n = 0; const cam = new THREE.Vector3(), scale = [0.55, 0.8, 1, 1.3][tier];
    group.traverse((o) => { o.matrixAutoUpdate = o.name === 'mb.sea' || o.name === 'mb.wake'; o.updateMatrix(); });
    return {
      group, sky, look: LOOK, road: ROAD, lookAt: makeLookAt(T, t1, t2, S('shellIn', 10), S('shellOut')),
      update(dt: number, time: number, camera: THREE.Camera, race: RaceState) {
        cam.setFromMatrixPosition(camera.matrixWorld); let q = T.project(cam, race.cars[race.playerIndex]?.s ?? hint); if (Math.abs(q.x) > 60 || q.h > 60) { q = T.project(cam, hint); if ((Math.abs(q.x) > 60 || q.h > 60) && n % 20 < 2) q = T.project(cam); } hint = q.s; const s = q.s, inTube = Math.abs(q.x) < 40 && s > t1 - 10 && s < t2 + 4, deep = inTube && s > t1 + 96 && s < t2 - 150;
        above.visible = !deep; below.visible = Math.abs(q.x) < 60 && s > t1 - 170 && s < t2 + 30; ribs.visible = Math.abs(q.x) < 80 && s > t1 - 340 && s < t2 + 40; under.value = inTube && s > t1 + 8 && s < t2 - 8 && cam.y < 0 ? 1 : 0;
        const g = kit.grid.value, tt = race.time; g.x = race.phase === 'countdown' ? Math.min(5, Math.max(0, Math.floor((tt + 4.2) * 1.4))) : race.phase === 'intro' ? 0 : 5; g.y = race.phase === 'racing' && tt >= 0 ? 1 : 0;
        ocean.update(time, cam); inlay.update(s); const first = n++ < 3; if (above.visible) { if (n % 8 === 0 || first) land.update(cam); w.big.update(cam, scale, first); w.prop.update(cam, scale, first); w.veg.update(cam, scale, first); w.low.update(cam, scale, first); w.far.update(cam, scale, first); life.update(dt, time, cam); }
        if (below.visible || first) tunnel.update(time, s, cam, first);
      },
      dispose() { life.dispose(); tunnel.dispose(); inlay.dispose(); sweeps.dispose(); for (const b of [w.big, w.prop, w.veg, w.low, w.far]) b.dispose(); ocean.dispose(); land.dispose(); kit.dispose(); (sky.material as THREE.Material).dispose(); sky.geometry.dispose(); [pano, leaves, signs, words].forEach((t) => { (t.image as ImageBitmap).close?.(); t.dispose(); }); },
    };
  },
};
