/** PERIHELION: scenery of the orbital circuit. */
import * as THREE from 'three';
import { assetImage } from '../../core/assets';
import type { EnvContext, TrackEnvironment, TrackModule } from '../../core/types';
import { def } from './layout';
import { look, road } from './look';
import { createSky } from './sky';
import { createMaterials } from './station';
import { makeSigns } from './signs';
import { readKit, Yard, type Kit } from './place';
import { compose } from './world';
import { makeGlazing, makeGlitter, makePlumes, makeSail, makeSparks } from './fx';
import { marks } from './layout';

const tex = (file: string, aniso: number) => assetImage(`perihelion/${file}`).then((u) => new THREE.TextureLoader().loadAsync(u)).then((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.colorSpace = THREE.NoColorSpace; return t; });

/** Light of the mining lamps on the walls of the hollow: one number per vertex, in the spare channel. */
function bakeLamps(rocks: Kit, yard: Yard) {
  const lamps: number[] = [], p = new THREE.Vector3(); for (const it of yard.items) if (it.n === 'flood' || it.n === 'lamp') { p.set(it.n === 'flood' ? 0 : -2.4, it.n === 'flood' ? 13 : 7, 0).applyMatrix4(it.m); if (Math.hypot(p.x + 116, p.y - 118, (p.z + 296) * 1.3) < 190) lamps.push(p.x, p.y, p.z, it.n === 'flood' ? 210 : 70); }
  for (const [n, g] of rocks) if (n.startsWith('rock_') && Number(n.slice(5)) % 2) for (const geo of [g.near, g.far]) {
    const P = geo.getAttribute('position').array, N = geo.getAttribute('normal'), C = geo.getAttribute('aCol').array as Uint8Array, k = N.itemSize, Na = N.array;
    for (let i = 0, c = P.length / 3; i < c; i++) { let e = 0; for (let l = 0; l < lamps.length; l += 4) { const x = lamps[l] - P[i * 3], y = lamps[l + 1] - P[i * 3 + 1], z = lamps[l + 2] - P[i * 3 + 2], d2 = x * x + y * y + z * z; if (d2 > 6400) continue; const nl = (x * Na[i * k] + y * Na[i * k + 1] + z * Na[i * k + 2]) / (127 * Math.sqrt(d2)); if (nl > -0.2) e += (lamps[l + 3] * (nl + 0.2) * 0.83) / (d2 + 60); } C[i * 4 + 3] = Math.min(255, Math.sqrt(Math.min(e, 6) / 6) * 255); }
  }
}

