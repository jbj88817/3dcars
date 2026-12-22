/**
 * Car materials. All of them extend MeshPhysicalMaterial, so scene lights, shadows, env maps and the render pipeline's
 * chunk patches keep working. Pipeline contract: opaque car materials define `AG_GLOSS 0.0`, so the HDR alpha channel
 * (screen-space reflectivity) stays 0 on cars; they reflect through their env map instead. Transparent ones keep dst alpha.
 * `AG_CAR_RIG` (= the occlusion term) asks the pipeline for its camera-side key and rim light, see agCarRig in render/glsl/common.ts.
 */
import * as THREE from 'three';
import type { Livery } from '../core/types';
import { FRAG_PARS, LIVERY_PARS, VERT_MAIN, VERT_PARS, VERT_POST } from './glsl';
import { designOf, LAYERS } from './liveries';

export const EMIT = 12;
/** Emissive channels, indices match EMI in tools/blender/cars/mats.py. */
export const E = { tail: 1, brake: 2, head: 3, ring: 4, accent: 5, tread: 6, nozzle: 7, hud: 8, drl: 9, tail2: 10, white: 11 } as const;

export type CarUniforms = ReturnType<typeof makeUniforms>;
const v4s = (n: number) => Array.from({ length: n }, () => new THREE.Vector4());

export function makeUniforms(size: [number, number, number]) {
  return {
    uBase: { value: new THREE.Color() }, uAccent: { value: new THREE.Color() }, uInk: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uShift: { value: new THREE.Color() },
    uFin: { value: new THREE.Vector4() }, uCoat: { value: new THREE.Vector4() }, uDim: { value: new THREE.Vector3(size[0] / 2, size[1], size[2] / 2) },
    uTime: { value: 0 }, uDirt: { value: 0 }, uWheelC: { value: new THREE.Vector4(0, 0.36, 0, 0) },
    uLayA: { value: v4s(LAYERS) }, uLayB: { value: v4s(LAYERS) }, uLayC: { value: v4s(LAYERS) }, uLayD: { value: v4s(LAYERS) },
    uDecals: { value: null as THREE.Texture | null }, uDecDigit: { value: new THREE.Color() }, uDecPlate: { value: new THREE.Color() }, uDecText: { value: new THREE.Color() }, uDecalFit: { value: new THREE.Vector4(2.7, 1.1, 1.6, 0) },
    uEmi: { value: Array.from({ length: EMIT }, () => new THREE.Vector3()) },
    /** x ring motion blur 0..1, y heat 0..1, z drift tier light 0..1, w flicker */
    uDyn: { value: new THREE.Vector4(0, 0, 0, 1) },
    /** 1 solid .. 0 gone; only the `dissolving` variants read it. */
    uFade: { value: 1 },
  };
}

