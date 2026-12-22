/** Dawn sky: sun behind far haze, belt of Venus opposite, lens clouds and cirrus lit from below, a fading aurora. */
import * as THREE from 'three';

export function makeSky(shared: Record<string, THREE.IUniform>, clouds: THREE.Texture | null): THREE.Object3D {
  const mat = new THREE.ShaderMaterial({
    name: 'borealSky', side: THREE.BackSide, depthWrite: false, uniforms: { agNoiseTex: shared.agNoiseTex, uClouds: { value: clouds } }, defines: { AURORA_STEPS: 10, HAS_CLOUDS: clouds ? 1 : 0 },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      #include <ag_common>
      varying vec3 vD; uniform sampler2D agNoiseTex; uniform sampler2D uClouds;
      float band(float x, float c, float w) { return exp(-agSq((x - c) / w)); }
      vec3 aurora(vec3 d) {
        float up = d.y + 0.05; if (up < 0.06) return vec3(0.0); vec3 s = vec3(0.0); float t = agTime.x, j = agDither(gl_FragCoord.xy);
        for (int i = 0; i < AURORA_STEPS; i++) {
          float h = (float(i) + j) / float(AURORA_STEPS), H = 1.0 + h * 0.85; vec2 p = d.xz / up * H; p = vec2(p.x * 0.80 + p.y * 0.60, -p.x * 0.60 + p.y * 0.80);
          vec4 w = textureLod(agNoiseTex, p * 0.035 + vec2(t * 0.0007, 0.0), 0.0); float x = p.y * 0.55 + (w.r - 0.5) * 3.6 + sin(p.x * 0.5 + t * 0.03) * 0.35;
          float ray = textureLod(agNoiseTex, vec2(p.x * 0.10 + w.g * 0.35 + t * 0.0024, 0.23), 0.0).b, c1 = exp(-agSq((x + 0.9) * 4.2)), c2 = exp(-agSq((x - 0.75) * 5.5)) * 0.6 + exp(-agSq((x - 2.7) * 3.4)) * 0.8 + exp(-agSq((x + 3.0) * 3.0)) * 0.9; float fold = smoothstep(0.25, 0.75, textureLod(agNoiseTex, vec2(p.x * 0.028 + 0.4, 0.61), 0.0).g);
          float e = (c1 + c2) * fold * (0.35 + 1.3 * smoothstep(0.35, 0.75, ray)); vec3 col = mix(vec3(0.10, 1.00, 0.56), vec3(0.95, 0.26, 0.74), smoothstep(0.12, 0.70, h));
          s += col * e * exp(-h * 1.7) * smoothstep(0.0, 0.08, h);
        }
        return s / float(AURORA_STEPS) * smoothstep(0.08, 0.20, up) * smoothstep(11.0, 3.6, length(d.xz) / up);
      }
      void main() {
        vec3 d = normalize(vD); float y = max(d.y, -0.02), mu = dot(d, agSunDir.xyz); vec2 sh = normalize(agSunDir.xz), dh = normalize(d.xz + 1e-5); float az = dot(sh, dh);
        float toSun = 0.5 + 0.5 * az, S = pow(toSun, 1.6);
        vec3 zen = vec3(0.055, 0.115, 0.300), mid = mix(vec3(0.165, 0.245, 0.480), vec3(0.330, 0.400, 0.600), S);
        // horizon: peach and gold by the sun, rose at the sides, earth shadow and belt of Venus opposite
        vec3 hor = mix(vec3(0.300, 0.330, 0.520), vec3(1.150, 0.560, 0.300), pow(toSun, 3.0)); hor = mix(hor, vec3(0.780, 0.440, 0.480), band(toSun, 0.52, 0.27) * 0.75);
        vec3 c = mix(mid, zen, smoothstep(0.10, 0.85, y)); float hz = exp(-y * mix(9.0, 6.5, S)); c = mix(c, hor, hz * mix(0.85, 0.95, S));
        float belt = band(y, 0.165, 0.085) * (1.0 - S) * 0.55; c = mix(c, vec3(0.640, 0.380, 0.500), belt); c = mix(c, vec3(0.170, 0.235, 0.420), band(y, 0.02, 0.055) * smoothstep(0.55, 0.1, toSun) * 0.55);
        // rose afterlight above the sun
        c += vec3(0.50, 0.17, 0.13) * band(y, 0.20, 0.13) * S * S * 0.55;
        vec3 sunC = agSunColor.rgb / 6.0; float m = max(mu, 0.0);
        c += sunC * (pow(m, 7.0) * 0.18 + pow(m, 48.0) * 0.42 + pow(m, 500.0) * 1.1);
        // stars, only high and away from the sun
        vec3 g = d * 260.0, id = floor(g), f = fract(g) - 0.5; float hs = agHash31(id); c += step(0.992, hs) * smoothstep(0.30, 0.0, length(f)) * smoothstep(0.35, 0.9, y) * (1.0 - S * 0.8) * (hs - 0.992) * 60.0 * vec3(0.8, 0.9, 1.0);
        vec3 au = aurora(d); c += au * vec3(0.85, 0.80, 0.85) * (1.0 - S * 0.62) * 5.6;
        // cirrus: long combed fibres
        float yy = max(d.y, 0.0) + 0.09; vec2 q = d.xz / yy; q = vec2(q.x * 0.6 + q.y * 0.8, -q.x * 0.8 + q.y * 0.6); vec2 drift = vec2(agTime.x * 0.0004, 0.0);
        vec4 w1 = texture(agNoiseTex, q * 0.022 + drift), w2 = texture(agNoiseTex, vec2(q.x * 0.020, q.y * 0.11) + w1.rg * 0.10 + drift * 2.0), w3 = texture(agNoiseTex, vec2(q.x * 0.075, q.y * 0.42) + w1.gr * 0.22 + drift * 3.0);
        float ci = smoothstep(0.42, 0.95, w2.r * 0.62 + w3.g * 0.38 + (w1.a - 0.4) * 0.28) * smoothstep(0.015, 0.10, d.y) * smoothstep(1.2, 0.35, d.y);
        vec3 cl = mix(vec3(0.50, 0.40, 0.56), vec3(1.25, 0.60, 0.42), S) + sunC * pow(m, 9.0) * 0.9; cl = mix(cl, vec3(0.42, 0.45, 0.62), smoothstep(0.25, 0.75, y) * 0.7); c = mix(c, cl, ci * 0.62);
        #if HAS_CLOUDS == 1
        { // baked lens clouds: r cover, g sun side, b depth
          vec2 uv = vec2(atan(d.x, -d.z) / 6.2831853 + 0.5, clamp(d.y / 0.62, 0.0, 1.0)); vec4 k = textureGrad(uClouds, uv + (w2.rg - 0.5) * vec2(0.020, 0.030) + (w3.gr - 0.5) * vec2(0.006, 0.012), vec2(dFdx(d.x), 0.0) * 0.16, vec2(0.0, dFdy(d.y)) * 1.6); float a = k.r * smoothstep(0.0, 0.01, d.y) * mix(1.0, smoothstep(0.25, 0.70, w3.r * 0.6 + w2.g * 0.4 + k.r * 0.35), 0.65) * 0.88;
          vec3 lit = mix(vec3(0.95, 0.44, 0.40), vec3(1.75, 0.92, 0.52), S), shd = mix(vec3(0.235, 0.250, 0.430), vec3(0.400, 0.330, 0.460), S); vec3 cc = mix(shd, lit, k.g) + sunC * pow(m, 14.0) * (1.0 - k.b) * 1.2; cc = mix(cc, hor, hz * 0.55); c = mix(c, cc, a);
          ci = max(ci, a);
        }
        #endif
        c += sunC * smoothstep(0.99986, 0.99993, mu) * 46.0 * (1.0 - ci * 0.7);
        if (d.y < 0.0) c = mix(c, hor * 0.8, clamp(-d.y * 12.0, 0.0, 1.0));
        gl_FragColor = vec4(c, 0.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(900, 5), mat), g = new THREE.Group(); g.add(m); return g;
}
