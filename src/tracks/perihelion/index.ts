/** PERIHELION: scenery of the orbital circuit. */
import * as THREE from 'three';
import type { EnvContext, TrackEnvironment, TrackModule } from '../../core/types';
import { def } from './layout';
import { look, road } from './look';
import { createSky } from './sky';
import { createMaterials } from './station';
import { makeSigns } from './signs';
import { readKit, Yard } from './place';
import { compose } from './world';

const tex = (url: string, aniso: number) => new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}assets/perihelion/${url}`).then((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.colorSpace = THREE.NoColorSpace; return t; });

async function build(ctx: EnvContext): Promise<TrackEnvironment> {
  const group = new THREE.Group(); group.name = 'perihelion'; const low = ctx.quality === 'low', aniso = low ? 2 : 8, time = { value: 0 };
  const files = Promise.all([ctx.loadModel('perihelion/kit.glb'), ctx.loadModel('perihelion/rock.glb'), tex('hull.webp', aniso), tex('foil.webp', aniso), tex('rock.webp', aniso)]);
  const sky = createSky(ctx); ctx.progress(0.2);
  const [root, stones, hull, foil, rock] = await files; ctx.progress(0.5);
  const signs = makeSigns(aniso), mats = createMaterials({ hull, foil, rock, signs }, time), kit = readKit(root), rockKit = readKit(stones);
  const yard = new Yard(kit, ctx.track), fleet = new Yard(kit, ctx.track), rocks = new Yard(rockKit, ctx.track), world = compose(ctx.track, yard, fleet, rocks, low ? 0.45 : 1); ctx.progress(0.7);
  const lod = low ? 0.5 : ctx.quality === 'medium' ? 0.75 : 1, st = yard.build(mats.station, lod, 'station'), fl = fleet.build(mats.station, lod, 'fleet'), ro = rocks.build(mats.rock, lod, 'rocks');
  group.add(st.main, st.light, fl.main, fl.light, ro.main, ro.light); ctx.progress(0.9);
  const eye = new THREE.Vector3(), m = new THREE.Matrix4(), rot = new THREE.Matrix4(), p = new THREE.Vector3();
  const animate = (t: number) => {
    for (const w of world.wheels) { rot.makeRotationZ(t * w.speed); for (let i = 0; i < w.ids.length; i++) { m.multiplyMatrices(w.frame, rot).multiply(w.local[i]); fl.main.move(w.ids[i], m); fl.light.move(w.ids[i], m); } }
    for (const l of world.lanes) for (let i = 0; i < l.ids.length; i++) { const k = (l.phase[i] + t * l.speed) % 1; m.copy(l.m).setPosition(p.lerpVectors(l.a, l.b, k)); fl.main.move(l.ids[i], m); fl.light.move(l.ids[i], m); }
  };
  animate(0);
  return {
    group, sky: sky.mesh, look, road,
    update(_dt, t, camera) { time.value = t; eye.setFromMatrixPosition(camera.matrixWorld); animate(t); st.main.update(eye); fl.main.update(eye); ro.main.update(eye); },
    dispose() { sky.dispose(); mats.dispose(); for (const b of [st, fl, ro]) { b.main.dispose(); b.light.dispose(); } signs.dispose(); hull.dispose(); foil.dispose(); rock.dispose(); for (const k of [kit, rockKit]) for (const g of k.values()) { g.near.dispose(); g.far.dispose(); } },
  };
}
export const module: TrackModule = { def, build };