export function applyLivery(u: CarUniforms, l: Livery) {
  const d = designOf(l);
  u.uBase.value.set(l.base); u.uAccent.value.set(l.accent); u.uGlow.value.set(l.glow); u.uInk.value.set(d.ink); u.uShift.value.set(d.shift ?? l.base);
  const pick = (k: 'base' | 'accent' | 'ink' | undefined) => (k === 'base' ? l.base : k === 'ink' ? d.ink : l.accent);
  u.uDecDigit.value.set(pick(d.num.color)); u.uDecPlate.value.set(pick(d.num.plateColor)); u.uDecText.value.set(pick(d.print));
  const F: Record<Livery['finish'], [number, number, number, number, number, number, number, number]> = {
    //          metal rough flake pearl coat coatR weave flop
    gloss:     [0.00, 0.42, 0.00, 0.00, 1.0, 0.03, 0, 0.0],
    metallic:  [0.62, 0.38, 1.00, 0.10, 1.0, 0.03, 0, 0.38],
    pearl:     [0.38, 0.34, 0.45, 1.00, 1.0, 0.03, 0, 0.25],
    satin:     [0.45, 0.46, 0.20, 0.00, 0.35, 0.38, 0, 0.35],
    chrome:    [0.88, 0.15, 0.00, 0.12, 0.6, 0.03, 0, 0.1],
    carbon:    [0.10, 0.34, 0.00, 0.00, 1.0, 0.03, 1, 0.0],
  };
  const f = F[l.finish];
  u.uFin.value.set(f[0], f[1], f[2], f[3]); u.uCoat.value.set(f[4], f[5], f[6], f[7]);
  for (let i = 0; i < LAYERS; i++) {
    const y = d.layers[i], A = u.uLayA.value[i], B = u.uLayB.value[i], C = u.uLayC.value[i], D = u.uLayD.value[i];
    if (!y) { D.set(-1, 0, 0, 0); A.set(0, 0, 0, 0); B.set(0, 0, 0, 0); C.set(0, 0, 0, 1); continue; }
    A.set(...y.dir, y.off ?? 0); B.set(y.lo, y.hi, y.period ?? 0, y.duty ?? 0.5);
    C.set(...(y.mask ?? [0, 0, 0, 1])); D.set(y.color, y.mode ?? 0, y.ny?.[0] ?? -2, y.ny?.[1] ?? 2);
  }
}

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
const swap = (s: string, a: string, b: string) => { if (!s.includes(a)) throw new Error(`cars: missing chunk ${a}`); return s.replace(a, b); };

function vertex(s: Shader) {
  s.vertexShader = swap(s.vertexShader, '#include <common>', '#include <common>\n' + VERT_PARS);
  s.vertexShader = swap(s.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_MAIN);
  s.vertexShader = swap(s.vertexShader, '#include <project_vertex>', VERT_POST + '\n#include <project_vertex>');
}

const AO_APPLY = /* glsl */`
{
  float ndv = saturate(dot(geometryNormal, geometryViewDir));
  float ao = crAO;
  // bounce light keeps bright paint from going grey in the folds
  vec3 alb = material.diffuseColor; vec3 mb = max(vec3(ao), ((ao * (2.0404 * alb - 0.3324) + (-4.7951 * alb + 0.6417)) * ao + (2.7552 * alb + 0.6903)) * ao);
  reflectedLight.indirectDiffuse *= mb;
  reflectedLight.directDiffuse *= mix(1.0, ao, 0.45);
  reflectedLight.directSpecular *= smoothstep(0.05, 0.5, ao);
  float so = saturate(pow(ndv + ao, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + ao);
  reflectedLight.indirectSpecular *= so;
  clearcoatSpecularIndirect *= saturate(pow(saturate(dot(geometryClearcoatNormal, geometryViewDir)) + ao, 0.4) - 1.0 + ao) * smoothstep(0.0, 0.55, ao);
  clearcoatSpecularDirect *= smoothstep(0.1, 0.6, ao);
#ifdef CR_PAINT
  // the chase camera sees every deck at a grazing angle: hold the sky's veil back so the paint keeps its colour
  clearcoatSpecularIndirect *= 1.0 - 0.45 * pow(1.0 - saturate(dot(geometryClearcoatNormal, geometryViewDir)), 2.5);
#endif
}
`;

/** Sun glints on hair-thin bevels would flicker through the bloom: cap what a car can send out. */
const CALM = 'outgoingLight = min(outgoingLight, totalEmissiveRadiance + vec3(5.0));\n#include <opaque_fragment>';

