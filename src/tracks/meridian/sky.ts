/** Baked cumulus panorama, live sun disc, water gradient while the camera is below the surface. */
import * as THREE from 'three';
import { PANO } from './glsl';

export function makeSky(pano: THREE.Texture, under: THREE.IUniform<number>): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    name: 'mbSky', side: THREE.BackSide, depthWrite: false, uniforms: { tPano: { value: pano }, uUnder: under },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * viewMatrix * (modelMatrix * vec4(position, 1.0)); }',
    fragmentShader: /* glsl */`
      #include <ag_common>
      ${PANO}
      uniform float uUnder; varying vec3 vD;
      void main() {
        vec3 d = normalize(vD);
        if (uUnder > 0.5) { gl_FragColor = vec4(mix(vec3(0.004, 0.075, 0.10), vec3(0.05, 0.42, 0.44), smoothstep(-0.5, 0.9, d.y)), 0.0); return; }
        vec4 p = panoAt(vec3(d.x, max(d.y, 0.0), d.z), 0.0); vec3 c = p.rgb;
        float mu = dot(d, normalize(vec3(0.848, 0.20, -0.53))), ang = acos(clamp(mu, -1.0, 1.0));
        float disc = smoothstep(0.0190, 0.0165, ang), up = smoothstep(-0.004, 0.004, d.y);
        c += vec3(1.0, 0.72, 0.40) * 46.0 * disc * smoothstep(0.15, 0.85, p.a) * up;
        c += vec3(1.0, 0.56, 0.24) * (0.55 * exp(-ang * 26.0) + 0.16 * exp(-ang * 7.0)) * (0.35 + 0.65 * p.a);
        float el = degrees(asin(clamp(d.y, 0.0, 1.0))), anti = smoothstep(0.5, -0.5, mu); // the glow goes all the way round: peach at the horizon opposite the sun, rose above it
        c = mix(c, vec3(1.02, 0.50, 0.27), 0.42 * anti * exp(-el * 0.30)); c = mix(c, vec3(0.86, 0.42, 0.40), 0.20 * anti * exp(-pow((el - 9.0) * 0.16, 2.0)));
        c = mix(c, vec3(0.30, 0.24, 0.22), smoothstep(0.0, -0.25, d.y));
        gl_FragColor = vec4(c + (agHash21(gl_FragCoord.xy) - 0.5) * 0.004, 0.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), mat); m.name = 'mb.sky'; m.frustumCulled = false; return m;
}
