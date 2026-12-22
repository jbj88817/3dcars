/** BOREAL RIFT environment. World data is sculpted offline (tools/blender/boreal), see layout.ts for the drive. */
import * as THREE from 'three';
import type { EnvContext, TrackEnvironment, TrackModule } from '../../core/types';
import { def } from './layout';
import { buildFx } from './fx';
import { buildLand, loadTexture } from './land';
import { LOOK, ROAD, makeLookAt } from './look';
import { buildProps } from './props';
import { makeSky } from './sky';

export const module: TrackModule = {
  def,
  async build(ctx: EnvContext): Promise<TrackEnvironment> {
    const group = new THREE.Group(); group.name = 'boreal'; ctx.progress(0.05);
    const [land, clouds, signs] = await Promise.all([buildLand(ctx), loadTexture('clouds.webp'), loadTexture('signs.webp')]); clouds.wrapS = THREE.RepeatWrapping; group.add(land.group); ctx.progress(0.6);
    const props = await buildProps(ctx, land, signs); const fx = buildFx(ctx, props.sites, land.uniforms); group.add(props.group, fx.group); ctx.progress(0.9);
    const sky = makeSky(ctx.shared, clouds); ctx.progress(1);
    return { group, sky, look: LOOK, road: ROAD, lookAt: makeLookAt(ctx.track), update(dt, time, camera, race) { land.update(camera); props.update(dt, time); fx.update(dt, time, camera, race); }, dispose() { fx.dispose(); props.dispose(); land.dispose(); clouds.dispose(); signs.dispose(); } };
  },
};