export function paintMaterial(u: CarUniforms): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ name: 'car-paint', color: 0xffffff, roughness: 0.4, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.03 });
  m.defines = { ...m.defines, AG_GLOSS: '0.0', AG_CAR_RIG: 'crAO', CR_PAINT: '' };
  m.userData.ssrReflectivity = 0;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); vertex(s);
    let f = s.fragmentShader;
    f = swap(f, '#include <common>', '#include <common>\n' + FRAG_PARS + LIVERY_PARS);
    f = swap(f, '#include <color_fragment>', /* glsl */`
      crAO = saturate(vCrCol.a); /* slivers extrapolate past 0..1 */
      vec3 crN = normalize(vCrN);
      vec4 crL = crLivery(vCrP, crN);
      float crWeave = crL.a;
      float crNoV = saturate(dot(normalize(vNormal), normalize(vViewPosition)));
      vec3 crBody = crL.rgb;
      // pearl: the hue drifts towards the shift colour at grazing angles; metallic paint darkens there (flop)
      float crG = 1.0 - crNoV;
      crBody = mix(crBody, uShift * (0.35 + 0.9 * dot(crBody, vec3(0.3, 0.6, 0.1)) / max(dot(uShift, vec3(0.3, 0.6, 0.1)), 0.05) * 0.6), uFin.w * smoothstep(0.12, 0.90, crG) * 0.68);
      crBody *= 1.0 - uCoat.w * pow(crG, 1.6);
      vec4 crT = crTwill(vCrP, crN, 170.0);
      diffuseColor.rgb = mix(crBody, vec3(0.020, 0.021, 0.023) * crT.x + uBase * 0.03, crWeave);
      vec3 crFq = vCrP * 620.0; float crFpx = max(length(dFdx(crFq)), length(dFdy(crFq)));
      float crFlake = uFin.z * (1.0 - crWeave);
      float crFf = 1.0 - smoothstep(0.35, 1.5, crFpx);
      vec3 crFh = crHash3(floor(crFq)) - 0.5;`);
    f = swap(f, '#include <roughnessmap_fragment>', /* glsl */`
      float roughnessFactor = mix(uFin.y + crFlake * 0.05 * (1.0 - crFf), 0.34, crWeave);
      roughnessFactor -= crFlake * crFf * 0.14 * step(0.25, crFh.x);`);
    f = swap(f, '#include <metalnessmap_fragment>', /* glsl */`float metalnessFactor = mix(uFin.x, 0.0, crWeave);`);
    f = swap(f, '#include <normal_fragment_maps>', /* glsl */`
      normal = normalize(normal + crFh * (crFlake * crFf * 0.55) + normalMatrix * crT.yzw * (crWeave * 0.30));`);
    f = swap(f, 'void main() {', /* glsl */`
      uniform mat3 normalMatrix;
      void main() {`);
    f = swap(f, '#include <lights_physical_fragment>', /* glsl */`#include <lights_physical_fragment>
      material.clearcoat = max(uCoat.x, crWeave); material.clearcoatRoughness = max(mix(uCoat.y, 0.03, crWeave), 0.075) + min(geometryRoughness, 0.25);`);
    f = swap(f, '#include <aomap_fragment>', AO_APPLY);
    f = swap(f, '#include <opaque_fragment>', CALM);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'car-paint-1';
  return m;
}

