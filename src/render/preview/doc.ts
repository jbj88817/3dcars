// The example materials of docs/RENDERING.md, kept here so they stay compilable (preview: &doc=1).
import * as THREE from 'three';
import { PREMULT } from '../vfx/pools';

/** Opaque: dark glass tower with lit windows, sun, shadow, ambient, fx lights, cubemap + SSR reflections. */
export const facade = (S: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
  uniforms: { agShadow0: S.agShadow0, agShadow1: S.agShadow1, agShadow2: S.agShadow2, agEnv: S.agEnv, agEnvLod: S.agEnvLod },
  vertexShader: /* glsl */`
    varying vec3 vP; varying vec3 vN; varying vec2 vUv;
    void main() {
      vec4 p = vec4(position, 1.0); vec3 n = normal;
      #ifdef USE_INSTANCING
        p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
      #endif
      p = modelMatrix * p; vP = p.xyz; vN = mat3(modelMatrix) * n; vUv = uv; gl_Position = projectionMatrix * viewMatrix * p;
    }`,
  fragmentShader: /* glsl */`
    #include <ag_common>
    #include <ag_env>
    #include <ag_sun>
    varying vec3 vP; varying vec3 vN; varying vec2 vUv;
    void main() {
      vec3 N = normalize(vN), V = normalize(cameraPosition - vP); float gloss = 0.7;
      vec3 light = agAmbient(N) + agFxDiffuse(vP, N, 0.0) + agSunColor.rgb * max(dot(N, agSunDir.xyz), 0.0) * agSunShadow(vP, N) / AG_PI;
      vec3 c = vec3(0.03, 0.035, 0.045) * light + agEnvRadiance(reflect(-V, N), agGlossToRough(gloss)) * agMirror(gloss, dot(N, V));
      vec2 w = fract(vUv * vec2(8.0, 24.0)), fw = fwidth(vUv * vec2(8.0, 24.0));
      c += vec3(1.0, 0.62, 0.28) * 1.6 * agLine(w.x - 0.5, 0.30, fw.x) * agLine(w.y - 0.5, 0.32, fw.y) * step(0.6, agHash21(floor(vUv * vec2(8.0, 24.0))));
      gl_FragColor = vec4(c, gloss); // alpha is the reflectivity; fog is added later by the pipeline
    }`,
});

/** Blended: light curtain with soft edges against the scene. rgb is premultiplied, alpha is how much it covers. */
export const curtain = (S: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
  ...PREMULT, side: THREE.DoubleSide, uniforms: { agSceneDepth: S.agSceneDepth, agProjZ: S.agProjZ },
  vertexShader: 'varying vec3 vP; varying vec2 vUv; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vUv = uv; gl_Position = projectionMatrix * viewMatrix * p; }',
  fragmentShader: /* glsl */`
    #include <ag_common>
    #include <ag_soft>
    varying vec3 vP; varying vec2 vUv;
    void main() {
      float a = (1.0 - vUv.y) * (0.5 + 0.5 * agNoise(vec3(vP.xz * 0.4, agTime.x * 0.6))) * agSoft(1.5);
      gl_FragColor = vec4(vec3(0.2, 1.4, 1.1) * a * agFog(vP).a, a * 0.3); // additive light only fades out in fog
    }`,
});