async function build(ctx: EnvContext): Promise<TrackEnvironment> {
  const group = new THREE.Group(); group.name = 'perihelion'; const low = ctx.quality === 'low', aniso = low ? 2 : 8, time = { value: 0 };
  const files = Promise.all([ctx.loadModel('perihelion/kit.glb'), ctx.loadModel('perihelion/rock.glb'), tex('hull.webp', aniso), tex('foil.webp', aniso), tex('rock.webp', aniso)]);
  const sky = createSky(ctx); ctx.progress(0.2);
  const [root, stones, hull, foil, rock] = await files; ctx.progress(0.5);
  const signs = makeSigns(aniso), mats = createMaterials({ hull, foil, rock, signs }, time), kit = readKit(root), rockKit = readKit(stones);
  const yard = new Yard(kit, ctx.track), fleet = new Yard(kit, ctx.track), rocks = new Yard(rockKit, ctx.track), world = compose(ctx.track, yard, fleet, rocks, low ? 0.45 : 1); ctx.progress(0.7);
  bakeLamps(rockKit, yard);
  const lod = low ? 0.35 : ctx.quality === 'medium' ? 0.75 : 1, st = yard.build(mats.station, lod, 'station'), fl = fleet.build(mats.station, lod, 'fleet'), ro = rocks.build(mats.rock, lod, 'rocks');
  group.add(st.main, st.light, fl.main, fl.light, ro.main, ro.light); ctx.progress(0.9);
  const sail = makeSail(ctx.shared, foil, low); for (const k of [world.sails.left, world.sails.right]) { const o = new THREE.Mesh(sail.geo, sail.mat); o.matrixAutoUpdate = false; o.matrix.copy(k); o.castShadow = false; group.add(o); }
  const glass = makeGlazing(kit.get('ring_glass')!.near, ctx.shared), roofs = [world.ringA, world.ringB].map((k, i) => { const o = new THREE.Mesh(glass.geo, glass.mat); o.matrixAutoUpdate = false; o.matrix.copy(k); o.layers.set(1); o.renderOrder = 2 + i; group.add(o); return o; });
  const ships = world.lanes.reduce((a, l) => a + l.ids.length, 0), plumes = makePlumes(ships), sparks = makeSparks(world.sparks, low ? 18 : 46), glitter = makeGlitter(low ? 260 : 900); group.add(plumes.mesh, sparks, glitter.mesh);
  { let k = 0; const d = new THREE.Vector3(); for (const l of world.lanes) { d.subVectors(l.a, l.b).normalize(); for (let i = 0; i < l.ids.length; i++) plumes.dir.setXYZW(k++, d.x, d.y, d.z, 26 * l.plume); } }
  const S = (n: string) => ctx.track.nodeToS(marks[n]), belt = [S('hardBx') - 60, S('rockA') + 40], cut = { rockA: S('rockA') + 30, rockB: S('rockB') - 10, tubeA: S('tubeB') - 30, tubeB: S('tubeC') + 20, ring: S('ringA') + 60 };
  if (low) for (const b of [st.main, fl.main, ro.main]) b.tiny = 0.0042;
  const all = [st.main, st.light, fl.main, fl.light, ro.main, ro.light], eye = new THREE.Vector3(), m = new THREE.Matrix4(), rot = new THREE.Matrix4(), p = new THREE.Vector3();
  const animate = (t: number) => {
    let k4 = 0;
    for (const w of world.wheels) { rot.makeRotationZ(t * w.speed); for (let i = 0; i < w.ids.length; i++) { m.multiplyMatrices(w.frame, rot).multiply(w.local[i]); fl.main.move(w.ids[i], m); fl.light.move(w.ids[i], m); } }
    for (const l of world.lanes) for (let i = 0; i < l.ids.length; i++) { const k = (l.phase[i] + t * l.speed) % 1; m.copy(l.m).setPosition(p.lerpVectors(l.a, l.b, k)); fl.main.move(l.ids[i], m); fl.light.move(l.ids[i], m); const d = plumes.dir.array, o = k4 * 4, q = l.tail * l.m.getMaxScaleOnAxis(); plumes.at.setXYZW(k4++, p.x + d[o] * q, p.y + d[o + 1] * q, p.z + d[o + 2] * q, 3.4 * l.plume); }
    plumes.at.needsUpdate = true; roofs[0].matrix.multiplyMatrices(world.ringA, rot.makeRotationZ(t * world.wheels[1].speed)); roofs[1].matrix.multiplyMatrices(world.ringB, rot.makeRotationZ(t * world.wheels[2].speed)); roofs[0].matrixWorldNeedsUpdate = roofs[1].matrixWorldNeedsUpdate = true;
  };
  animate(0);
  return {
    group, sky: sky.mesh, look, road,
    lookAt(s, out) { // eyes open up a little inside the rock and the spindle, and against the star
      const k = (a: number, b: number) => Math.max(0, Math.min(1, (s - a) / 60, (b - s) / 60)), cave = k(cut.rockA, cut.rockB), tube = k(cut.tubeA, cut.tubeB), against = k(belt[0], cut.rockA) + k(cut.rockB, cut.ring); out.exposure = look.exposure * (1 + 0.22 * cave + 0.14 * tube + 0.10 * against); out.hemiIntensity = look.hemiIntensity * (1 + 0.25 * cave + 0.45 * against); return out;
    },
    update(_dt, t, camera, race) {
      time.value = t; const s = race.cars[race.playerIndex]?.s ?? 0, w = s > belt[0] && s < belt[1] ? 1 : 0.22; glitter.amount.value += (w - glitter.amount.value) * 0.03;
      eye.setFromMatrixPosition(camera.matrixWorld); animate(t); for (const b of all) b.update(eye); },
    dispose() { sky.dispose(); mats.dispose(); for (const b of [st, fl, ro]) { b.main.dispose(); b.light.dispose(); } for (const g of [sail, glass]) { g.geo.dispose(); g.mat.dispose(); } for (const o of [plumes.mesh, sparks, glitter.mesh]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } signs.dispose(); hull.dispose(); foil.dispose(); rock.dispose(); for (const k of [kit, rockKit]) for (const g of k.values()) { g.near.dispose(); g.far.dispose(); } },
  };
}
export const module: TrackModule = { def, build };