export function techMaterial(u: CarUniforms): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ name: 'car-tech', color: 0xffffff, roughness: 0.5, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.05 });
  m.defines = { ...m.defines, AG_GLOSS: '0.0', AG_CAR_RIG: 'crAO' };
  m.userData.ssrReflectivity = 0;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); vertex(s);
    let f = s.fragmentShader;
    f = swap(f, '#include <common>', '#include <common>\n' + FRAG_PARS + /* glsl */`
      uniform vec3 uEmi[${EMIT}]; uniform vec4 uDyn; uniform vec4 uWheelC; uniform mat3 normalMatrix;
      float crCC = 0.0;`);
    f = swap(f, '#include <color_fragment>', /* glsl */`
      crAO = saturate(vCrCol.a); /* slivers extrapolate past 0..1 */
      int crPat = int(vCrMat.a * 255.0 + 0.5), crEm = int(vCrMat.b * 255.0 + 0.5);
      vec3 crN = normalize(vCrN);
      vec3 crSq = saturate(vCrCol.rgb); diffuseColor.rgb = crSq * crSq;
      float crRough = saturate(vCrMat.r), crMetal = saturate(vCrMat.g); vec3 crTilt = vec3(0.0);
      if (crPat == 1) { vec4 t = crTwill(vCrP, crN, 170.0); diffuseColor.rgb *= t.x; crTilt = t.yzw * 0.30; crCC = crRough < 0.45 ? 1.0 : 0.0; }
      else if (crPat == 2) { diffuseColor.rgb = uAccent; crCC = 0.8; }
      else if (crPat == 6) { diffuseColor.rgb = uInk; }
      else if (crPat == 7) { diffuseColor.rgb = uBase; crCC = 1.0; }
      else if (crPat == 3) {   // rubber: dusty tread, blacker sidewall
        float r = crNoise(vCrP * 60.0); diffuseColor.rgb *= 0.75 + 0.6 * r; crRough += 0.12 * (r - 0.5);
      } else if (crPat == 4) { crRough += 0.08 * (crNoise(vCrP * vec3(40.0, 260.0, 260.0)) - 0.5); }
      else if (crPat == 5) {   // heat-tinted titanium
        float ndv = saturate(dot(normalize(vNormal), normalize(vViewPosition)));
        float t = 0.35 + 0.9 * (1.0 - ndv) + 0.35 * crNoise(vCrP * 9.0);
        vec3 film = 0.5 + 0.5 * cos(6.2832 * (t + vec3(0.02, 0.18, 0.42)));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (0.45 + 1.35 * film), 0.75);
      } else if (crPat == 8) { // honeycomb mesh
        vec3 a = abs(crN); vec2 h = (a.y > a.x && a.y > a.z ? vCrP.xz : a.x > a.z ? vCrP.zy : vCrP.xy) * 58.0;
        float w = max(length(dFdx(h)), length(dFdy(h)));
        vec2 r = vec2(1.0, 1.7320508), g1 = mod(h, r) - r * 0.5, g2 = mod(h - r * 0.5, r) - r * 0.5; vec2 g = dot(g1, g1) < dot(g2, g2) ? g1 : g2;
        g = abs(g); float d = 0.5 - max(dot(g, normalize(r)), g.x);
        float wire = 1.0 - smoothstep(0.07, 0.07 + max(w, 0.02), d); wire = mix(wire, 0.3, smoothstep(0.4, 1.2, w));
        diffuseColor.rgb = mix(vec3(0.0015), vec3(0.055), wire); crMetal = wire * 0.6; crRough = mix(1.0, 0.45, wire); crAO *= mix(0.12, 1.0, wire);
      } else if (crPat == 9) { // racing suit: seams and a soft weave
        diffuseColor.rgb = mix(uInk, vec3(0.55), step(0.62, crNoise(vec3(abs(vCrP.x) * 9.0, floor(vCrP.y * 7.0), 1.0)))) * (0.8 + 0.4 * crNoise(vCrP * 220.0));
      }
      // tyres are in the shadow of their arches until they swing out
      if (crPat == 3 || crEm == 6) crAO *= mix(1.0, 0.30, smoothstep(0.02, 0.30, vCrB.y - uWheelC.y) * uWheelC.x * (1.0 - uWheelC.z));`);
    f = swap(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = saturate(crRough);');
    f = swap(f, '#include <metalnessmap_fragment>', 'float metalnessFactor = saturate(crMetal);');
    f = swap(f, '#include <normal_fragment_maps>', 'normal = normalize(normal + normalMatrix * crTilt);');
    f = swap(f, '#include <emissivemap_fragment>', /* glsl */`
      if (crEm > 0) {
        vec3 e = uEmi[min(crEm, ${EMIT - 1})];
        float ndv = saturate(dot(normalize(vNormal), normalize(vViewPosition)));
        if (crEm == 4) {        // wheel ring: six dashes that blur into a band with speed
          float s = abs(fract(vCrUv.x * 6.0) - 0.5) * 2.0, w = fwidth(vCrUv.x * 6.0) * 2.0;
          float seg = smoothstep(0.10 - w, 0.16 + w, s);
          e *= mix(mix(0.12, 1.0, seg), 0.9, uDyn.x);
        } else if (crEm == 7) { // nozzle throat: white-hot in the middle
          float hot = uDyn.y; e = mix(e, vec3(dot(e, vec3(0.5))) * vec3(1.15, 1.0, 0.85), hot * 0.65) * (0.55 + 0.45 * ndv);
        } else if (crEm == 8) { // instrument glow
          float row = floor(vCrP.y * 150.0), g = step(0.45, fract(vCrP.y * 150.0)) * step(abs(vCrP.x), 0.03 + 0.15 * crHash(vec3(row, 3.0, 7.0))); e *= 0.12 + g;
        } else if (crEm == 1) { // light blade: hot core, coloured edge
          e *= 0.55 + 0.75 * ndv * ndv;
        }
        totalEmissiveRadiance += e * uDyn.w;
        if (crEm != 6 && crEm != 7) diffuseColor.rgb = uGlow * 0.05;
        crCC = crEm == 6 ? 0.0 : 1.0;
      }`);
    f = swap(f, '#include <lights_physical_fragment>', /* glsl */`#include <lights_physical_fragment>
      material.clearcoat = crCC; material.clearcoatRoughness = 0.085 + min(geometryRoughness, 0.25);`);
    f = swap(f, '#include <aomap_fragment>', AO_APPLY);
    f = swap(f, '#include <opaque_fragment>', CALM);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'car-tech-1';
  return m;
}

