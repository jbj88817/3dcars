/**
 * Thruster flames and the light pool under the car.
 * The flame is a short ray-march through an analytic plume inside a tapered hull, so it holds up from the chase camera
 * looking straight down the axis as well as from the side. All nozzles of a car share one draw call.
 */
import * as THREE from 'three';
import type { CarUniforms } from './materials';

export interface Nozzle { p: [number, number, number]; r: number }

export function flameUniforms() {
  return {
    uTime: { value: 0 }, uThrust: { value: 0 }, uLen: { value: 1 }, uSeed: { value: Math.random() * 10 },
    uCore: { value: new THREE.Color(1, 1, 1) }, uTint: { value: new THREE.Color(0.3, 0.6, 1) }, uGain: { value: 1 },
  };
}
export type FlameUniforms = ReturnType<typeof flameUniforms>;

export function flameMesh(nozzles: Nozzle[], u: FlameUniforms, seg = 20): THREE.Mesh {
  const pos: number[] = [], ctr: number[] = [], idx: number[] = [], rings = [0, 0.12, 0.35, 0.7, 1];
  nozzles.forEach((n, k) => {
    const b = pos.length / 3;
    for (const t of rings) for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push(Math.cos(a), Math.sin(a), t); ctr.push(n.p[0], n.p[1], n.p[2], n.r); }
    const c0 = pos.length / 3; pos.push(0, 0, 0, 0, 0, 1); ctr.push(n.p[0], n.p[1], n.p[2], n.r, n.p[0], n.p[1], n.p[2], n.r);
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg, p = b + r * seg; idx.push(p + i, p + j, p + seg + j, p + i, p + seg + j, p + seg + i); }
    for (let i = 0; i < seg; i++) { const j = (i + 1) % seg, e = b + (rings.length - 1) * seg; idx.push(c0, b + j, b + i, c0 + 1, e + i, e + j); }
    void k;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aCtr', new THREE.Float32BufferAttribute(ctr, 4)); g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 3), 4);
  const m = new THREE.ShaderMaterial({
    name: 'car-flame', defines: { AG_ADDITIVE: '' }, uniforms: u, transparent: true, depthWrite: false, side: THREE.FrontSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: /* glsl */`
      attribute vec4 aCtr; uniform float uLen; varying vec3 vP; varying vec3 vE; varying float vR; varying float vK;
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        float R = aCtr.w, L = uLen; vR = R; vK = aCtr.x * 7.0 + aCtr.y * 3.0;
        float w = mix(1.3, 2.5, smoothstep(0.0, 0.25, position.z)) * mix(1.0, 0.62, position.z);
        vec3 q = vec3(position.xy * R * w, position.z * L - 0.03);
        vP = q; // nozzle frame: +z runs along the jet
        vE = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz - aCtr.xyz;
        vec4 mvPosition = modelViewMatrix * vec4(q + aCtr.xyz, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uThrust, uLen, uSeed, uGain; uniform vec3 uCore, uTint; varying vec3 vP; varying vec3 vE; varying float vR; varying float vK;
      #include <common>
      #include <fog_pars_fragment>
      float h(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec3 rd = normalize(vP - vE), p = vP; float R = vR, L = uLen;
        const int N = 18; float span = min(L + 0.1, R * 4.6 / max(length(rd.xy), 0.08)), dt = span / float(N);
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        p += rd * dt * j; vec3 sum = vec3(0.0);
        for (int i = 0; i < N; i++) {
          float z = p.z / L, r = length(p.xy) / R;
          if (z > 0.0 && z < 1.0) {
            float ang = atan(p.y, p.x), zr = p.z / R; r /= mix(0.50, 1.0, uThrust);
            float tb = n2(vec2(ang * 1.6 + vK, p.z * 6.0 - uTime * 34.0 + uSeed)) - 0.5, tb2 = n2(vec2(ang * 3.2 - vK, p.z * 13.0 - uTime * 52.0)) - 0.5;
            float fade = (1.0 - z); fade *= fade;
            // shock diamonds: the core necks down and flares once per cell; cells stretch and wash out downstream
            float cell = pow(zr * 0.42, 0.86), w = 0.5 + 0.5 * cos(6.2832 * cell), wash = exp(-cell * 0.55) * uThrust;
            float necks = mix(1.0, 0.50 + 0.55 * w, wash);
            float rc = 0.52 * necks * (1.0 - 0.60 * z) + 0.03, ro = (0.92 + 0.34 * tb + 0.16 * tb2) * (1.0 + 0.22 * smoothstep(0.0, 3.0, zr)) * (1.0 - 0.62 * z);
            float core = exp(-(r * r) / (rc * rc)) * mix(fade, sqrt(fade), 0.4);
            float dia = exp(-(r * r) / (rc * rc * 0.42)) * pow(w, 4.0) * wash;
            float sheath = exp(-pow(r / max(ro, 0.05), 2.4) * 1.5) * fade * (0.75 + 1.2 * tb + 0.5 * tb2);
            float halo = exp(-r * r * 0.62) * fade * 0.16;
            float rim = exp(-pow((r - 0.86) / 0.13, 2.0)) * exp(-zr * 1.4);
            sum += (uCore * (core * 1.05 + dia * 3.4) + uTint * (max(sheath, 0.0) * 1.9 + core * 0.9 + halo + rim * 0.9)) * dt;
          }
          p += rd * dt;
        }
        gl_FragColor = vec4(min(sum * (uGain / R) * 0.5, vec3(40.0)), 0.0);
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'car-flame'; mesh.renderOrder = 12; mesh.castShadow = mesh.receiveShadow = false;
  return mesh;
}

export function poolUniforms() {
  return {
    uGlowC: { value: new THREE.Color() }, uTailC: { value: new THREE.Color() }, uJetC: { value: new THREE.Color() }, uHeadC: { value: new THREE.Color(1, 0.93, 0.82) },
    uSize: { value: new THREE.Vector4(1, 2.4, 0, 0) }, /* half width, half length, -, height above road */
    uAmt: { value: new THREE.Vector4(1, 0, 0, 0) },    /* underglow, tail, jet, head */
    uRotor: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, /* x, z, radius, amount */
    uShade: { value: 1 },
    uBend: { value: 0 },                               /* curvature of the road along the car, + = rising ahead and behind */
    uCurl: { value: 0 },                               /* the same across the car: tubes and half-pipes */
  };
}
export type PoolUniforms = ReturnType<typeof poolUniforms>;

/** Light and contact shadow on the road in one quad. Premultiplied: darkens by alpha, then adds light. */
export function poolMesh(u: PoolUniforms): THREE.Mesh {
  const g = new THREE.PlaneGeometry(1, 1, 8, 16).rotateX(-Math.PI / 2);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6);
  const m = new THREE.ShaderMaterial({
    name: 'car-pool', uniforms: u, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: /* glsl */`
      uniform vec4 uSize; uniform float uBend, uCurl, uShade; varying vec2 vP;
      void main() { vP = position.xz * vec2(7.0, 12.0) + vec2(0.0, -0.6); float a = uCurl * vP.x; vec4 mv = modelViewMatrix * vec4(vP.x * (1.0 - a * a / 6.0), 0.02 + 0.5 * uBend * vP.y * vP.y + 0.5 * a * vP.x * (1.0 - a * a / 12.0), vP.y, 1.0);
        mv.xyz *= 1.0 - mix(0.22, 0.04, uShade) / max(length(mv.xyz), 1.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      uniform vec4 uSize, uAmt; uniform vec3 uGlowC, uTailC, uJetC, uHeadC; uniform vec4 uRotor[4]; uniform float uShade; varying vec2 vP;
      float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      void main() {
        vec2 p = vP; float h = uSize.w, k = 1.0 / (1.0 + h * 1.4);
        float d = box(p, uSize.xy * vec2(0.90, 0.95), 0.35);
        float sh = (1.0 - smoothstep(-0.45 - h, 0.22 + h * 0.8, d)) * 0.86 * uShade * exp(-h * 0.9);
        vec3 c = uGlowC * uAmt.x * k * (exp(-max(d, 0.0) * (3.6 * k)) * smoothstep(-0.75, 0.05, d)) * 0.85;
        vec2 t = p - vec2(0.0, uSize.y + 0.15); c += uTailC * uAmt.y * k * exp(-dot(t * vec2(0.95, 1.0), t * vec2(0.95, 1.0)) * 1.1) * 0.9;
        vec2 j = p - vec2(0.0, uSize.y + 0.9); c += uJetC * uAmt.z * k * exp(-dot(j * vec2(1.5, 0.75), j * vec2(1.5, 0.75))) * 1.6;
        for (int i = 0; i < 4; i++) { vec4 r = uRotor[i]; float q = length(p - r.xy); c += uGlowC * r.w * k * (exp(-pow((q - r.z * 0.78) / 0.11, 2.0)) * 1.8 + exp(-q * q * 3.0) * 0.8); }
        if (uAmt.w > 0.0) for (int s = -1; s <= 1; s += 2) { vec2 q = p - vec2(float(s) * uSize.x * 0.72, -uSize.y - 0.2); float a = -q.y; float w = 0.28 + a * 0.32; c += uHeadC * uAmt.w * smoothstep(0.0, 0.9, a) * exp(-q.x * q.x / (w * w)) * exp(-a * 0.55); }
        vec2 e = smoothstep(vec2(3.5, 6.0), vec2(2.4, 4.4), abs(p + vec2(0.0, 0.6))); float f = e.x * e.y;
        gl_FragColor = vec4(c * f, sh * f);
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'car-pool'; mesh.renderOrder = -5; mesh.castShadow = mesh.receiveShadow = false;
  return mesh;
}
export type { CarUniforms };
