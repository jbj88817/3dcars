import * as THREE from 'three';
import type { CarSpec, CarVisual, Livery, Quality, VehicleState } from '../core/types';
import { DECAL_FIT, makeDecals } from './decals';
import { flameMesh, flameUniforms, poolMesh, poolUniforms, type Nozzle } from './flame';
import { layouts } from './layouts';
import { applyLivery, dissolving, E, glassMaterial, makeUniforms, paintMaterial, techMaterial } from './materials';
import type { CarModel, WheelMeta } from './model';

const V = () => new THREE.Vector3();
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease = (x: number) => { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10); };
const span = (t: number, a: number, b: number) => ease((t - a) / (b - a));
const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);
/** Overshoots a little before settling: reads as a latch closing. */
const latch = (x: number) => { x = clamp01(x); return 1 + 2.1 * Math.pow(x - 1, 3) + 1.1 * Math.pow(x - 1, 2); };

const v0 = V(), v1 = V(), v2 = V(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
const TIER = [new THREE.Color('#dff1ff'), new THREE.Color('#dff1ff'), new THREE.Color('#ffae2b'), new THREE.Color('#ff2f8e')];
const WHITE = new THREE.Color(1, 1, 1), BRAKE = new THREE.Color(1, 0.045, 0.02), HEAD = new THREE.Color(1, 0.93, 0.84);
const tc = new THREE.Color(), tg = new THREE.Color();

interface WheelRig { m: WheelMeta; hub: THREE.Bone; spin: THREE.Bone; blades: THREE.Bone; armA: THREE.Bone; armB: THREE.Bone; front: boolean; rest: THREE.Vector3; phase: number }

export function createVisual(model: CarModel, spec: CarSpec, livery: Livery, quality: Quality): CarVisual {
  const { meta } = model;
  const group = new THREE.Group(); group.name = `car-${spec.id}`;
  const u = makeUniforms(meta.size);
  const paint = paintMaterial(u), tech = techMaterial(u), glass = glassMaterial(u);
  const mats = [paint, tech, glass], faded = [paintMaterial(u), techMaterial(u), glassMaterial(u)].map((m) => dissolving(m, u, quality === 'low')), every = [...mats, ...faded], skins: [mesh: THREE.SkinnedMesh, kind: number][] = [];
  let fade = 1;

  // Rigid skinning: every moving part is a bone in car space, so the whole car is one draw call per material.
  const root = new THREE.Object3D(); const bones: Record<string, THREE.Bone> = {}; const list: THREE.Bone[] = [], inv: THREE.Matrix4[] = [];
  for (const b of model.bones) { const o = new THREE.Bone(); o.name = b.name; o.position.set(b.p[0], b.p[1], b.p[2]); root.add(o); bones[b.name] = o; list.push(o); inv.push(new THREE.Matrix4().makeTranslation(-b.p[0], -b.p[1], -b.p[2])); }
  const skeleton = new THREE.Skeleton(list, inv);
  const body = bones.body;
  // parts bolted to the body follow its roll and pitch
  for (const n in bones) if (n !== 'body' && !/^(hub|spin|blades|armA|armB)_/.test(n)) body.add(bones[n]);

  const sphere = new THREE.Sphere(new THREE.Vector3(0, meta.size[1] * 0.45, 0), meta.size[2] * 0.62);
  const lods = model.lods.map((geos, i) => {
    const g = new THREE.Group(); g.name = `lod${i}`; g.visible = i === 0;
    geos.forEach((geo, k) => {
      if (!geo) return;
      const m = new THREE.SkinnedMesh(geo, mats[k]); m.bindMode = THREE.DetachedBindMode; m.bind(skeleton, new THREE.Matrix4());
      m.boundingSphere = sphere; m.name = mats[k].name; m.castShadow = k < 2; m.receiveShadow = k < 2; m.renderOrder = k === 2 ? 10 : 0;
      g.add(m); skins.push([m, k]);
    });
    group.add(g); return g;
  });

  const fu = flameUniforms(), flame = flameMesh(meta.nozzles.map((n): Nozzle => ({ p: n.p3, r: n.r })), fu, quality === 'low' ? 12 : 20); group.add(flame);
  const pu = poolUniforms(), pool = poolMesh(pu); pu.uSize.value.set(meta.size[0] / 2, meta.size[2] / 2, 0, 0); group.add(pool);
  const flameMat = flame.material, poolMat = pool.material;

  const rigs: WheelRig[] = meta.wheels.map((m, i) => ({ m, hub: bones[`hub_${m.tag}`], spin: bones[`spin_${m.tag}`], blades: bones[`blades_${m.tag}`], armA: bones[`armA_${m.tag}`], armB: bones[`armB_${m.tag}`], front: i < 2, rest: new THREE.Vector3(m.p[0], m.p[2], -m.p[1]), phase: i * 1.7 }));
  const armRest = rigs.map((r) => new THREE.Vector3(r.m.arm[0], r.m.arm[2], -r.m.arm[1]));
  const armDir = rigs.map((r, i) => new THREE.Vector3(r.rest.x - r.m.side * r.m.w * 0.5, r.rest.y, r.rest.z).sub(armRest[i]).normalize());
  const petals = meta.nozzles.map((n) => ({ b: bones[n.bone], z: n.p3[2] }));
  const { wing, flapL, flapR, head, coverL, coverR } = bones;
  const wingRest = wing ? wing.position.y : 0;

  const anchors: CarVisual['anchors'] = { wheels: [V(), V(), V(), V()], exhausts: meta.nozzles.map(V), tail: [V(), V()] };
  const local = { wheels: [V(), V(), V(), V()], exhausts: meta.nozzles.map((n) => new THREE.Vector3(...n.p3)), tail: meta.tail.map((t) => new THREE.Vector3(t[0], t[2], -t[1])) };

  // animation state
  let brake = 0, wingA = 0, flL = 0, flR = 0, thrust = 0, nozzleA = 0, rotor = 0, rotorV = 0, tier = 0, tierHold = 0, lod = 0, decals: THREE.CanvasTexture | null = null, decalRes = quality === 'low' ? 512 : quality === 'medium' ? 1024 : 2048, lamp = 1, lean = 0;
  let cur = livery;
  const lastP = V(), lastQ = new THREE.Quaternion(); let bend = 0;
  const jet = new THREE.Color();

  function paintDecals(res: number) {
    decals?.dispose(); decals = makeDecals(cur, layouts[spec.id] ?? {}, res);
    u.uDecals.value = decals; u.uDecalFit.value.set(DECAL_FIT[0], DECAL_FIT[1], DECAL_FIT[2], 1 + (layouts[spec.id]?.sideFrom ?? 0.04));
  }
  function setLivery(l: Livery) { cur = l; applyLivery(u, l); paintDecals(decalRes); }
  setLivery(livery);

  const emi = u.uEmi.value;
  const light = (i: number, c: THREE.Color, k: number) => { emi[i].set(c.r * k, c.g * k, c.b * k); };

  function update(car: VehicleState, dt: number, time: number) {
    dt = Math.min(dt, 0.1);
    group.position.copy(car.pos); group.quaternion.copy(car.quat);
    // how much the road curves up or down under the car, read from the motion itself: the light pool bends with it
    const ds = lastP.distanceTo(car.pos); q0.copy(lastQ).invert().multiply(car.quat); lastP.copy(car.pos); lastQ.copy(car.quat);
    const kv = car.grounded && ds > 0.05 && ds < 6 ? Math.max(-0.03, Math.min(0.045, (2 * q0.x * Math.sign(q0.w || 1) * Math.sign(car.speed || 1)) / ds)) : 0; bend += (kv - bend) * damp(9, dt);
    const g = car.gravLock, sp = clamp01(Math.abs(car.speed) / 90), inp = car.input;

    // ── smoothed drivers ──
    const br = inp.brake > 0.1 && car.speed > 2 ? 1 : 0;
    brake += (br - brake) * damp(br ? 26 : 12, dt);
    wingA += (Math.max(br * clamp01(car.speed / 25), 0) - wingA) * damp(br ? 13 : 7, dt);
    const dl = car.drift < 0 ? 1 : 0, dr = car.drift > 0 ? 1 : 0;
    flL += (Math.max(dl, br * 0.55) - flL) * damp(14, dt); flR += (Math.max(dr, br * 0.55) - flR) * damp(14, dt);
    const boosting = car.boostVis;
    thrust += (boosting - thrust) * damp(boosting > thrust ? 20 : 6, dt);
    nozzleA += (Math.max(boosting, inp.throttle * 0.12) - nozzleA) * damp(10, dt);
    const tr = car.drift !== 0 ? Math.min(3, Math.floor(car.driftCharge)) : 0;
    if (tr > tier || car.drift === 0) tier = tr;
    tierHold += ((car.drift !== 0 ? clamp01(car.driftCharge * 0.9 + 0.15) : 0) - tierHold) * damp(12, dt);
    lean += (car.steerVis - lean) * damp(7, dt);
    // rotors: spin up as they lock, wind down slowly
    rotorV += ((g > 0.4 ? 46 + car.speed * 0.25 : car.speed / 0.36 * (1 - g)) - rotorV) * damp(g > 0.4 ? 4 : 9, dt);
    rotor = (rotor + rotorV * dt) % (Math.PI * 200);
    const out = car.stunTime > 0 || car.empTime > 0;
    const fl = out ? (Math.sin(time * 61) + Math.sin(time * 37.7) > 0.4 ? 0.7 : 0.06) : 1; lamp += (fl - lamp) * damp(out ? 60 : 8, dt);

    // ── body ──
    const lift = ease(g) * meta.gravLift, buzz = car.grounded ? Math.sin(time * 71 + rigs[0].phase) * 0.0016 * sp : 0;
    body.position.set(0, car.heave + lift + buzz, 0);
    body.rotation.set(car.pitch, 0, -car.roll);
    if (wing) { const w = meta.wing; wing.rotation.x = -THREE.MathUtils.degToRad(w.brake * latch(wingA) * (wingA > 0.01 ? 1 : 0) + w.boost * thrust * (1 - wingA)); wing.position.y = wingRest + (w.rise ?? 0) * latch(Math.max(wingA, thrust * 0.5)); }
    if (flapL && flapR) { const f = -THREE.MathUtils.degToRad(meta.flap.drift); flapL.rotation.x = f * latch(flL) * (flL > 0.01 ? 1 : 0); flapR.rotation.x = f * latch(flR) * (flR > 0.01 ? 1 : 0); }
    if (head) head.rotation.set(-car.pitch * 1.5 - brake * 0.10 + thrust * 0.08, -lean * 0.30, -lean * 0.16);
    for (let i = 0; i < petals.length; i++) { const p = petals[i]; const s = 0.90 + 0.42 * nozzleA + (thrust > 0.05 ? Math.sin(time * 90 + i) * 0.006 : 0); p.b.scale.set(s, s, 1 - 0.18 * nozzleA); p.b.position.z = p.z + 0.018 * nozzleA; }
    body.updateMatrix();

    // ── wheels: roll, steer, travel; in grav-lock they swing out, lie flat and lock under the sills ──
    const tOut = span(g, 0, 0.38), tTurn = span(g, 0.18, 0.78), tIn = span(g, 0.62, 1), lock = span(g, 0.7, 1);
    for (let i = 0; i < 4; i++) {
      const r = rigs[i], s = r.m.side, w = r.m, f = w.fold;
      const load = car.grounded ? (-s * car.roll * 0.35 + (r.front ? 1 : -1) * car.pitch * 0.5) * (1 - g) : -0.055 * (1 - g);
      const jig = car.grounded && g < 0.5 ? Math.sin(time * 47 + r.phase * 3) * 0.004 * sp : 0;
      const xo = w.p[0] + s * ((f.out ?? 0.24) * tOut * (1 - tIn) + (f.x ?? 0.17) * tIn);
      const yd = r.rest.y + load * 0.4 + jig, yf = (f.y ?? 0.29) + Math.sin(time * 3.1 + r.phase) * 0.006 * g;
      const y = yd + (yf - yd) * tTurn - 0.05 * Math.sin(Math.PI * tTurn) * (1 - tIn);
      r.hub.position.set(xo, y, r.rest.z + (f.z ?? 0) * tTurn);
      const st = r.front ? -car.steerVis * 0.42 * (1 - tTurn) : 0, camber = -s * 0.02 * (1 - g);
      q0.setFromAxisAngle(AY, st); q1.setFromAxisAngle(AZ, -s * tTurn * Math.PI * 0.5 + camber + g * lean * 0.10); r.hub.quaternion.copy(q0).multiply(q1);
      const spin = -(car.wheelSpin * (1 - tOut)) - s * rotor * tOut * (r.front ? 1 : -1);
      q0.setFromAxisAngle(AX, spin); r.spin.position.copy(r.hub.position); r.spin.quaternion.copy(r.hub.quaternion).multiply(q0);
      r.blades.position.copy(r.hub.position); r.blades.quaternion.copy(r.spin.quaternion);
      const bs = Math.max(0.001, latch(lock) * (lock > 0.001 ? 1 : 0)); r.blades.scale.set(Math.max(0.05, lock), bs, bs);
      // telescopic arms aim from the chassis pickup to the hub
      v0.copy(armRest[i]).applyMatrix4(body.matrix);
      v1.set(-s * w.w * 0.5, 0, 0).applyQuaternion(r.hub.quaternion).add(r.hub.position);
      v2.copy(v1).sub(v0).normalize(); q1.setFromUnitVectors(armDir[i], v2);
      r.armA.position.copy(v0); r.armA.quaternion.copy(q1); r.armB.position.copy(v1); r.armB.quaternion.copy(q1);
      local.wheels[i].set(xo, 0, r.rest.z);
      pu.uRotor.value[i].set(xo, r.rest.z, w.r, lock * 0.9 * lamp);
    }
    // spats over the rear wheels swing out of the way first and stay up as winglets
    if (coverL && coverR && meta.cover) { const a = THREE.MathUtils.degToRad(meta.cover.open) * latch(span(g, 0, 0.42)) * (g > 0.001 ? 1 : 0) + g * lean * 0.05; coverR.rotation.z = a; coverL.rotation.z = -a; }
    root.updateMatrixWorld(true);

    // ── light ──
    tg.copy(u.uGlow.value);
    if (tier > 0) tc.copy(TIER[tier]); else tc.copy(tg);
    u.uTime.value = time; u.uWheelC.value.set(1, rigs[2].rest.y, g, 0);
    u.uDyn.value.set(clamp01(sp * 2.2 + g), clamp01(0.10 + thrust), tierHold, lamp);
    light(E.tail, tg, 3.4 + thrust * 2); light(E.tail2, tg, 1.1 + brake * 1.5);
    jet.copy(BRAKE).lerp(tg, (1 - brake) * 0.85); light(E.brake, jet, 0.35 + brake * 8.5);
    light(E.head, HEAD, 7); light(E.drl, HEAD, 3.6); light(E.ring, tg, 1.7 + g * 3.4 + thrust);
    light(E.tread, tc, 0.02 + tierHold * (tier > 0 ? 4.5 : 1.2) + g * 0.09); light(E.white, WHITE, 2);
    // flames take the colour of what lit them: drift tiers keep theirs, everything else burns in the livery glow
    const k = car.boostKind; if (k === 'drift1') jet.copy(TIER[1]).lerp(tg, 0.35); else if (k === 'drift2') jet.copy(TIER[2]); else if (k === 'drift3') jet.copy(TIER[3]); else jet.copy(tg);
    light(E.nozzle, jet, (0.35 + inp.throttle * 0.5 + thrust * 7) * (0.92 + 0.08 * Math.sin(time * 53)));
    light(E.accent, jet, 0.03 + thrust * 1.5);   // glow of the engine bay behind the vents
    light(E.hud, tg, 0.7);

    const idle = 0.10 + inp.throttle * 0.22, th = Math.max(idle, thrust);
    flame.visible = flame.material === flameMat && fade > 0.5 && (lod < 2 || thrust > 0.05);   // a swapped material means somebody draws this car as a ghost
    fu.uTime.value = time; fu.uThrust.value = clamp01(thrust * 1.15); fu.uLen.value = (0.20 + th * 0.55 + thrust * 1.55) * (0.95 + 0.05 * Math.sin(time * 41) + 0.04 * Math.sin(time * 97));
    fu.uTint.value.copy(jet); fu.uCore.value.copy(jet).lerp(WHITE, 0.72); fu.uGain.value = (0.05 + th * 0.9 + thrust * 1.3) * lamp;

    const h = Math.max(0, car.h - 0.02);
    // on track the road shader draws contact shadows and glow itself; ours is for the garage, the grid and the podium
    const still = group.userData.pool ? 1 : 1 - clamp01((Math.abs(car.speed) - 6) / 10);
    pu.uShade.value = still; pu.uBend.value = bend; pu.uCurl.value = group.userData.curl ?? 0;
    pool.visible = pool.material === poolMat && h < 2.4 && lod < 2; pool.position.y = -car.h; pu.uSize.value.w = h + lift;
    pu.uGlowC.value.copy(tier > 0 ? tc : tg); pu.uTailC.value.copy(BRAKE).lerp(tg, 1 - brake); pu.uJetC.value.copy(jet);
    pu.uAmt.value.set(((0.05 + 0.6 * tierHold) * still + (0.25 + 0.25 * still) * g) * lamp, (0.035 * still + brake * (0.3 + 0.3 * still)) * lamp, thrust * (0.15 + 0.45 * still), 0);

    // ── anchors ──
    group.updateMatrixWorld();
    const M = group.matrixWorld;
    for (let i = 0; i < 4; i++) anchors.wheels[i].copy(local.wheels[i]).applyMatrix4(M);
    for (let i = 0; i < anchors.exhausts.length; i++) anchors.exhausts[i].copy(local.exhausts[i]).applyMatrix4(body.matrix).applyMatrix4(M);
    anchors.tail[0].copy(local.tail[0]).applyMatrix4(body.matrix).applyMatrix4(M); anchors.tail[1].copy(local.tail[1]).applyMatrix4(body.matrix).applyMatrix4(M);
  }

  return {
    group, anchors, update, setLivery,
    setEnvMap(tex, k) { for (const m of every) { const had = m.envMap !== null; m.envMap = tex; m.envMapIntensity = k; if (had !== (tex !== null)) m.needsUpdate = true; } },
    setFade(v) { const on = v < 0.99, was = fade < 0.99; fade = v; u.uFade.value = v; if (on !== was) for (const [m, k] of skins) m.material = on ? faded[k] : mats[k]; },
    setLod(l) {
      lod = l; for (let i = 0; i < lods.length; i++) lods[i].visible = i === Math.min(l, lods.length - 1);
      const res = Math.min(quality === 'low' ? 512 : quality === 'medium' ? 1024 : 2048, l === 0 ? 2048 : 1024);
      if (res !== decalRes && !(l > 0 && decalRes < res)) { decalRes = res; paintDecals(res); }
    },
    dispose() { decals?.dispose(); for (const m of mats) m.dispose(); for (const m of faded) m.dispose(); skeleton.dispose(); flame.geometry.dispose(); (flame.material as THREE.Material).dispose(); pool.geometry.dispose(); (pool.material as THREE.Material).dispose(); group.removeFromParent(); },
  };
}
