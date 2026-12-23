import{a as e,c as t,i as n,o as r,s as i,u as a}from"./index-Mh_PGEW6.js";import{J as o,N as s,Q as c,T as l,Tt as u,Y as d,f,ft as p,ht as m,it as h,k as g,l as ee,mt as te,n as ne,ot as re,p as ie,pt as ae,q as oe,t as _,tt as se,wt as v,y}from"./three-CRiUyv6k.js";async function ce(e,t){let n=new ne;n.setMeshoptDecoder(_);let r=await n.parseAsync(await a(`cars/${e}.glb`,t),``),{bones:i,meta:o}=r.scene.userData;for(let e of o.nozzles)e.p3=[e.p[0],e.p[2],-e.p[1]];let s=[];return r.scene.traverse(e=>{let t=e;if(!t.isMesh)return;let n=t;for(;n&&!/^lod\d/.test(n.name);)n=n.parent;let r=Number(n?.name[3]??0),i=t.geometry,a=i.getAttribute(`position`).count,o=i.userData.cls??t.userData.cls??0;i.setAttribute(`aCol`,i.getAttribute(`_col`)),i.setAttribute(`aMat`,i.getAttribute(`_mat`)),i.setAttribute(`skinIndex`,i.getAttribute(`_bone`)),i.deleteAttribute(`_col`),i.deleteAttribute(`_mat`),i.deleteAttribute(`_bone`);let c=new Uint8Array(a*4);for(let e=0;e<c.length;e+=4)c[e]=255;i.setAttribute(`skinWeight`,new f(c,4,!0)),(s[r]??=[null,null,null])[o]=i}),{bones:i,meta:o,lods:s}}var b=[{id:`aurelle`,name:`Aurelle LM`,maker:`Vantreux`,tagline:`Low, long and slippery. Built to hold flat-out until something melts.`,stats:{speed:9,accel:6,handling:7,drift:5,weight:5},size:[2.04,1.13,5.1]},{id:`hadrian`,name:`Hadrian`,maker:`Okoro`,tagline:`All hips and torque. Points where it likes, arrives sideways, leaves first.`,stats:{speed:7,accel:7,handling:5,drift:9,weight:7},size:[2.12,1.22,4.75]},{id:`lancet`,name:`Lancet`,maker:`Kessig`,tagline:`A needle with four wheels attached. Weighs nothing, forgives nothing.`,stats:{speed:7,accel:9,handling:9,drift:6,weight:2},size:[2,1.12,5.3]},{id:`basalto`,name:`Basalto`,maker:`Mesa Norte`,tagline:`Desert-bred and hard to argue with. Other cars bounce off.`,stats:{speed:6,accel:8,handling:6,drift:6,weight:10},size:[2.18,1.66,4.6]},{id:`selkie`,name:`Selkie`,maker:`Skarne`,tagline:`Three hulls and a needle. Slips through air it has barely disturbed.`,stats:{speed:10,accel:7,handling:4,drift:3,weight:4},size:[2.1,1.08,5.25],unlock:{stars:6}},{id:`shrike`,name:`Shrike`,maker:`Togane`,tagline:`Built in a shed to climb one mountain. Nobody has told it the mountain is over.`,stats:{speed:5,accel:10,handling:8,drift:10,weight:3},size:[2.12,1.4,4.2],unlock:{stars:12}}];function le(e,t,n=20){let r=[],i=[],a=[],o=[0,.12,.35,.7,1];e.forEach((e,t)=>{let s=r.length/3;for(let t of o)for(let a=0;a<n;a++){let o=a/n*Math.PI*2;r.push(Math.cos(o),Math.sin(o),t),i.push(e.p[0],e.p[1],e.p[2],e.r)}let c=r.length/3;r.push(0,0,0,0,0,1),i.push(e.p[0],e.p[1],e.p[2],e.r,e.p[0],e.p[1],e.p[2],e.r);for(let e=0;e<o.length-1;e++)for(let t=0;t<n;t++){let r=(t+1)%n,i=s+e*n;a.push(i+t,i+r,i+n+r,i+t,i+n+r,i+n+t)}for(let e=0;e<n;e++){let t=(e+1)%n,r=s+(o.length-1)*n;a.push(c,s+t,s+e,c+1,r+e,r+t)}});let s=new ie;s.setAttribute(`position`,new g(r,3)),s.setAttribute(`aCtr`,new g(i,4)),s.setIndex(a),s.boundingSphere=new m(new v(0,.5,3),4);let c=new p({name:`car-flame`,defines:{AG_ADDITIVE:``},uniforms:t,transparent:!0,depthWrite:!1,side:0,blending:5,blendSrc:201,blendDst:201,blendSrcAlpha:200,blendDstAlpha:201,vertexShader:`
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
      }`,fragmentShader:`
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
      }`}),l=new d(s,c);return l.name=`car-flame`,l.renderOrder=12,l.castShadow=l.receiveShadow=!1,l}function x(){return{uGlowC:{value:new y},uTailC:{value:new y},uJetC:{value:new y},uHeadC:{value:new y(1,.93,.82)},uSize:{value:new u(1,2.4,0,0)},uAmt:{value:new u(1,0,0,0)},uRotor:{value:[new u,new u,new u,new u]},uShade:{value:1},uBend:{value:0},uCurl:{value:0}}}function S(e){let t=new h(1,1,8,16).rotateX(-Math.PI/2);t.boundingSphere=new m(new v,6);let n=new p({name:`car-pool`,uniforms:e,transparent:!0,depthWrite:!1,blending:5,blendSrc:201,blendDst:205,blendSrcAlpha:200,blendDstAlpha:201,vertexShader:`
      uniform vec4 uSize; uniform float uBend, uCurl, uShade; varying vec2 vP;
      void main() { vP = position.xz * vec2(7.0, 12.0) + vec2(0.0, -0.6); float a = uCurl * vP.x; vec4 mv = modelViewMatrix * vec4(vP.x * (1.0 - a * a / 6.0), 0.02 + 0.5 * uBend * vP.y * vP.y + 0.5 * a * vP.x * (1.0 - a * a / 12.0), vP.y, 1.0);
        mv.xyz *= 1.0 - mix(0.22, 0.04, uShade) / max(length(mv.xyz), 1.0); gl_Position = projectionMatrix * mv; }`,fragmentShader:`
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
      }`}),r=new d(t,n);return r.name=`car-pool`,r.renderOrder=-5,r.castShadow=r.receiveShadow=!1,r}var ue={aurelle:{top:[{x:0,z:-1.62,size:.3,dir:-1}],side:[{z:2.2,y:.915,size:.13},{z:-.02,y:.345,size:.17}],sideText:[{z:2.12,y:.6,size:.055,s:1},{z:.34,y:.375,size:.045,s:2},{z:-.42,y:.36,size:.045,s:0}]},hadrian:{top:[{x:0,z:-1.72,size:.24,dir:-1}],side:[{z:-.12,y:.42,size:.21}],topText:[{x:.8,z:1.76,size:.04,s:0},{x:-.8,z:1.76,size:.04,s:0}],sideText:[{z:-.13,y:.245,size:.045,s:1},{z:1.98,y:.735,size:.055,s:2}]},lancet:{top:[{x:0,z:-1.02,size:.17,dir:-1}],side:[{z:-.18,y:.485,size:.125}],sideText:[{z:.22,y:.44,size:.042,s:1},{z:1.62,y:.55,size:.045,s:2},{z:-.92,y:.385,size:.042,s:0}]},basalto:{side:[{z:.02,y:.735,size:.22}],sideText:[{z:-.42,y:.51,size:.055,s:0},{z:.32,y:.51,size:.055,s:2},{z:1.36,y:1.045,size:.055,s:1}]},selkie:{top:[{x:0,z:-2.16,size:.17,dir:-1}],side:[{z:.36,y:.43,size:.19}],sideText:[{z:1.86,y:.5,size:.05,s:0}],sideFrom:.5},shrike:{side:[{z:1.86,y:1.36,size:.27},{z:-.1,y:.63,size:.13}],topText:[{x:0,z:1.8,size:.075,s:0}],sideText:[{z:.665,y:.56,size:.032,s:1},{z:1.94,y:1.1,size:.055,s:2}],sideFrom:.4}},de=`
attribute vec4 aCol;
attribute vec4 aMat;
varying vec4 vCrCol; varying vec4 vCrMat; varying vec3 vCrP; varying vec3 vCrN; varying vec2 vCrUv; varying vec3 vCrB;
uniform vec4 uWheelC; // x track half width, y wheel centre height, z grav-lock, w unused
`,C=`
vCrCol = aCol; vCrMat = aMat; vCrP = position; vCrN = normal; vCrUv = uv;
`,et=`
vCrB = transformed;
`,w=`
varying vec4 vCrCol; varying vec4 vCrMat; varying vec3 vCrP; varying vec3 vCrN; varying vec2 vCrUv; varying vec3 vCrB;
uniform vec3 uBase; uniform vec3 uAccent; uniform vec3 uInk; uniform vec3 uGlow; uniform vec3 uShift;
uniform vec4 uFin;    // x metalness, y roughness, z flake, w pearl
uniform vec4 uCoat;   // x clearcoat, y coat roughness, z carbon weave 0/1, w edge darkening of the flop
uniform vec3 uDim;    // half width, height, half length
uniform float uTime;
uniform float uDirt;

float crHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec3 crHash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float crNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(crHash(i), crHash(i + vec3(1, 0, 0)), f.x), mix(crHash(i + vec3(0, 1, 0)), crHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(crHash(i + vec3(0, 0, 1)), crHash(i + vec3(1, 0, 1)), f.x), mix(crHash(i + vec3(0, 1, 1)), crHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}

float crSat(float x) { return clamp(x, 0.0, 1.0); }
float crAO = 1.0;

// 2x2 twill. Returns x = albedo factor, yzw = tangent-space tilt mapped to the projection axes.
vec4 crTwill(vec3 p, vec3 n, float scale) {
  vec3 a = abs(n); vec2 uv; vec3 ax, ay;
  if (a.y > a.x && a.y > a.z) { uv = p.xz; ax = vec3(1, 0, 0); ay = vec3(0, 0, 1); }
  else if (a.x > a.z) { uv = p.zy; ax = vec3(0, 0, 1); ay = vec3(0, 1, 0); }
  else { uv = p.xy; ax = vec3(1, 0, 0); ay = vec3(0, 1, 0); }
  uv = mat2(0.7071, -0.7071, 0.7071, 0.7071) * uv * scale;
  float px = max(length(dFdx(uv)), length(dFdy(uv)));
  float fade = 1.0 - smoothstep(0.18, 0.75, px);
  vec2 c = floor(uv), f = fract(uv) - 0.5;
  float over = step(1.5, mod(c.x + c.y, 4.0));
  vec2 t = over > 0.5 ? vec2(f.x * 1.5, 0.0) : vec2(0.0, f.y * 1.5);
  float strand = over > 0.5 ? 1.0 - 1.6 * f.x * f.x : 1.0 - 1.6 * f.y * f.y;
  float k = mix(0.72, 1.36, over) * strand;
  t = mat2(0.7071, 0.7071, -0.7071, 0.7071) * t;
  return vec4(mix(1.0, k, fade), (ax * t.x + ay * t.y) * fade);
}
`,T=`
#define CR_LAYERS 6
uniform vec4 uLayA[CR_LAYERS]; // dir.xyz (in |x|, y, z), offset
uniform vec4 uLayB[CR_LAYERS]; // lo, hi, repeat period, repeat duty
uniform vec4 uLayC[CR_LAYERS]; // mask dir.xyz, mask offset (kept where > 0)
uniform vec4 uLayD[CR_LAYERS]; // colour 0 base 1 accent 2 ink 3 carbon, mode, min normal.y, max normal.y
uniform sampler2D uDecals;
uniform vec3 uDecDigit; uniform vec3 uDecPlate; uniform vec3 uDecText;
uniform vec4 uDecalFit;        // half length, half width, height, 0 off / 1 + how far from the centre line side graphics start
float crEdge(float d) { float w = max(fwidth(d), 1e-5); return clamp(d / w + 0.5, 0.0, 1.0); }

// returns colour in rgb and the bare-carbon weight in a
vec4 crLivery(vec3 p, vec3 n) {
  vec3 q = vec3(abs(p.x) / uDim.x, p.y / uDim.y, p.z / uDim.z);
  vec4 col = vec4(uBase, uCoat.z);
  for (int i = 0; i < CR_LAYERS; i++) {
    vec4 A = uLayA[i], B = uLayB[i], C = uLayC[i], D = uLayD[i];
    if (D.x < -0.5) continue;
    float d = dot(q, A.xyz) + A.w;
    float m;
    if (D.y > 2.5) {            // topographic contours
      float h = crNoise(p * vec3(1.7, 2.6, 1.15) + 3.7) * 9.0 + d * 2.0;
      float f = abs(fract(h) - 0.5), w = fwidth(h);
      m = clamp((B.w * 0.5 - f) / max(w, 1e-4) + 0.5, 0.0, 1.0) * crEdge(d - B.x) * crEdge(B.y - d) * (1.0 - smoothstep(0.35, 0.9, w));
    } else if (D.y > 1.5) {     // halftone: dots that shrink along the direction
      vec3 a = abs(n); vec2 g = (a.y > a.x && a.y > a.z) ? p.xz : (a.x > a.z ? p.zy : p.xy);
      g = mat2(0.866, 0.5, -0.5, 0.866) * g / B.z; vec2 c = fract(g) - 0.5;
      float s = crSat((d - B.x) / (B.y - B.x)) * 0.76, w = fwidth(g.x) + fwidth(g.y);
      float dots = clamp((s - length(c)) / max(w * 0.7, 1e-4) + 0.5, 0.0, 1.0);
      m = mix(dots, crSat(s * s * 3.1), smoothstep(0.5, 1.2, w));
    } else {
      m = crEdge(d - B.x) * crEdge(B.y - d);
      if (B.z > 0.0) { float r = (d - B.x) / B.z, w = max(fwidth(r), 1e-5), f = fract(r); m *= clamp((B.w - f) / w + 0.5, 0.0, 1.0) * clamp(f / w + 0.5, 0.0, 1.0); }
    }
    m *= crEdge(dot(q, C.xyz) + C.w) * smoothstep(D.z - 0.04, D.z + 0.04, n.y) * smoothstep(D.w + 0.04, D.w - 0.04, n.y);
    vec4 t = D.x > 2.5 ? vec4(vec3(0.03), 1.0) : vec4(D.x > 1.5 ? uInk : D.x > 0.5 ? uAccent : uBase, 0.0);
    col = mix(col, t, m);
  }
  if (uDecalFit.w > 0.5) {
    vec2 uv = vec2(-1.0); float u = (p.z + uDecalFit.x) / (2.0 * uDecalFit.x);
    // side graphics: outer flanks, plus upright plates seen from inside; slopes that face the centre line
    // and the foot of a dorsal fin stay clean
    if (n.y > 0.52) uv = vec2(u, (p.x + uDecalFit.y) / (2.0 * uDecalFit.y) * 0.4);
    else if (abs(n.x) > (n.x * p.x < 0.0 ? 0.985 : 0.45) && (abs(p.x) > uDecalFit.w - 1.0 || p.y > 0.78)) uv = vec2(u, (n.x > 0.0 ? 0.7 : 1.0) - crSat(p.y / uDecalFit.z) * 0.3);
    vec2 dx = vec2(dFdx(p.z) / (2.0 * uDecalFit.x), 0.0), dy = vec2(dFdy(p.z) / (2.0 * uDecalFit.x), 0.0);
    if (n.y > 0.52) { dx.y = dFdx(p.x) / (2.0 * uDecalFit.y) * 0.4; dy.y = dFdy(p.x) / (2.0 * uDecalFit.y) * 0.4; }
    else { dx.y = -dFdx(p.y) / uDecalFit.z * 0.3; dy.y = -dFdy(p.y) / uDecalFit.z * 0.3; }
    vec3 t = textureGrad(uDecals, uv, dx, dy).rgb; float a = t.r + t.g + t.b;
    if (uv.x > 0.0 && uv.x < 1.0 && a > 0.004) col = mix(col, vec4((uDecDigit * t.r + uDecPlate * t.g + uDecText * t.b) / a, 0.0), min(a, 1.0));
  }
  return col;
}
`,E={tail:1,brake:2,head:3,ring:4,accent:5,tread:6,nozzle:7,hud:8,drl:9,tail2:10,white:11},D=e=>Array.from({length:e},()=>new u);function tt(e){return{uBase:{value:new y},uAccent:{value:new y},uInk:{value:new y},uGlow:{value:new y},uShift:{value:new y},uFin:{value:new u},uCoat:{value:new u},uDim:{value:new v(e[0]/2,e[1],e[2]/2)},uTime:{value:0},uDirt:{value:0},uWheelC:{value:new u(0,.36,0,0)},uLayA:{value:D(6)},uLayB:{value:D(6)},uLayC:{value:D(6)},uLayD:{value:D(6)},uDecals:{value:null},uDecDigit:{value:new y},uDecPlate:{value:new y},uDecText:{value:new y},uDecalFit:{value:new u(2.7,1.1,1.6,0)},uEmi:{value:Array.from({length:12},()=>new v)},uDyn:{value:new u(0,0,0,1)},uFade:{value:1}}}function nt(e,t){let n=i(t);e.uBase.value.set(t.base),e.uAccent.value.set(t.accent),e.uGlow.value.set(t.glow),e.uInk.value.set(n.ink),e.uShift.value.set(n.shift??t.base);let r=e=>e===`base`?t.base:e===`ink`?n.ink:t.accent;e.uDecDigit.value.set(r(n.num.color)),e.uDecPlate.value.set(r(n.num.plateColor)),e.uDecText.value.set(r(n.print));let a={gloss:[0,.42,0,0,1,.03,0,0],metallic:[.62,.38,1,.1,1,.03,0,.38],pearl:[.38,.34,.45,1,1,.03,0,.25],satin:[.45,.46,.2,0,.35,.38,0,.35],chrome:[.88,.15,0,.12,.6,.03,0,.1],carbon:[.1,.34,0,0,1,.03,1,0]}[t.finish];e.uFin.value.set(a[0],a[1],a[2],a[3]),e.uCoat.value.set(a[4],a[5],a[6],a[7]);for(let t=0;t<6;t++){let r=n.layers[t],i=e.uLayA.value[t],a=e.uLayB.value[t],o=e.uLayC.value[t],s=e.uLayD.value[t];r?(i.set(...r.dir,r.off??0),a.set(r.lo,r.hi,r.period??0,r.duty??.5),o.set(...r.mask??[0,0,0,1]),s.set(r.color,r.mode??0,r.ny?.[0]??-2,r.ny?.[1]??2)):(s.set(-1,0,0,0),i.set(0,0,0,0),a.set(0,0,0,0),o.set(0,0,0,1))}}var O=(e,t,n)=>{if(!e.includes(t))throw Error(`cars: missing chunk ${t}`);return e.replace(t,n)};function k(e){e.vertexShader=O(e.vertexShader,`#include <common>`,`#include <common>
`+de),e.vertexShader=O(e.vertexShader,`#include <begin_vertex>`,`#include <begin_vertex>
`+C),e.vertexShader=O(e.vertexShader,`#include <project_vertex>`,et+`
#include <project_vertex>`)}var A=`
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
`,rt=`outgoingLight = min(outgoingLight, totalEmissiveRadiance + vec3(5.0));
#include <opaque_fragment>`;function it(e){let t=new c({name:`car-paint`,color:0xffffff,roughness:.4,metalness:.5,clearcoat:1,clearcoatRoughness:.03});return t.defines={...t.defines,AG_GLOSS:`0.0`,AG_CAR_RIG:`crAO`,CR_PAINT:``},t.userData.ssrReflectivity=0,t.onBeforeCompile=t=>{Object.assign(t.uniforms,e),k(t);let n=t.fragmentShader;n=O(n,`#include <common>`,`#include <common>
`+w+T),n=O(n,`#include <color_fragment>`,`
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
      vec3 crFh = crHash3(floor(crFq)) - 0.5;`),n=O(n,`#include <roughnessmap_fragment>`,`
      float roughnessFactor = mix(uFin.y + crFlake * 0.05 * (1.0 - crFf), 0.34, crWeave);
      roughnessFactor -= crFlake * crFf * 0.14 * step(0.25, crFh.x);`),n=O(n,`#include <metalnessmap_fragment>`,`float metalnessFactor = mix(uFin.x, 0.0, crWeave);`),n=O(n,`#include <normal_fragment_maps>`,`
      normal = normalize(normal + crFh * (crFlake * crFf * 0.55) + normalMatrix * crT.yzw * (crWeave * 0.30));`),n=O(n,`void main() {`,`
      uniform mat3 normalMatrix;
      void main() {`),n=O(n,`#include <lights_physical_fragment>`,`#include <lights_physical_fragment>
      material.clearcoat = max(uCoat.x, crWeave); material.clearcoatRoughness = max(mix(uCoat.y, 0.03, crWeave), 0.075) + min(geometryRoughness, 0.25);`),n=O(n,`#include <aomap_fragment>`,A),n=O(n,`#include <opaque_fragment>`,rt),t.fragmentShader=n},t.customProgramCacheKey=()=>`car-paint-1`,t}function at(e){let t=new c({name:`car-tech`,color:0xffffff,roughness:.5,metalness:.5,clearcoat:1,clearcoatRoughness:.05});return t.defines={...t.defines,AG_GLOSS:`0.0`,AG_CAR_RIG:`crAO`},t.userData.ssrReflectivity=0,t.onBeforeCompile=t=>{Object.assign(t.uniforms,e),k(t);let n=t.fragmentShader;n=O(n,`#include <common>`,`#include <common>
`+w+`
      uniform vec3 uEmi[12]; uniform vec4 uDyn; uniform vec4 uWheelC; uniform mat3 normalMatrix;
      float crCC = 0.0;`),n=O(n,`#include <color_fragment>`,`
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
      if (crPat == 3 || crEm == 6) crAO *= mix(1.0, 0.30, smoothstep(0.02, 0.30, vCrB.y - uWheelC.y) * uWheelC.x * (1.0 - uWheelC.z));`),n=O(n,`#include <roughnessmap_fragment>`,`float roughnessFactor = saturate(crRough);`),n=O(n,`#include <metalnessmap_fragment>`,`float metalnessFactor = saturate(crMetal);`),n=O(n,`#include <normal_fragment_maps>`,`normal = normalize(normal + normalMatrix * crTilt);`),n=O(n,`#include <emissivemap_fragment>`,`
      if (crEm > 0) {
        vec3 e = uEmi[min(crEm, 11)];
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
      }`),n=O(n,`#include <lights_physical_fragment>`,`#include <lights_physical_fragment>
      material.clearcoat = crCC; material.clearcoatRoughness = 0.085 + min(geometryRoughness, 0.25);`),n=O(n,`#include <aomap_fragment>`,A),n=O(n,`#include <opaque_fragment>`,rt),t.fragmentShader=n},t.customProgramCacheKey=()=>`car-tech-1`,t}function ot(e){let t=new c({name:`car-glass`,color:658447,roughness:.03,metalness:0,transparent:!0,depthWrite:!1,clearcoat:0,ior:1.52});return t.blending=5,t.blendSrc=201,t.blendDst=205,t.blendSrcAlpha=200,t.blendDstAlpha=201,t.onBeforeCompile=t=>{Object.assign(t.uniforms,e),k(t);let n=t.fragmentShader;n=O(n,`#include <common>`,`#include <common>
`+w),n=O(n,`#include <color_fragment>`,`
      crAO = saturate(vCrCol.a); /* slivers extrapolate past 0..1 */ float crLens = step(0.5, vCrMat.b * 255.0);
      float crNoV = saturate(dot(normalize(vNormal), normalize(vViewPosition)));
      diffuseColor.rgb = mix(vec3(0.004, 0.0045, 0.005), vec3(0.0), crLens);`),n=O(n,`#include <aomap_fragment>`,`reflectedLight.indirectSpecular *= smoothstep(0.0, 0.5, crAO);`),n=O(n,`#include <opaque_fragment>`,`
      float crTint = mix(0.60, 0.93, pow(1.0 - crNoV, 1.6));
      // a faint warm-cold coating, only visible in the reflection
      vec3 crCoat = mix(vec3(1.0), 0.75 + 0.5 * cos(6.2832 * (crNoV * 0.9 + vec3(0.62, 0.72, 0.88))), 0.35 * (1.0 - crLens));
      gl_FragColor = vec4(totalSpecular * crCoat * 1.15 + totalDiffuse, mix(crTint, 0.10, crLens));`),n=O(n,`#include <premultiplied_alpha_fragment>`,``),t.fragmentShader=n},t.customProgramCacheKey=()=>`car-glass-1`,t}var j=()=>new v,M=e=>e<0?0:e>1?1:e,st=e=>(e=M(e))*e*e*(e*(e*6-15)+10),N=(e,t,n)=>st((e-t)/(n-t)),P=(e,t)=>1-Math.exp(-e*t),F=e=>(e=M(e),1+2.1*(e-1)**3+1.1*(e-1)**2),ct=j(),lt=j(),ut=j(),I=new re,L=new re,dt=new v(1,0,0),en=new v(0,1,0),tn=new v(0,0,1),nn=[new y(`#dff1ff`),new y(`#dff1ff`),new y(`#ffae2b`),new y(`#ff2f8e`)],rn=new y(1,1,1),an=new y(1,.045,.02),on=new y(1,.93,.84),sn=new y,R=new y;function cn(e,t,i,a){let{meta:c}=e,u=new s;u.name=`car-${t.id}`;let d=tt(c.size),f=[it(d),at(d),ot(d)],p=[it(d),at(d),ot(d)].map(e=>function(e,t,n){let r=e.onBeforeCompile,i=e.customProgramCacheKey();return e.name+=`-fade`,e.onBeforeCompile=(i,a)=>{r.call(e,i,a),i.uniforms.uFade=t.uFade,i.fragmentShader=O(i.fragmentShader,`void main() {`,`uniform float uFade;
      void main() {
        if (fract(52.9829189 * fract(dot(gl_FragCoord.xy${n?``:` + mod(floor(uTime * 120.0), 64.0) * 5.588238`}, vec2(0.06711056, 0.00583715)))) > uFade) discard;`)},e.customProgramCacheKey=()=>`${i}-fade${n?`s`:``}`,e}(e,d,a===`low`)),h=[...f,...p],g=[],ne=1,ie=new se,_={},ce=[],b=[];for(let t of e.bones){let e=new ee;e.name=t.name,e.position.set(t.p[0],t.p[1],t.p[2]),ie.add(e),_[t.name]=e,ce.push(e),b.push(new o().makeTranslation(-t.p[0],-t.p[1],-t.p[2]))}let de=new ae(ce,b),C=_.body;for(let e in _)e!==`body`&&!/^(hub|spin|blades|armA|armB)_/.test(e)&&C.add(_[e]);let et=new m(new v(0,c.size[1]*.45,0),c.size[2]*.62),w=e.lods.map((e,t)=>{let n=new s;return n.name=`lod${t}`,n.visible=t===0,e.forEach((e,t)=>{if(!e)return;let r=new te(e,f[t]);r.bindMode=l,r.bind(de,new o),r.boundingSphere=et,r.name=f[t].name,r.castShadow=t<2,r.receiveShadow=t<2,r.renderOrder=t===2?10:0,n.add(r),g.push([r,t])}),u.add(n),n}),T={uTime:{value:0},uThrust:{value:0},uLen:{value:1},uSeed:{value:Math.random()*10},uCore:{value:new y(1,1,1)},uTint:{value:new y(.3,.6,1)},uGain:{value:1}},D=le(c.nozzles.map(e=>({p:e.p3,r:e.r})),T,a===`low`?12:20);u.add(D);let k=x(),A=S(k);k.uSize.value.set(c.size[0]/2,c.size[2]/2,0,0),u.add(A);let rt=D.material,cn=A.material,z=c.wheels.map((e,t)=>({m:e,hub:_[`hub_${e.tag}`],spin:_[`spin_${e.tag}`],blades:_[`blades_${e.tag}`],armA:_[`armA_${e.tag}`],armB:_[`armB_${e.tag}`],front:t<2,rest:new v(e.p[0],e.p[2],-e.p[1]),phase:t*1.7})),ln=z.map(e=>new v(e.m.arm[0],e.m.arm[2],-e.m.arm[1])),un=z.map((e,t)=>new v(e.rest.x-e.m.side*e.m.w*.5,e.rest.y,e.rest.z).sub(ln[t]).normalize()),dn=c.nozzles.map(e=>({b:_[e.bone],z:e.p3[2]})),{wing:B,flapL:er,flapR:tr,head:nr,coverL:rr,coverR:ir}=_,ar=B?B.position.y:0,V={wheels:[j(),j(),j(),j()],exhausts:c.nozzles.map(j),tail:[j(),j()]},H={wheels:[j(),j(),j(),j()],exhausts:c.nozzles.map(e=>new v(...e.p3)),tail:c.tail.map(e=>new v(e[0],e[2],-e[1]))},U=0,W=0,or=0,sr=0,G=0,K=0,cr=0,lr=0,q=0,J=0,ur=0,Y=null,dr=a===`low`?512:a===`medium`?1024:2048,X=1,Z=0,ei=i,ti=j(),ni=new re,ri=0,Q=new y;function ii(e){Y?.dispose(),Y=r(ei,ue[t.id]??{},e),d.uDecals.value=Y,d.uDecalFit.value.set(n[0],n[1],n[2],1+(ue[t.id]?.sideFrom??.04))}function ai(e){ei=e,nt(d,e),ii(dr)}ai(i);let oi=d.uEmi.value,$=(e,t,n)=>{oi[e].set(t.r*n,t.g*n,t.b*n)};return{group:u,anchors:V,update:function(e,t,n){t=Math.min(t,.1),u.position.copy(e.pos),u.quaternion.copy(e.quat);let r=ti.distanceTo(e.pos);I.copy(ni).invert().multiply(e.quat),ti.copy(e.pos),ni.copy(e.quat);let i=e.grounded&&r>.05&&r<6?Math.max(-.03,Math.min(.045,2*I.x*Math.sign(I.w||1)*Math.sign(e.speed||1)/r)):0;ri+=(i-ri)*P(9,t);let a=e.gravLock,o=M(Math.abs(e.speed)/90),s=e.input,l=+(s.brake>.1&&e.speed>2);U+=(l-U)*P(l?26:12,t),W+=(Math.max(l*M(e.speed/25),0)-W)*P(l?13:7,t);let f=+(e.drift<0),p=+(e.drift>0);or+=(Math.max(f,l*.55)-or)*P(14,t),sr+=(Math.max(p,l*.55)-sr)*P(14,t);let m=e.boostVis;G+=(m-G)*P(m>G?20:6,t),K+=(Math.max(m,s.throttle*.12)-K)*P(10,t);let h=e.drift===0?0:Math.min(3,Math.floor(e.driftCharge));(h>q||e.drift===0)&&(q=h),J+=((e.drift===0?0:M(e.driftCharge*.9+.15))-J)*P(12,t),Z+=(e.steerVis-Z)*P(7,t),lr+=((a>.4?46+e.speed*.25:e.speed/.36*(1-a))-lr)*P(a>.4?4:9,t),cr=(cr+lr*t)%(Math.PI*200);let g=e.stunTime>0||e.empTime>0,ee=g?Math.sin(n*61)+Math.sin(n*37.7)>.4?.7:.06:1;X+=(ee-X)*P(g?60:8,t);let te=st(a)*c.gravLift,re=e.grounded?Math.sin(n*71+z[0].phase)*.0016*o:0;if(C.position.set(0,e.heave+te+re,0),C.rotation.set(e.pitch,0,-e.roll),B){let e=c.wing;B.rotation.x=-oe.degToRad(e.brake*F(W)*+(W>.01)+e.boost*G*(1-W)),B.position.y=ar+(e.rise??0)*F(Math.max(W,G*.5))}if(er&&tr){let e=-oe.degToRad(c.flap.drift);er.rotation.x=e*F(or)*+(or>.01),tr.rotation.x=e*F(sr)*+(sr>.01)}nr&&nr.rotation.set(-e.pitch*1.5-U*.1+G*.08,-Z*.3,-Z*.16);for(let e=0;e<dn.length;e++){let t=dn[e],r=.9+.42*K+(G>.05?Math.sin(n*90+e)*.006:0);t.b.scale.set(r,r,1-.18*K),t.b.position.z=t.z+.018*K}C.updateMatrix();let ae=N(a,0,.38),_=N(a,.18,.78),se=N(a,.62,1),v=N(a,.7,1);for(let t=0;t<4;t++){let r=z[t],i=r.m.side,s=r.m,c=s.fold,l=e.grounded?(-i*e.roll*.35+(r.front?1:-1)*e.pitch*.5)*(1-a):-.055*(1-a),u=e.grounded&&a<.5?Math.sin(n*47+r.phase*3)*.004*o:0,d=s.p[0]+i*((c.out??.24)*ae*(1-se)+(c.x??.17)*se),f=r.rest.y+l*.4+u,p=f+((c.y??.29)+Math.sin(n*3.1+r.phase)*.006*a-f)*_-.05*Math.sin(Math.PI*_)*(1-se);r.hub.position.set(d,p,r.rest.z+(c.z??0)*_);let m=r.front?-e.steerVis*.42*(1-_):0,h=-i*.02*(1-a);I.setFromAxisAngle(en,m),L.setFromAxisAngle(tn,-i*_*Math.PI*.5+h+a*Z*.1),r.hub.quaternion.copy(I).multiply(L);let g=-(e.wheelSpin*(1-ae))-i*cr*ae*(r.front?1:-1);I.setFromAxisAngle(dt,g),r.spin.position.copy(r.hub.position),r.spin.quaternion.copy(r.hub.quaternion).multiply(I),r.blades.position.copy(r.hub.position),r.blades.quaternion.copy(r.spin.quaternion);let ee=Math.max(.001,F(v)*+(v>.001));r.blades.scale.set(Math.max(.05,v),ee,ee),ct.copy(ln[t]).applyMatrix4(C.matrix),lt.set(-i*s.w*.5,0,0).applyQuaternion(r.hub.quaternion).add(r.hub.position),ut.copy(lt).sub(ct).normalize(),L.setFromUnitVectors(un[t],ut),r.armA.position.copy(ct),r.armA.quaternion.copy(L),r.armB.position.copy(lt),r.armB.quaternion.copy(L),H.wheels[t].set(d,0,r.rest.z),k.uRotor.value[t].set(d,r.rest.z,s.r,v*.9*X)}if(rr&&ir&&c.cover){let e=oe.degToRad(c.cover.open)*F(N(a,0,.42))*+(a>.001)+a*Z*.05;ir.rotation.z=e,rr.rotation.z=-e}ie.updateMatrixWorld(!0),R.copy(d.uGlow.value),q>0?sn.copy(nn[q]):sn.copy(R),d.uTime.value=n,d.uWheelC.value.set(1,z[2].rest.y,a,0),d.uDyn.value.set(M(o*2.2+a),M(.1+G),J,X),$(E.tail,R,3.4+G*2),$(E.tail2,R,1.1+U*1.5),Q.copy(an).lerp(R,(1-U)*.85),$(E.brake,Q,.35+U*8.5),$(E.head,on,7),$(E.drl,on,3.6),$(E.ring,R,1.7+a*3.4+G),$(E.tread,sn,.02+J*(q>0?4.5:1.2)+a*.09),$(E.white,rn,2);let y=e.boostKind;y===`drift1`?Q.copy(nn[1]).lerp(R,.35):y===`drift2`?Q.copy(nn[2]):y===`drift3`?Q.copy(nn[3]):Q.copy(R),$(E.nozzle,Q,(.35+s.throttle*.5+G*7)*(.92+.08*Math.sin(n*53))),$(E.accent,Q,.03+G*1.5),$(E.hud,R,.7);let ce=.1+s.throttle*.22,b=Math.max(ce,G);D.visible=D.material===rt&&ne>.5&&(ur<2||G>.05),T.uTime.value=n,T.uThrust.value=M(G*1.15),T.uLen.value=(.2+b*.55+G*1.55)*(.95+.05*Math.sin(n*41)+.04*Math.sin(n*97)),T.uTint.value.copy(Q),T.uCore.value.copy(Q).lerp(rn,.72),T.uGain.value=(.05+b*.9+G*1.3)*X;let le=Math.max(0,e.h-.02),x=u.userData.pool?1:1-M((Math.abs(e.speed)-6)/10);k.uShade.value=x,k.uBend.value=ri,k.uCurl.value=u.userData.curl??0,A.visible=A.material===cn&&le<2.4&&ur<2,A.position.y=-e.h,k.uSize.value.w=le+te,k.uGlowC.value.copy(q>0?sn:R),k.uTailC.value.copy(an).lerp(R,1-U),k.uJetC.value.copy(Q),k.uAmt.value.set(((.05+.6*J)*x+(.25+.25*x)*a)*X,(.035*x+U*(.3+.3*x))*X,G*(.15+.45*x),0),u.updateMatrixWorld();let S=u.matrixWorld;for(let e=0;e<4;e++)V.wheels[e].copy(H.wheels[e]).applyMatrix4(S);for(let e=0;e<V.exhausts.length;e++)V.exhausts[e].copy(H.exhausts[e]).applyMatrix4(C.matrix).applyMatrix4(S);V.tail[0].copy(H.tail[0]).applyMatrix4(C.matrix).applyMatrix4(S),V.tail[1].copy(H.tail[1]).applyMatrix4(C.matrix).applyMatrix4(S)},setLivery:ai,setEnvMap(e,t){for(let n of h){let r=n.envMap!==null;n.envMap=e,n.envMapIntensity=t,r!==(e!==null)&&(n.needsUpdate=!0)}},setFade(e){let t=e<.99,n=ne<.99;if(ne=e,d.uFade.value=e,t!==n)for(let[e,n]of g)e.material=t?p[n]:f[n]},setLod(e){ur=e;for(let t=0;t<w.length;t++)w[t].visible=t===Math.min(e,w.length-1);let t=Math.min(a===`low`?512:a===`medium`?1024:2048,e===0?2048:1024);t!==dr&&!(e>0&&dr<t)&&(dr=t,ii(t))},dispose(){Y?.dispose();for(let e of f)e.dispose();for(let e of p)e.dispose();de.dispose(),D.geometry.dispose(),D.material.dispose(),A.geometry.dispose(),A.material.dispose(),u.removeFromParent()}}}var z=new Map,ln=null,un={specs:b,liveries:t,load(t){return ln??=(async()=>{let n=b.map(()=>0),r=()=>t?.(n.reduce((e,t)=>e+t,0)/n.length);if(await Promise.all([e(),...b.map(async(e,t)=>{try{z.set(e.id,await ce(e.id,e=>{n[t]=e*.95,r()}))}catch(t){console.warn(`car ${e.id}:`,t)}n[t]=1,r()})]),!z.size)throw Error(`no car models could be loaded`)})().catch(e=>{throw ln=null,e})},create(e,t,n){let r=b.find(t=>t.id===e)??b[0],i=z.get(r.id);if(!i)throw Error(`car ${r.id} is not loaded`);return cn(i,r,t,n)}};export{un as carLibrary};