/** PERIHELION: scenery of the orbital circuit. */
import * as THREE from 'three';
import type { EnvContext, TrackEnvironment, TrackModule } from '../../core/types';
import { def } from './layout';
import { look, road } from './look';
import { createSky } from './sky';

async function build(ctx: EnvContext): Promise<TrackEnvironment> {
  const group = new THREE.Group(); group.name = 'perihelion';
  const sky = createSky(ctx); ctx.progress(0.2);
  ctx.progress(1);
  return { group, sky: sky.mesh, look, road, update() {}, dispose() { sky.dispose(); } };
}
export const module: TrackModule = { def, build };
