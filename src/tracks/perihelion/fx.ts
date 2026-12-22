/** Things that are not metal or rock: the two solar sails, ring glazing, ship plumes, mining sparks and the glitter of ring dust. */
import * as THREE from 'three';
import { PREMULT } from '../../render';
import { SUN } from './space';

const VERT = 'varying vec3 vP; varying vec3 vN; varying vec2 vUv; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vN = mat3(modelMatrix) * normal; vUv = uv; gl_Position = projectionMatrix * viewMatrix * p; }';

/** Gold leaf, 350 m across: four billowing panels between the booms. The star behind them shines through. */
export function makeSail(shared: Record<string, THREE.IUniform>, foil: THREE.Texture, low: boolean) {
  const H = 176, n = low ? 18 : 34, pos: number[] = [], uv: number[] = [], ix: number[] = [];
  for (let q = 0; q < 4; q++) { // quadrant: apex at the hub, outer edge scalloped between two boom tips
    const base = pos.length / 3, c = Math.cos((q * Math.PI) / 2), s = Math.sin((q * Math.PI) / 2);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const v = 0.045 + 0.955 * (i / n), t = (j / n) * 2 - 1, sag = 1 - 0.13 * (1 - t * t) * v, y = v * H * sag, x = t * v * H * 0.985, z = 30 * v * v * (1 - t * t) * (1 - 0.35 * v) + 1.4 * Math.sin(t * 9 + v * 4) * (1 - t * t) * v;
      pos.push(x * c - y * s, x * s + y * c, z); uv.push(t * v * H + q * 700, v * H);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = base + i * (n + 1) + j; ix.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix); geo.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    name: 'periSail', side: THREE.DoubleSide, uniforms: { agEnv: shared.agEnv, agEnvLod: shared.agEnvLod, agShadow0: shared.agShadow0, agShadow1: shared.agShadow1, agShadow2: shared.agShadow2, tFoil: { value: foil } }, vertexShader: VERT,
    fragmentShader: /* glsl */`
      #include <ag_common>
      #include <ag_env>
      #include <ag_sun>
      varying vec3 vP; varying vec3 vN; varying vec2 vUv; uniform sampler2D tFoil;
      void main() {
        vec3 V = normalize(cameraPosition - vP), N = normalize(vN); if (dot(N, V) < 0.0) N = -N; vec3 L = agSunDir.xyz; float dist = length(cameraPosition - vP);
        float x = mod(vUv.x + 350.0, 700.0) - 350.0, ang = x / max(vUv.y, 6.0);
        vec4 f1 = texture2D(tFoil, vUv / 26.0), f2 = texture2D(tFoil, vUv.yx / 7.0), f3 = texture2D(tFoil, vUv / 90.0);
        vec3 T = normalize(cross(N, vec3(0.13, 0.97, 0.21))), B = cross(N, T); float nr = 1.0 / (1.0 + dist * 0.008); vec2 cr = (f1.rg - 0.5) * 0.16 * nr + (f2.rg - 0.5) * 0.22 * nr * nr + (f3.rg - 0.5) * 0.26; cr.x += 0.09 * sin(ang * 46.0) * exp(-vUv.y / 190.0); vec3 n = normalize(N + T * cr.x + B * cr.y);
        vec2 q = vec2(x / 11.0, vUv.y / 11.0), fw = fwidth(q), a = abs(fract(q) - 0.5); float seam = max(agLine(0.5 - a.x, 0.016, fw.x), agLine(0.5 - a.y, 0.016, fw.y)), leaf = agHash21(floor(q)); // sheets of leaf, no two alike
        vec2 q2 = vec2(x, vUv.y) / 1.1, fw2 = fwidth(q2), b = abs(fract(q2) - 0.5); float rip = max(agLine(0.5 - b.x, 0.03, fw2.x), agLine(0.5 - b.y, 0.03, fw2.y));
        float side = dot(N, L), front = max(dot(n, L), 0.0), through = max(-dot(n, L), 0.0), sh = side > 0.0 ? agSunShadow(vP, N) : 1.0, look = max(dot(-V, L), 0.0);
        vec3 gold = mix(vec3(1.0, 0.55, 0.17), vec3(1.0, 0.72, 0.36), 0.35 * leaf + 0.45 * f3.b);
        vec3 c = agEnvRadiance(reflect(-V, n), 0.09) * gold * (0.80 + 0.10 * leaf); // a mirror made of gold
        vec3 h = normalize(L + V); c += gold * agSunColor.rgb * sh * (front * 0.03 + pow(max(dot(n, h), 0.0), 120.0) * 0.7);
        float pleat = 0.5 + 0.5 * sin(ang * 31.0 + f3.r * 5.0), th = clamp(0.5 + (dot(n, L) - dot(N, L)) * 2.2, 0.0, 1.6), wide = pow(look, 7.0), hot = pow(look, 46.0); // leaf is thin where it is stretched: it glows there
        float glow = step(side, 0.0) * (0.045 + 0.30 * wide + 0.85 * hot) * mix(0.55, 1.35, th) * mix(0.78, 1.16, pleat * exp(-vUv.y / 120.0) + 0.5 * (1.0 - exp(-vUv.y / 120.0))) * (0.93 + 0.12 * leaf);
        c += mix(vec3(1.0, 0.26, 0.045), vec3(1.0, 0.62, 0.24), clamp(wide * 0.8 + hot, 0.0, 1.0)) * glow * 1.35 * (1.0 - 0.35 * rip);
        c *= 1.0 - 0.38 * seam; c += vec3(1.0, 0.7, 0.35) * seam * wide * 0.16;
        gl_FragColor = vec4(min(c, vec3(6.0)), 0.0);
      }`,
  });
  return { geo, mat };
}