/**
 * Turns a car material into its see-through variant: pixels drop out in a fine noise that the temporal filter blends into real transparency.
 * A separate material, because `discard` in the normal one would cost every car early depth rejection. `still`: fixed pattern, for tiers without that filter.
 */
export function dissolving(m: THREE.MeshPhysicalMaterial, u: CarUniforms, still: boolean): THREE.MeshPhysicalMaterial {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.name += '-fade';
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r); s.uniforms.uFade = u.uFade;
    s.fragmentShader = swap(s.fragmentShader, 'void main() {', /* glsl */`uniform float uFade;
      void main() {
        if (fract(52.9829189 * fract(dot(gl_FragCoord.xy${still ? '' : ' + mod(floor(uTime * 120.0), 64.0) * 5.588238'}, vec2(0.06711056, 0.00583715)))) > uFade) discard;`);
  };
  m.customProgramCacheKey = () => `${key}-fade${still ? 's' : ''}`;
  return m;
}

/** Canopy and lamp covers. Premultiplied output, so reflections stay full strength over clear glass. */
export function glassMaterial(u: CarUniforms): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ name: 'car-glass', color: 0x0a0c0f, roughness: 0.03, metalness: 0, transparent: true, depthWrite: false, clearcoat: 0, ior: 1.52 });
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); vertex(s);
    let f = s.fragmentShader;
    f = swap(f, '#include <common>', '#include <common>\n' + FRAG_PARS);
    f = swap(f, '#include <color_fragment>', /* glsl */`
      crAO = saturate(vCrCol.a); /* slivers extrapolate past 0..1 */ float crLens = step(0.5, vCrMat.b * 255.0);
      float crNoV = saturate(dot(normalize(vNormal), normalize(vViewPosition)));
      diffuseColor.rgb = mix(vec3(0.004, 0.0045, 0.005), vec3(0.0), crLens);`);
    f = swap(f, '#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= smoothstep(0.0, 0.5, crAO);');
    f = swap(f, '#include <opaque_fragment>', /* glsl */`
      float crTint = mix(0.60, 0.93, pow(1.0 - crNoV, 1.6));
      // a faint warm-cold coating, only visible in the reflection
      vec3 crCoat = mix(vec3(1.0), 0.75 + 0.5 * cos(6.2832 * (crNoV * 0.9 + vec3(0.62, 0.72, 0.88))), 0.35 * (1.0 - crLens));
      gl_FragColor = vec4(totalSpecular * crCoat * 1.15 + totalDiffuse, mix(crTint, 0.10, crLens));`);
    f = swap(f, '#include <premultiplied_alpha_fragment>', '');
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'car-glass-1';
  return m;
}