/** Glazing of a habitat ring: 36 roof pieces in one mesh that turns with it. */
export function makeGlazing(piece: THREE.BufferGeometry, shared: Record<string, THREE.IUniform>) {
  const p = piece.getAttribute('position'), nn = piece.getAttribute('normal'), uv = piece.getAttribute('uv'), id = piece.getIndex()!, n = p.count, P = new Float32Array(n * 36 * 3), N = new Float32Array(n * 36 * 3), U = new Float32Array(n * 36 * 2), I = new Uint16Array(id.count * 36), v = new THREE.Vector3(), m = new THREE.Matrix4();
  for (let k = 0; k < 36; k++) { m.makeRotationZ((k * Math.PI) / 18); for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(P, (k * n + i) * 3); v.fromBufferAttribute(nn, i).normalize().transformDirection(m).toArray(N, (k * n + i) * 3); U[(k * n + i) * 2] = uv.getX(i); U[(k * n + i) * 2 + 1] = uv.getY(i); } for (let i = 0; i < id.count; i++) I[k * id.count + i] = id.getX(i) + k * n; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geo.setIndex(new THREE.BufferAttribute(I, 1));
  const mat = new THREE.ShaderMaterial({
    ...PREMULT, name: 'periGlazing', side: THREE.DoubleSide, uniforms: { agEnv: shared.agEnv, agEnvLod: shared.agEnvLod }, vertexShader: VERT,
    fragmentShader: /* glsl */`
      #include <ag_common>
      #include <ag_env>
      varying vec3 vP; varying vec3 vN; varying vec2 vUv;
      void main() {
        vec3 V = normalize(cameraPosition - vP), N = normalize(vN); if (dot(N, V) < 0.0) N = -N; float nv = max(dot(N, V), 0.0), F = 0.05 + 0.95 * pow(1.0 - nv, 5.0);
        vec2 q = vUv / vec2(4.95, 5.7), fw = fwidth(q), a = abs(fract(q) - 0.5); float bar = max(agLine(0.5 - a.x, 0.022, fw.x), agLine(0.5 - a.y, 0.022, fw.y)), id = agHash21(floor(q)); vec3 n = normalize(N + (vec3(id, agHash21(floor(q) + 7.0), agHash21(floor(q) + 3.0)) - 0.5) * 0.035);
        vec3 c = agEnvRadiance(reflect(-V, n), 0.05) * F * 1.2 + agSunColor.rgb * pow(max(dot(n, normalize(agSunDir.xyz + V)), 0.0), 700.0) * 2.2; float cover = 0.05 + F * 0.6;
        gl_FragColor = vec4(mix(min(c, vec3(9.0)), agAmbient(n) * 0.12, bar), mix(cover, 0.85, bar));
      }`,
  });
  return { geo, mat };
}

/** Drive plumes: one quad per ship, turned about its long axis towards the camera. */
export function makePlumes(count: number) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = count;
  const at = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage), dir = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); g.setAttribute('aAt', at); g.setAttribute('aDir', dir);
  const mat = new THREE.ShaderMaterial({
    ...PREMULT, name: 'periPlume', side: THREE.DoubleSide,
    vertexShader: /* glsl */`attribute vec4 aAt; attribute vec4 aDir; varying vec2 vUv; varying float vS; void main() { vec3 a = aAt.xyz, d = aDir.xyz, side = normalize(cross(d, cameraPosition - a)); vUv = position.xy; vS = aAt.w; vec3 p = a + d * position.y * aDir.w + side * position.x * aAt.w; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: /* glsl */`
      #include <ag_common>
      varying vec2 vUv; varying float vS;
      void main() { float x = abs(vUv.x), y = vUv.y, w = mix(0.42, 1.0, sqrt(y)), a = exp(-pow(x / w, 2.0) * 5.0) * pow(1.0 - y, 2.2), core = exp(-pow(x / 0.22, 2.0)) * exp(-y * 9.0), fl = 0.9 + 0.1 * sin(agTime.x * 40.0 + vS * 9.0);
        float shock = 0.75 + 0.25 * cos(y * 60.0) * exp(-y * 5.0); gl_FragColor = vec4((vec3(0.22, 0.52, 1.0) * a * 1.0 + vec3(1.0, 0.86, 0.66) * core * 7.0) * fl * shock, a * 0.12); }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.layers.set(1); mesh.renderOrder = 5; return { mesh, at, dir };
}

/** Cutting sparks: straight lines in vacuum, computed entirely in the vertex shader. */
export function makeSparks(at: THREE.Vector3[], per: number) {
  const n = Math.max(1, at.length * per), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = at.length * per; const a = new Float32Array(n * 4);
  at.forEach((p, i) => { for (let k = 0; k < per; k++) a.set([p.x, p.y, p.z, (k * 0.61803 + i * 0.37) % 1], (i * per + k) * 4); }); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(a, 4));
  const mat = new THREE.ShaderMaterial({
    ...PREMULT, name: 'periSparks', side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      #include <ag_common>
      attribute vec4 aAt; varying float vA; varying float vX;
      void main() { float s = aAt.w, life = 0.7 + s * 0.9, t = agTime.x / life + s * 17.0, cyc = floor(t); t = fract(t); vec3 r = agHash31(cyc * 7.13 + s * 911.0 + aAt.x) * 2.0 - 1.0; float burst = step(0.35, agHash11(floor(agTime.x * 1.7 + aAt.z) + aAt.x)); vec3 v = normalize(r + vec3(0.0, 0.7, 0.0)) * (5.0 + 17.0 * s);
        vec3 p = aAt.xyz + v * t * life - vec3(0.0, 1.6, 0.0) * t * t * life, d = normalize(v), side = normalize(cross(d, cameraPosition - p)); float dist = length(cameraPosition - p); p += d * position.y * (0.35 + 0.8 * (1.0 - t)) + side * position.x * max(0.022, dist * 0.0009); vA = (1.0 - t) * (1.0 - t) * burst; vX = position.x; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: 'varying float vA; varying float vX; void main() { gl_FragColor = vec4(mix(vec3(1.0, 0.28, 0.06), vec3(1.0, 0.86, 0.6), vA) * vA * 22.0 * (1.0 - vX * vX), vA * 0.4); }',
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.layers.set(1); mesh.renderOrder = 6; return mesh;
}

/** Grains of the rings that drift past: a box of points that follows the camera; each grain flashes when its facet catches the star. `amount` 0..1 is set per frame. */
export function makeGlitter(n: number) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; const a = new Float32Array(n * 4); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < a.length; i++) a[i] = r(); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(a, 4));
  const amount = { value: 0 }, mat = new THREE.ShaderMaterial({
    ...PREMULT, name: 'periGlitter', uniforms: { uAmount: amount, uSun: { value: SUN.clone() } },
    vertexShader: /* glsl */`
      #include <ag_common>
      attribute vec4 aAt; uniform float uAmount; uniform vec3 uSun; varying vec3 vC; varying vec2 vQ;
      void main() { vec3 B = vec3(130.0, 60.0, 130.0), p = aAt.xyz * B + vec3(0.6, 0.15, -0.4) * agTime.x * (0.4 + aAt.w); p = mod(p - cameraPosition + B * 0.5, B) - B * 0.5; float d = length(p), sz = max(0.012 + 0.05 * pow(aAt.w, 6.0), d * 0.00075); vec3 dir = p / max(d, 0.01);
        float tw = pow(0.5 + 0.5 * sin(agTime.x * (1.5 + 5.0 * aAt.w) + aAt.x * 80.0), 9.0), f = smoothstep(62.0, 30.0, d) * smoothstep(1.5, 5.0, d) * step(aAt.y, uAmount), fw = 0.35 + 1.8 * pow(max(dot(dir, uSun), 0.0), 3.0); vC = mix(vec3(1.0, 0.80, 0.55), vec3(0.8, 0.9, 1.0), step(0.7, aAt.z)) * (0.28 + 5.0 * tw) * f * fw; vQ = position.xy;
        vec3 R = normalize(cross(dir, vec3(0.0, 1.0, 0.0))), U = cross(R, dir); p += (R * position.x + U * position.y) * sz; gl_Position = f > 0.0 ? projectionMatrix * viewMatrix * vec4(p + cameraPosition, 1.0) : vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: 'varying vec3 vC; varying vec2 vQ; void main() { float a = smoothstep(1.0, 0.1, length(vQ)); gl_FragColor = vec4(vC * a, a * 0.25); }',
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.layers.set(1); mesh.renderOrder = 7; return { mesh, amount };
}
