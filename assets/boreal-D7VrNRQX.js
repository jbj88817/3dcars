import{f as e,it as t,l as n}from"./index-Mh_PGEW6.js";import{Ct as r,Et as i,I as a,J as o,L as s,M as c,N as l,R as u,Tt as d,U as f,V as p,W as m,X as h,Y as g,_,_t as v,b as y,c as b,dt as x,f as S,ft as C,ht as w,it as T,k as E,lt as D,nt as O,ot as k,p as A,u as ee,wt as j,z as M}from"./three-CRiUyv6k.js";import{n as N}from"./pools-D-l1wZvG.js";var P=new r(.55,.83).normalize(),F=`
#include <ag_common>
uniform sampler2D agNoiseTex; const vec2 WIND = vec2(${P.x.toFixed(4)}, ${P.y.toFixed(4)}); const vec3 AMBER = vec3(1.0, 0.47, 0.15);
vec3 forward() { return -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); }
`,I=F+`#include <ag_soft>
`,L=(e=-1)=>{let t=new u;return t.setAttribute(`position`,new E([-1,e,0,1,e,0,-1,1,0,1,1,0],3)),t.setIndex([0,1,2,2,1,3]),t},R=(e,t,n,r)=>{e.setAttribute(t,new s(new Float32Array(n),r)),e.instanceCount=n.length/r};function z(e,t,n){let r=e.shared,i=new l,a=[],o=e.quality===`low`,s=e.track;i.name=`borealFx`;let c={agSceneDepth:r.agSceneDepth,agProjZ:r.agProjZ,agNoiseTex:r.agNoiseTex},d=(e,t,n,r,o,s={},l={})=>{let u=new C({...N,name:e,vertexShader:n,fragmentShader:r,uniforms:{...c,...s},...l}),d=new g(t,u);return d.name=e,d.frustumCulled=!1,d.renderOrder=o,d.layers.set(1),a.push(u),i.add(d),d};{let e=L();R(e,`aP`,t.glow.flatMap(e=>e.slice(0,4)),4),R(e,`aK`,t.glow.flatMap(e=>[e[4],e[5]]),2),d(`borealGlow`,e,F+`
      attribute vec4 aP; attribute vec2 aK; varying vec4 vL; varying vec3 vR; varying vec3 vI;
      void main() {
        vec3 d = aP.xyz - cameraPosition; float D = length(d), r = aP.w, k = aK.x; float fade = smoothstep(420.0, 260.0, D); if (fade <= 0.0 || dot(d, forward()) < -r) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        if (aK.y > 0.5 && aK.y < 1.5) { float t = agTime.x * 9.0 + aP.x; k *= 0.80 + 0.12 * sin(t) + 0.10 * sin(t * 2.3 + 1.0) + 0.06 * sin(t * 5.1); }
        vec3 X = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0])), Y = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1])); float grow = D > r * 1.2 ? D / sqrt(max(D * D - r * r, 1.0)) : 2.2;
        vec3 w = aP.xyz + (X * position.x + Y * position.y) * r * grow; vec4 c = projectionMatrix * viewMatrix * vec4(w, 1.0); vL = aP; vR = w - cameraPosition; vI = vec3(k * fade, aK.y, D); c.z = c.w * 0.0; gl_Position = c;
        #ifdef USE_REVERSED_DEPTH_BUFFER
          gl_Position.z = gl_Position.w * 0.9999;
        #else
          gl_Position.z = -gl_Position.w * 0.9999;
        #endif
      }`,I+`
      varying vec4 vL; varying vec3 vR; varying vec3 vI;
      void main() {
        vec3 rd = normalize(vR), F = forward(); float cz = dot(rd, F), z = agSceneZ(), t = z / max(cz, 0.05); vec3 P = cameraPosition + rd * t, q = vL.xyz - P; float d2 = dot(q, q), r2 = vL.w * vL.w; vec3 c = vec3(0.0); vec3 col = vI.y > 1.5 ? vec3(1.0, 0.80, 0.62) : AMBER;
        if (d2 < r2 && z < 2000.0) { vec3 dx = dFdx(P), dy = dFdy(P), n = normalize(cross(dx, dy)); if (dot(n, rd) > 0.0) n = -n; float w = 1.0 - d2 / r2, nl = max(0.0, dot(n, q) / sqrt(d2 + 1e-3) * 0.75 + 0.25); c += col * w * w * nl / (1.0 + d2 * 0.35) * 2.6; }
        // the lamp itself: a small halo in cold air
        float tl = dot(vL.xyz - cameraPosition, rd), m = length(cameraPosition + rd * tl - vL.xyz), px = vI.z * 2.0 / agRes.y, vis = smoothstep(-0.8, 0.4, t - tl + 0.4), h = exp(-m * 1.9) * 0.30 + 0.9 * exp(-m * m / (0.05 + px * px * 5.0)) * 0.6 + exp(-m * 0.75) * 0.05;
        c += col * h * vis * smoothstep(1.0, 0.7, m / vL.w) * 1.5; c *= vI.x * agFog(vL.xyz).a * smoothstep(0.6, 3.0, vI.z); gl_FragColor = vec4(c, clamp(agLuma(c) * 0.25, 0.0, 0.5));
      }`,6,{},{depthTest:!1})}{let e=L(0),n=[],r=[];for(let[e,i,a,o]of t.vents)n.push(e,i,a,o),r.push(130,34,Math.abs(e*7.3+a)%10,1);for(let[e,i,a]of t.chimneys)n.push(e,i,a,.35),r.push(15,3.2,Math.abs(e+a*3.1)%10,.7);if(!o)for(let e=0;e<7;e++)n.push(150,t.vents[0][1]-15.5,52-e*17,.5),r.push(12,3.6,e*1.7,.6);R(e,`aP`,n,4),R(e,`aQ`,r,4),d(`borealSteam`,e,F+`
      attribute vec4 aP; attribute vec4 aQ; varying vec2 vU; varying vec3 vW; varying vec4 vQ; varying vec2 vS;
      void main() {
        float y = position.y; vec3 base = aP.xyz + vec3(WIND.x, 0.0, WIND.y) * aQ.x * (0.10 * y + 0.62 * y * y) + vec3(0.0, aQ.x * (y - 0.28 * y * y), 0.0); vec3 V = normalize(cameraPosition - aP.xyz), ax = normalize(vec3(WIND.x * (0.10 + 1.24 * y), 1.0 - 0.56 * y, WIND.y * (0.10 + 1.24 * y))), X = normalize(cross(ax, V));
        float w = aP.w * 1.25 + aQ.y * pow(y, 0.75); vW = base + X * position.x * w; vU = vec2(position.x, y); vQ = aQ; vS = vec2(dot(agSunDir.xyz, X), dot(agSunDir.xyz, ax)); vQ.w = aP.w / w; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,I+`
      varying vec2 vU; varying vec3 vW; varying vec4 vQ; varying vec2 vS;
      float dens(vec2 u) {
        float y = u.y, t = agTime.x * 0.055 * 60.0 / (vQ.x + 30.0), s = vQ.y * 2.0 / vQ.x; vec2 q = vec2(u.x * s * 0.55 * (0.35 + y), pow(y, 0.8)) * 1.35 + vec2(vQ.z, -t * 1.6); vec4 a = texture(agNoiseTex, q * 0.55), b = texture(agNoiseTex, q * 1.7 + vec2(0.3, -t * 0.9)), c = texture(agNoiseTex, q * 4.3 + vec2(0.7, -t * 1.7));
        float n = a.r * 0.55 + b.r * 0.32 + c.g * 0.18, x = u.x + (a.g - 0.5) * 0.9 * smoothstep(0.0, 0.3, y); float body = 1.0 - x * x * 1.25; return clamp((body * 0.75 + n - 0.62 - y * 0.42) * 2.6, 0.0, 1.0);
      }
      void main() {
        float y = vU.y, d = dens(vU); if (d < 0.004) discard; vec2 st = vS * vec2(0.42, 0.075); float o = dens(vU + st) * 0.9 + dens(vU + st * 2.2) * 0.7, li = exp(-o * 1.5);
        float a = (1.0 - exp(-d * mix(3.4, 1.1, y))) * smoothstep(1.0, 0.55, y) * smoothstep(0.0, 0.012, y) * agSoft(vQ.y * 0.12 + 0.4); vec3 V = normalize(cameraPosition - vW); float fw = pow(max(dot(-V, agSunDir.xyz), 0.0), 6.0);
        vec3 c = agSunColor.rgb * (0.05 + 0.30 * li + 0.75 * fw * (1.0 - d * 0.6)) + agSky.rgb * 0.42 + agGround.rgb * 0.10; c = agApplyFog(c, vW); gl_FragColor = vec4(c * a, a);
      }`,2)}{let e=L(0);R(e,`aP`,t.fires.flatMap(e=>[e[0],e[1]+.55,e[2],e[0]*3.7%9]),4),d(`borealFire`,e,F+`attribute vec4 aP; varying vec3 vU; varying vec3 vW; void main() { vec3 V = cameraPosition - aP.xyz; vec3 X = normalize(vec3(V.z, 0.0, -V.x)); vW = aP.xyz + X * position.x * 0.62 + vec3(0.0, position.y * 1.75, 0.0); vU = vec3(position.xy, aP.w); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); if (dot(V, V) > 90000.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,I+`
      varying vec3 vU; varying vec3 vW;
      void main() {
        float y = vU.y, t = agTime.x; vec2 q = vec2(vU.x * 0.42 + vU.z, y * 0.46 - t * 0.95); float n = texture(agNoiseTex, q * 0.75).r * 0.6 + texture(agNoiseTex, q * 1.9 + 0.3).g * 0.4; float x = vU.x + (n - 0.5) * 1.3 * y; float b = (1.0 - x * x * (1.0 + 5.0 * y * y)) * (1.25 - y) - 0.10 + (n - 0.55) * 1.5 * (0.3 + y);
        float a = smoothstep(0.10, 0.62, b) * smoothstep(0.0, 0.06, y) * smoothstep(1.0, 0.8, y); vec3 c = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.62, 0.18), smoothstep(0.25, 1.0, b)) * (1.6 + 8.0 * smoothstep(0.3, 1.1, b)); c *= agFog(vW).a; gl_FragColor = vec4(c * a, a * 0.35);
      }`,3)}if(t.drift.length){let e=L(0),n=o?t.drift.filter((e,t)=>t%2==0):t.drift;R(e,`aP`,n.flatMap(e=>e.slice(0,3)),3),R(e,`aQ`,n.flatMap((e,t)=>[e[3],e[4],t*.618%1]),3),d(`borealDrift`,e,F+`
      attribute vec3 aP; attribute vec3 aQ; varying vec3 vU; varying vec3 vW; varying float vF;
      void main() {
        vec3 W = vec3(WIND.x, 0.0, WIND.y), V = cameraPosition - aP; float D = length(V); vF = smoothstep(900.0, 500.0, D) * smoothstep(6.0, 22.0, D) * (aQ.y < 3.2 ? 0.75 : 1.0); V /= D; vec3 Y = cross(V, W); Y = normalize(mix(vec3(0.0, 1.0, 0.0), Y * sign(Y.y + 1e-4), 0.35)); float x = position.x * 0.5 + 0.5;
        vW = aP + W * (x * aQ.x - 4.0) + Y * ((position.y - 0.28) * aQ.y * (0.35 + 1.1 * x)) + vec3(0.0, sin(agTime.x * 0.5 + aQ.z * 20.0) * 0.5 + x * aQ.y * 0.20, 0.0); vU = vec3(x, position.y, aQ.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); if (vF <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,I+`
      varying vec3 vU; varying vec3 vW; varying float vF;
      void main() {
        float t = agTime.x; vec2 q = vec2(vU.x * 1.1 - t * 0.42, vU.y * 0.9 + vU.x * 0.16) + vU.z * 7.0; vec4 a = texture(agNoiseTex, q * vec2(0.32, 0.42)), b = texture(agNoiseTex, q * vec2(0.8, 1.7) + vec2(-t * 0.13, 0.4)), c = texture(agNoiseTex, q * vec2(2.2, 5.0) + vec2(-t * 0.35, 0.1));
        float n = a.r * 0.5 + b.r * 0.35 + c.g * 0.25, gust = 0.55 + 0.45 * sin(t * 0.37 + vU.z * 31.0), y = vU.y - 0.30; float env = smoothstep(0.0, 0.05, vU.x) * smoothstep(1.0, 0.25, vU.x) * smoothstep(-0.30, 0.0, y) * smoothstep(0.70, 0.05, y + (a.g - 0.5) * 0.5);
        float d = clamp((n - 0.42) * 2.6, 0.0, 1.0) * env * gust; float al = d * 0.62 * vF * agSoft(3.5); vec3 V = normalize(cameraPosition - vW); float fw = pow(max(dot(-V, agSunDir.xyz), 0.0), 4.0); vec3 col = agSunColor.rgb * (0.14 + 0.8 * fw) + agSky.rgb * 0.45; col = agApplyFog(col, vW); gl_FragColor = vec4(col * al, al);
      }`,4)}{let e=[],t=[],i=[],a=[],o=[],c=s.features.zones,l=e=>c.find(t=>t.tag===e),u=l(`cave`),f=l(`pipe`),p=c.find(e=>e.kind===`gap`),m=c.find(e=>e.kind===`grav`),h=s.makeFrame(),g=new j,_=new j,v=[-1,-.85,-.6,-.3,0,.3,.6,.85,1],y=Math.floor(s.length/4),b=[],x=new j,S=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},C=-1;for(let e=0;e<y;e++){let t=e*s.length/y;s.frameAt(s.wrap(t),h),x.copy(h.u),s.frameAt(s.wrap(t+4),h);let n=Math.min(8,Math.max(1,Math.ceil(x.angleTo(h.u)/.012)));for(let t=0;t<n;t++)b.push((e+t/n)*s.length/y)}b.push(s.length);for(let n of b){let r=s.wrap(n);if(r>p.s0-26&&r<p.s1+4||r>f.s0-10&&r<f.s1+10){C=-1;continue}s.frameAt(r,h);let c=e.length/3,l=S(u.s0-10,u.s0+25,r)*(1-S(u.s1-25,u.s1+10,r)),d=S(m.s0-5,m.s0+30,r)*(1-S(m.s1-30,m.s1+5,r));for(let o of v)s.toWorld(r,o*(h.width/2-.02),.035,g,_),e.push(g.x,g.y,g.z),i.push(_.x,_.y,_.z),t.push(o*h.width/2,n,h.width/2,l),a.push(d);if(C>=0)for(let e=0;e<v.length-1;e++)o.push(C+e,C+e+1,c+e,c+e,C+e+1,c+e+1);C=c}let w=new A;w.setAttribute(`position`,new E(e,3)),w.setAttribute(`normal`,new E(i,3)),w.setAttribute(`aU`,new E(t,4)),w.setAttribute(`aG`,new E(a,1)),w.setIndex(o),d(`borealFrost`,w,`attribute vec4 aU; attribute float aG; varying vec4 vU; varying vec3 vW; varying vec3 vN; varying float vG; void main() { vU = aU; vG = aG; vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,`#include <ag_sun>
#include <ag_env>
uniform sampler2D agNoiseTex; uniform sampler2D uIceN; const vec2 WIND = vec2(`+P.x.toFixed(4)+`, `+P.y.toFixed(4)+`); const vec3 AMBER = vec3(1.0, 0.47, 0.15);
      varying vec4 vU; varying vec3 vW; varying vec3 vN; varying float vG;
      void main() {
        vec3 N = normalize(vN), V = cameraPosition - vW; float D = length(V); V /= D; float x = vU.x, s = vU.y, hw = vU.z, cave = vU.w, a = abs(x), e = hw - a, t = agTime.x, fine = 1.0 / (1.0 + D * 0.06); vec2 fw = vec2(fwidth(x), fwidth(s)) + 1e-4;
        vec4 n = texture(agNoiseTex, vec2(x * 0.11, s / 61.0)), m = texture(agNoiseTex, vec2(x * 0.62, s / 27.0)), k = texture(agNoiseTex, vU.xy * vec2(1.7, 0.36)), kk = texture(agNoiseTex, vU.xy * vec2(3.1, 1.9)), ic = texture(uIceN, vU.xy / vec2(5.0, 8.0));
        // packed snow along the kerb, dragged out into streaks by the cars, grain down to centimetres
        float reach = 0.35 + 2.1 * smoothstep(0.40, 0.72, n.r), fl = 1.0 - e / reach + (m.r - 0.5) * 1.5 + (k.g - 0.5) * 0.9 * fine + (kk.r - 0.5) * 0.7 * fine, fr = smoothstep(0.30, 0.55 + 0.35 * (1.0 - fine), fl) * (0.62 + 0.38 * smoothstep(0.5, 1.4, fl)) * smoothstep(reach * 1.6, reach * 0.7, e);
        // ribs that are not heated: feathered frost, crystals growing out into the lanes
        float ln = hw * 0.36, ds = a - ln, rag = (m.g - 0.5) * 1.3 + (k.r - 0.5) * 1.7 * fine + (kk.g - 0.5) * 1.3 * fine - ic.b * 0.9 * fine, rib = 1.0 - smoothstep(0.62, 0.92 + 0.8 * (1.0 - fine), abs(ds) * (0.85 - 0.15 * cave) + rag), bloom = smoothstep(0.50, 0.78, n.b * 0.55 + m.b * 0.30 + k.b * 0.15 + 0.07 * cave) * mix(0.40, 0.62, cave);
        float seam = smoothstep(0.05 + fw.y, 0.02, abs(fract(s / 18.0) - 0.5) * 18.0) * min(1.0, 0.10 / fw.y), slab = agHash21(vec2(floor(s / 18.0 + 0.5), a < ln ? 0.0 : sign(x))), veil = max(max(rib, bloom), seam * 0.7) * (0.52 + 0.30 * k.b + 0.55 * ic.b * fine + 0.16 * kk.b);
        // loose snow on the wind
        vec2 w = vec2(dot(vW.xz, WIND), dot(vW.xz, vec2(-WIND.y, WIND.x))); w.y += (texture(agNoiseTex, w * vec2(0.006, 0.010) - vec2(t * 0.03, 0.0)).g - 0.5) * 1.6; float q1 = texture(agNoiseTex, w * vec2(0.0065, 0.060) - vec2(t * 0.11, 0.0)).r, q2 = texture(agNoiseTex, w * vec2(0.012, 0.21) - vec2(t * 0.24, 0.0)).g, q3 = texture(agNoiseTex, w * vec2(0.10, 0.95) - vec2(t * 0.62, 0.3)).r, q4 = texture(agNoiseTex, w * 0.0045 - vec2(t * 0.02, 0.0)).r;
        float sn = smoothstep(0.10, 0.62, q1 * 0.42 + q2 * 0.26 + q3 * 0.34 + (q4 - 0.5) * 1.5 - 0.40) * (1.0 - cave) * 0.30 * smoothstep(260.0, 60.0, D);
        float sh = D < 260.0 ? agSunShadow(vW, N) : 1.0; vec3 lit = (agSunColor.rgb * sh * 0.50 * (1.0 - cave) + agAmbient(N) * 1.7 + agFxDiffuse(vW, N, 0.3)) / AG_PI;
        float al = clamp(fr * smoothstep(300.0, 120.0, D) + sn, 0.0, 0.8), av = clamp(veil, 0.0, 1.0) * mix(0.38, 0.50, cave) * (1.0 - al) + 0.10 * slab * (1.0 - veil);
        vec3 c = vec3(0.80, 0.85, 0.91) * lit * al + (vec3(0.62, 0.78, 0.88) * lit + vec3(0.050, 0.170, 0.215) * cave) * av;
        // copper filaments under the glaze of the lanes
        float lc = a < ln ? x : a - (ln + hw) * 0.5, gx = abs(fract(lc / 0.92 + 0.5) - 0.5) * 0.92, pz = abs(fract(s / 18.0) - 0.5) * 18.0, fil = smoothstep(0.014 + fw.x * 0.6, 0.0, gx) * min(1.0, 0.036 / fw.x) * smoothstep(1.32, 1.28, abs(lc)) * smoothstep(0.35, 0.5, pz); vec3 em = AMBER * fil * (0.22 + 0.55 * slab) * (1.0 - veil * 0.7);
        // marker lights set into the ribs; along the wall-ride a pulse runs ahead of the cars
        float per = 8.0, id = floor(s / per), odd = step(0.5, fract(id * 0.5)), pulse = vG * pow(fract(s / 128.0 - t * 1.25), 7.0); vec2 q = vec2(ds, (fract(s / per) - 0.5) * per), r = max(vec2(0.12, 0.20), fw * 0.85), p = q / r; vec3 lc3 = mix(AMBER, vec3(0.50, 0.90, 1.0), cave * odd);
        em += lc3 * (exp(-dot(p, p)) * min(1.0, 0.024 / (r.x * r.y)) * 7.0 + exp(-dot(q, q) * 1.1) * 0.24 + exp(-dot(q, q) * 0.16) * 0.045) * (0.65 + 2.6 * pulse) * (1.0 - odd * (1.0 - cave));
        // the way ahead on the wall: slim arrows of light under the ice
        float sl = (fract(s / 32.0) - 0.5) * 32.0 + a * 0.80, d1 = min(abs(sl), min(abs(sl + 1.5), abs(sl + 3.0) + 0.05)); em += vec3(0.42, 0.86, 1.0) * vG * smoothstep(0.17 + fw.y * 0.8, 0.10, d1) * min(1.0, 0.34 / fw.y) * smoothstep(3.5, 3.35, a) * (0.16 + 1.7 * pulse) * (0.75 + 0.5 * k.r);
        // the glaze mirrors the ice
        float NoV = max(dot(N, V), 0.0); em += agEnvRadiance(reflect(-V, N), 0.12) * (0.03 + 0.97 * pow(1.0 - NoV, 5.0)) * (1.0 - clamp(av * 1.6 + al, 0.0, 1.0)) * mix(0.10, 0.75, cave);
        al = al + av; if (al + agLuma(em) < 0.003) discard; vec4 fg = agFog(vW); gl_FragColor = vec4((c + em) * fg.a + fg.rgb * al, al);
      }`,1,{agShadow0:r.agShadow0,agShadow1:r.agShadow1,agShadow2:r.agShadow2,agEnv:r.agEnv,agEnvLod:r.agEnvLod,uIceN:n.uIceN},{polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-2,side:2})}{let e=s.features.zones.find(e=>e.tag===`pipe`),t=[],i=[],a=[],o=[],c=s.makeFrame(),l=new j,u=new j,f=Math.floor((e.s1-e.s0+60)/3);for(let n=0;n<=f;n++){let r=e.s0-30+n*3;s.frameAt(r,c);let d=Math.min(1,Math.min(n,f-n)/14);for(let e=0;e<=28;e++){let n=(e/28*2-1)*(c.width/2-.02);s.toWorld(r,n,.03,l,u),t.push(l.x,l.y,l.z),a.push(u.x,u.y,u.z),i.push(n,r,c.width/2,d)}if(n)for(let e=0;e<28;e++){let t=n*29+e,r=t-28-1;o.push(r,r+1,t,t,r+1,t+1)}}let p=new A;p.setAttribute(`position`,new E(t,3)),p.setAttribute(`normal`,new E(a,3)),p.setAttribute(`aU`,new E(i,4)),p.setIndex(o),p.computeBoundingSphere(),d(`borealPipe`,p,`attribute vec4 aU; varying vec4 vU; varying vec3 vW; varying vec3 vN; void main() { vU = aU; vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,`#include <ag_sun>
uniform sampler2D agNoiseTex; uniform sampler2D uIceN; uniform sampler2D uIceB;
      varying vec4 vU; varying vec3 vW; varying vec3 vN;
      void main() {
        vec3 V = cameraPosition - vW; float D = length(V); V /= D; vec3 N = normalize(vN); vec2 u = vU.xy / 12.0; vec4 n = texture(agNoiseTex, vU.xy / vec2(11.0, 48.0)), k = texture(agNoiseTex, vU.xy / 3.1);
        // clear blue ice, groomed: fine straight cuts, a few deep skate marks, rime towards the lip, lamps frozen in under the surface
        float side = smoothstep(0.20, 0.95, abs(vU.x) / vU.z), frost = smoothstep(0.58, 0.86, n.r * 0.50 + k.g * 0.24 + side * 0.36), wob = (n.g - 0.5) * 0.10, ga = vU.x * 2.6 + wob, gb = vU.x * 0.37 + wob * 2.0, fa = fwidth(ga), fb = fwidth(gb), ha = agHash11(floor(ga) + 31.0), hb = agHash11(floor(gb) + 7.0);
        float cut = smoothstep(0.30, 0.5, abs(fract(ga) - 0.5)) * (0.2 + 0.8 * ha) * smoothstep(0.55, 0.12, fa), deepc = smoothstep(0.5 - 0.045 - fb, 0.5, abs(fract(gb) - 0.5)) * step(0.45, hb) * smoothstep(0.30, 0.62, texture(agNoiseTex, vec2(hb * 9.0, vU.y / 90.0)).r);
        vec3 R = refract(-V, N, 1.0 / 1.31); vec4 p1 = texture(uIceN, u * 1.3 + R.xz * 0.05), p2 = texture(uIceB, u * vec2(0.7, 0.5) + R.xz * 0.11 + 0.4);
        vec3 deep = mix(vec3(0.020, 0.135, 0.245), vec3(0.075, 0.36, 0.49), side * 0.65 + p2.r * 0.45); deep *= 0.92 + 0.22 * cut; deep += p1.b * vec3(0.16, 0.30, 0.34) + p2.b * vec3(0.10, 0.22, 0.26); deep = mix(deep, vec3(0.56, 0.68, 0.76), max(frost * 0.62, deepc * 0.55));
        float sh = agSunShadow(vW, N), nl = max(dot(N, agSunDir.xyz), 0.0); vec3 c = deep / AG_PI * (agSunColor.rgb * sh * (nl * 0.42 + 0.06) + agAmbient(N) * 2.1 + agFxDiffuse(vW, N, 0.3)) + vec3(0.04, 0.24, 0.32) * agLuma(agSunColor.rgb) * sh * nl * 0.10;
        float ly = vU.y / 15.0, lx = abs(vU.x) - vU.z * 0.66; vec2 lq = vec2(lx, (fract(ly) - 0.5) * 15.0); float ld = dot(lq * vec2(1.0, 0.8), lq * vec2(1.0, 0.8)); c += vec3(1.0, 0.50, 0.17) * (exp(-ld * 0.55) * 0.55 + exp(-ld * 9.0) * 2.2 + 0.10 / (1.0 + ld * 0.35)) * (0.5 + 0.7 * p2.r + p1.b);
        float fr = pow(1.0 - max(dot(N, V), 0.0), 5.0); c += agSky.rgb * fr * 0.35; vec3 H = normalize(V + agSunDir.xyz); c += agSunColor.rgb * sh * pow(max(dot(N, H), 0.0), 180.0) * 1.2;
        float al = (0.62 + 0.20 * frost + 0.18 * side) * smoothstep(0.0, 1.0, vU.w) * smoothstep(0.25, 0.6, vU.w + (n.g - 0.5) * 0.8); c = agApplyFog(c, vW); gl_FragColor = vec4(c * al, al * 0.9);
      }`,1,{agShadow0:r.agShadow0,agShadow1:r.agShadow1,agShadow2:r.agShadow2,uIceN:n.uIceN,uIceB:n.uIceB},{polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-2,side:2}).frustumCulled=!0}let f={value:new j},m={value:1},h=new j(1e9,0,0);{let e=L(),t=o?500:1700,n=Array(t*4),r=1234567,i=()=>(r=r*0x41c64e6d+12345&0x7fffffff)/0x7fffffff;for(let e=0;e<t*4;e++)n[e]=i();R(e,`aR`,n,4),d(`borealSnow`,e,F+`
      attribute vec4 aR; uniform vec3 uVel; uniform float uAmount; varying vec2 vU; varying vec4 vC;
      void main() {
        bool dust = aR.w > 0.55; float box = dust ? 26.0 : mix(14.0, 46.0, fract(aR.w * 17.0)), t = agTime.x; vec3 cam = cameraPosition + forward() * box * 0.30; vec3 drift = dust ? vec3(WIND.x * 0.9, -0.12, WIND.y * 0.9) : vec3(WIND.x * 2.3, -0.75, WIND.y * 2.3); vec3 sway = vec3(sin(t * (0.6 + aR.x) + aR.y * 40.0), sin(t * 0.8 + aR.z * 30.0) * 0.4, cos(t * (0.5 + aR.z) + aR.x * 40.0)) * 0.4;
        vec3 p = cam + (fract((aR.xyz * box + drift * t * (0.8 + 0.4 * aR.y) + sway - cam) / box) - 0.5) * box, V = cameraPosition - p; float D = length(V); V /= D; float edge = smoothstep(0.5, 0.36, max(abs(p.x - cam.x), max(abs(p.y - cam.y), abs(p.z - cam.z))) / box) * smoothstep(0.7, 3.0, D);
        vec3 rel = (drift - uVel) * 0.0055; float L = length(rel), px = D * 2.0 / (projectionMatrix[1][1] * agRes.y), r = dust ? 0.0045 : 0.007 + 0.008 * aR.y, w = max(r, px * 0.62); vec3 dir = L > 1e-4 ? rel / L : vec3(0.0, 1.0, 0.0), X = normalize(cross(dir, V) + 1e-6); float fw = pow(max(dot(-V, agSunDir.xyz), 0.0), 3.0);
        float tw = pow(abs(sin(t * (1.6 + 2.2 * aR.x) + aR.y * 60.0)), 24.0), a = edge * uAmount * min(1.0, r / w * 1.4) / (1.0 + L * 0.5 / w * 0.12); vec3 c = dust ? agSunColor.rgb * (0.25 + 1.6 * fw) * (0.10 + 2.2 * tw) : agSunColor.rgb * (0.10 + 0.42 * fw) + agSky.rgb * 0.85 + vec3(0.02);
        vC = vec4(c, a * (dust ? 0.9 : 0.75)); vU = position.xy; if (a < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } gl_Position = projectionMatrix * viewMatrix * vec4(p + X * position.x * w - dir * position.y * (L * 0.5 + w), 1.0);
      }`,`varying vec2 vU; varying vec4 vC; void main() { float a = smoothstep(1.0, 0.15, length(vU)) * vC.a; gl_FragColor = vec4(vC.rgb * a, a * 0.5); }`,8,{uVel:f,uAmount:m})}{let e=new y(1,1,1,20,1,!0).translate(0,.5,0),t=new u;t.index=e.index,t.setAttribute(`position`,e.attributes.position);let n=[-216.3,152,-1933.7,13,-246,64,-1938,24,-296.3,148,-1981.7,8.5,-284,64,-1962,16],r=s.features.zones.find(e=>e.tag===`canyon`),i=s.makeFrame();for(let[e,t,a]of[[95,58,6],[215,66,8],[330,60,5],[455,70,9],[560,62,6],[690,66,7]]){s.frameAt(r.s0+e,i);let o=i.pos;n.push(o.x+19.78,o.y+t,o.z-41.4,a,o.x-3.87,o.y-1,o.z+8.1,a*1.9)}let a=new M(new Float32Array(n),8);t.setAttribute(`aA`,new p(a,4,0)),t.setAttribute(`aB`,new p(a,4,4)),t.instanceCount=n.length/8;let o=d(`borealShafts`,t,F+`attribute vec4 aA; attribute vec4 aB; varying vec3 vW; varying vec4 vA; varying vec4 vB; void main() { float y = position.y; vec3 c = mix(aB.xyz, aA.xyz, y); if (distance((aA.xyz + aB.xyz) * 0.5, cameraPosition) > 260.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vW = c + vec3(position.x, 0.0, position.z) * mix(aB.w, aA.w, y) * 1.25; vA = aA; vB = aB; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,I+`
      varying vec3 vW; varying vec4 vA; varying vec4 vB;
      void main() { // from the far wall of the beam towards the eye, stopped by the scene
        vec3 rd = normalize(vW - cameraPosition), ax = vA.xyz - vB.xyz; float far = min(length(vW - cameraPosition), agSceneZ() / max(dot(rd, forward()), 0.05)), H = ax.y; float s = 0.0, j = agDither(gl_FragCoord.xy); const int N = 8; float len = min(far, 90.0), t0 = far - len;
        for (int i = 0; i < N; i++) { vec3 p = cameraPosition + rd * (t0 + len * (float(i) + j) / float(N)); float y = (p.y - vB.y) / H; if (y < 0.0 || y > 1.0) continue; vec2 c = vB.xz + ax.xz * y; float r = mix(vB.w, vA.w, y), q = length(p.xz - c) / r; float n = texture(agNoiseTex, vec2(atan(p.z - c.y, p.x - c.x) * 0.45, y * 0.05 + agTime.x * 0.002)).b * 0.9 + texture(agNoiseTex, p.xz * 0.02 + vec2(agTime.x * 0.004, p.y * 0.012)).r * 0.5; s += smoothstep(1.0, 0.45, q) * (0.35 + 0.65 * y) * (0.25 + n); }
        s *= len / float(N); bool cat = vA.y > 140.0 && vA.w > 8.0 && vB.y < 64.5; float a = 1.0 - exp(-s * (cat ? 0.024 : 0.012)); vec3 c = cat ? vec3(0.62, 0.90, 1.02) * 1.65 + vec3(0.70, 0.38, 0.26) * smoothstep(0.2, 1.0, (vW.y - vB.y) / H) : mix(vec3(0.42, 0.72, 0.95), vec3(1.30, 0.66, 0.46), smoothstep(0.05, 0.75, (vW.y - vB.y) / H)) * 0.95; gl_FragColor = vec4(c * a, a * 0.35);
      }`,5,{},{side:1,depthTest:!1});o.name=`shafts`}let _=s.features.zones.find(e=>e.tag===`cave`),v=s.features.zones.find(e=>e.tag===`canyon`),b=new j,x=i.getObjectByName(`shafts`);return{group:i,update(e,t,n,r){b.setFromMatrixPosition(n.matrixWorld),h.x<1e8&&e>1e-4&&(f.value.subVectors(b,h).divideScalar(e),f.value.lengthSq()>4e4&&f.value.set(0,0,0)),h.copy(b);let i=r?r.cars[r.playerIndex].s:0,a=i>_.s0+15&&i<_.s1-5;m.value+=((a?.12:1)-m.value)*Math.min(1,e*3),x.visible=b.distanceToSquared(te)<25600||i>v.s0-260&&i<v.s1},dispose(){a.forEach(e=>e.dispose()),i.traverse(e=>e.geometry?.dispose())}}}var te=new j(-250.3,88,-1941.7),B=`
uniform sampler2D uIn; uniform sampler2D uOut; uniform vec4 uInR; uniform vec4 uOutR; uniform sampler2D uSnow;
// baked at 2 m near the circuit, 8 m in the ranges: rg = normal xz, b = long sun shadow, a = sky visibility
vec4 landMap(vec3 P) {
  vec2 a = (P.xz - uInR.xy) * uInR.zw, e = min(a, 1.0 - a); float k = smoothstep(0.0, 0.02, min(e.x, e.y));
  vec4 o = k < 1.0 ? texture(uOut, (P.xz - uOutR.xy) * uOutR.zw) : vec4(0.0);
  return k > 0.0 ? mix(o, texture(uIn, a), k) : o;
}
vec3 landNormal(vec4 m) { vec2 q = m.rg * 2.0 - 1.0; return normalize(vec3(q.x, sqrt(max(0.02, 1.0 - dot(q, q))), q.y)); }
`,V=`
vec3 snowDetail(vec3 P, vec3 N, float dist, out float shade) {
  vec4 a = texture(uSnow, P.xz * mat2(0.8, -0.6, 0.6, 0.8) / 23.0), b = texture(uSnow, P.xz * mat2(0.94, 0.34, -0.34, 0.94) / 6.1); float k1 = 1.0 / (1.0 + dist * 0.006), k2 = 1.0 / (1.0 + dist * 0.05);
  vec2 s = (a.rg - 0.5) * 0.95 * k1 + (b.rg - 0.5) * 0.45 * k2; shade = mix(1.0, 0.72 + 0.56 * a.b, k1);
  s = mat2(0.8, 0.6, -0.6, 0.8) * s; return normalize(N - vec3(s.x, 0.0, s.y));
}
// one glint per cell and level; the level follows the pixel footprint so the grid never undersamples
float glints(vec3 P, vec3 V, float dist) {
  float px = dist * 2.4 / agRes.y, lv = max(0.0, log2(max(px, 1e-4) / 0.011)), l0 = floor(lv), f = lv - l0, s = 0.0;
  for (int i = 0; i < 2; i++) {
    float c = 0.028 * exp2(l0 + float(i)); vec2 q = P.xz / c, id = floor(q), h = agHash22(id + 17.0 * (l0 + float(i))); vec2 o = fract(q) - 0.25 - 0.5 * h; float d = smoothstep(0.32, 0.05, length(o));
    vec3 n = normalize(vec3(agHash21(id + 3.7) - 0.5, 0.55, agHash21(id + 9.1) - 0.5)); vec3 H = normalize(V + agSunDir.xyz); s += d * smoothstep(0.988, 0.9995, dot(n, H)) * (i == 0 ? 1.0 - f : f);
  }
  return s * exp(-dist * 0.012);
}
vec3 snowLight(vec3 P, vec3 N, vec3 Ng, vec3 V, float lit, float ao, float shade, float dist) {
  float nl = dot(N, agSunDir.xyz), w = max(0.0, (nl + 0.12) / 1.12); vec3 alb = vec3(0.80, 0.845, 0.90) * shade;
  vec3 sun = agSunColor.rgb * mix(w, w * w * (3.0 - 2.0 * w), 0.25) * lit;
  // light scattered out of lit crests reddens at the terminator
  sun += agSunColor.rgb * vec3(0.30, 0.10, 0.06) * exp(-agSq((nl - 0.02) * 9.0)) * lit * 0.5;
  vec3 amb = (agAmbient(N) + AG_PI * agEnvIrradiance(N) * 0.85) * ao; amb *= mix(vec3(0.78, 0.92, 1.14), vec3(1.0), ao);
  vec3 c = alb / AG_PI * (sun + amb + agFxDiffuse(P, N, 0.35));
  // grazing sheen towards the sun
  float g = pow(1.0 - max(dot(N, V), 0.0), 4.0) * pow(max(dot(-V, agSunDir.xyz), 0.0), 3.0); c += agSunColor.rgb * g * 0.10 * lit;
  return c + agSunColor.rgb * glints(P, V, dist) * lit * 2.2;
}
`,H=`
uniform sampler2D uIceN; uniform sampler2D uIceB;
struct IceOut { vec3 c; float gloss; };
const vec3 LAMP = vec3(1.0, 0.50, 0.17);
vec3 iceAbsorb(float m) { return exp(-vec3(0.400, 0.078, 0.040) * m); }
IceOut iceShade(vec3 P, vec3 Ng, vec3 V, vec4 d, vec4 j, float lit, float dist) {
  vec3 an = abs(Ng); bool sx = an.x > an.z; vec2 uv = (sx ? P.zy : P.xy) / 15.0;
  if (an.y > 0.75) uv = P.xz / 15.0;
  vec3 Tu = sx ? vec3(0, 0, 1) : vec3(1, 0, 0); if (an.y > 0.75) Tu = vec3(1, 0, 0); Tu = normalize(Tu - Ng * dot(Tu, Ng)); vec3 Tv = normalize(cross(Ng, Tu)); if (Tv.y < 0.0) Tv = -Tv;
  float near = 1.0 / (1.0 + dist * 0.030), mid = 1.0 / (1.0 + dist * 0.010), conv = j.y * 2.0 - 1.0, fall = j.w;
  vec4 n1 = texture(uIceN, uv), n2 = vec4(0.5, 0.5, 0.0, 0.0), b1 = texture(uIceB, uv * vec2(0.6, 1.0)), nz = texture(agNoiseTex, uv * 0.31 + 0.17), fl = vec4(0.5), fm = vec4(0.5); vec2 gx = dFdx(uv), gy = dFdy(uv);
  if (dist < 260.0) n2 = textureGrad(uIceN, uv.yx * 3.7 + 0.37, gx.yx * 3.7, gy.yx * 3.7);
  if (fall > 0.004) { fl = textureGrad(agNoiseTex, vec2(uv.x * 0.55, uv.y * 0.10) + 0.2, gx * vec2(0.55, 0.10), gy * vec2(0.55, 0.10)); fm = textureGrad(agNoiseTex, vec2(uv.x * 1.9, uv.y * 0.22) + 0.6, gx * vec2(1.9, 0.22), gy * vec2(1.9, 0.22)); }
  vec2 sl = (n1.rg - 0.5) * 0.70 * mid * (1.0 - fall * 0.7) + (n2.rg - 0.5) * 0.40 * near; sl.x += ((fl.b - 0.5) * 1.1 + (fm.b - 0.5) * 0.45 * mid) * fall; vec3 N = normalize(Ng - Tu * sl.x - Tv * sl.y);
  float NoV = max(dot(N, V), 0.03);
  // look into the volume: refracted ray in the tangent frame, planes at two depths
  vec3 R = refract(-V, normalize(mix(Ng, N, 0.6)), 1.0 / 1.31); vec2 r = clamp(vec2(dot(R, Tu), dot(R, Tv)) / max(0.25, -dot(R, Ng)), -1.6, 1.6);
  vec4 p1 = texture(uIceN, uv * 0.93 + r * 0.045 + 0.13), p2 = texture(uIceN, uv.yx * 0.61 + r.yx * 0.085 + 0.53), q1 = texture(uIceB, uv * vec2(0.45, 0.8) + r * 0.07 + 0.3);
  // annual layers: long level bands, warped, some clear and dark, some full of air
  float yy = P.y + (nz.r - 0.5) * 7.0 + (b1.r - 0.5) * 1.4, band = texture(agNoiseTex, vec2(0.37, yy * 0.021)).r * 0.6 + texture(agNoiseTex, vec2(0.81, yy * 0.083)).g * 0.4;
  float milk = smoothstep(0.40, 0.72, band + (q1.r - 0.5) * 0.20 + (q1.g - 0.5) * 0.15); milk = mix(milk, smoothstep(0.30, 0.78, fl.b * 0.80 + fm.b * 0.25), fall * 0.85);
  float back = pow(max(dot(-V, agSunDir.xyz), 0.0), 3.0); vec3 sk = agSky.rgb + AG_PI * agEnvIrradiance(vec3(0, 1, 0)) * 0.8; sk = mix(vec3(agLuma(sk)), sk, 0.45) * vec3(0.86, 1.02, 1.04);
  float edge = smoothstep(0.06, 0.50, conv), hollow = smoothstep(0.02, -0.45, conv), thin = clamp(1.0 - d.y + edge * 0.45 - hollow * 0.25 + (nz.g - 0.5) * 0.5, 0.0, 1.0 - 0.35 * fall);
  vec3 sunI = agLuma(agSunColor.rgb) * vec3(0.66, 0.84, 1.06);   // light inside the ice has lost its warmth
  float path = mix(8.6, 0.9, thin) * (1.18 - 0.55 * milk) * (0.80 + 0.22 / (0.35 + NoV));
  vec3 arrive = sk * (0.42 + 0.75 * d.x + 1.5 * d.z * (1.0 - 0.55 * fall)) + sunI * d.z * (1.0 - 0.6 * fall) * (0.30 + 1.3 * back) * (0.35 + 0.65 * lit);
  // the cathedral: daylight from its two openings, the glow of the camp on the floor
  float cv = 1.0 - smoothstep(118.0, 135.0, length((P - vec3(-250.3, 88.0, -1941.7)) * vec3(1.0, 1.1, 1.0))); vec3 camp = vec3(0.0);
  if (cv > 0.0) {
    vec3 a = vec3(-228.0, 96.0, -1935.0) - P, b = vec3(-290.0, 98.0, -1970.0) - P, f = vec3(-256.0, 70.0, -1944.0) - P; float la = dot(a, a), lb = dot(b, b), lf = dot(f, f);
    arrive += vec3(0.62, 0.92, 1.10) * cv * (2.6 * (0.45 + 0.55 * max(dot(Ng, a) / sqrt(la), 0.0)) / (1.0 + la / 2300.0) + 1.3 * (0.45 + 0.55 * max(dot(Ng, b) / sqrt(lb), 0.0)) / (1.0 + lb / 1200.0)) * (0.35 + 0.8 * thin); camp = LAMP * cv * 1.5 * (0.25 + 0.75 * max(dot(N, f) / sqrt(lf), 0.0)) / (1.0 + lf / 700.0);
  }
  float facet = 0.78 + 0.62 * max(dot(Ng, normalize(vec3(agSunDir.x, 1.1, agSunDir.z))), 0.0) + 0.16 * max(Ng.y, 0.0); facet = mix(facet, 1.0, 0.45 * cv + 0.5 * fall);
  vec3 body = facet * iceAbsorb(path) * arrive * (0.30 + 0.42 * milk + 0.18 * thin + 0.42 * fall * (0.4 + 0.6 * milk));
  #ifndef LOOSE
  // light travels far inside the glacier: where little sky arrives, veins and thin edges glow by themselves, in large uneven patches
  { float rift = 1.0 - smoothstep(0.30, 0.95, d.x), vein = smoothstep(0.40, 0.72, texture(agNoiseTex, uv * 0.085 + 0.41).r * 0.65 + texture(agNoiseTex, uv * 0.21 + r * 0.03).b * 0.35), rim = edge * edge * (1.0 - fall * 0.5); vec3 deepc = mix(vec3(0.010, 0.120, 0.245), vec3(0.020, 0.330, 0.430), vein);
    body += rift * (deepc * (0.20 + 0.95 * vein) * (0.45 + 0.75 * milk) + vec3(0.050, 0.470, 0.560) * thin * thin * (0.12 + 0.75 * vein) + vec3(0.30, 0.95, 1.05) * rim * (0.10 + 0.40 * vein) + vec3(0.12, 0.62, 0.74) * p1.b * vein * 0.40) * (1.0 + 0.25 * cv); }
  #endif
  // fracture planes flash where they face the light
  float cr = mix(0.25, 1.0, mid); vec3 fr = (p1.b * 0.30 * iceAbsorb(1.3) + p2.b * 0.20 * iceAbsorb(3.0)) * arrive * 0.6 * cr; fr += smoothstep(0.72, 0.98, p1.r) * smoothstep(0.35, 0.9, p1.g) * iceAbsorb(1.6) * arrive * 0.20;
  fr += q1.b * iceAbsorb(2.0) * arrive * 0.24 * cr + b1.b * arrive * 0.15 * cr; fr *= facet;
  // frosted skin: ledges, worn edges, drifts of rime
  float rime = nz.r * 0.55 + b1.r * 0.45, frost = clamp(0.04 + 0.80 * smoothstep(0.12, 0.62, mix(N.y, Ng.y, 0.6) + (rime - 0.5) * 0.55) + 0.70 * edge * smoothstep(0.25, 0.70, rime) + 0.22 * milk * smoothstep(0.25, 0.75, rime) + 0.20 * n1.b * mid + 0.22 * fall * smoothstep(0.35, 0.75, fl.b * 0.6 + fm.b * 0.4) + lit * (0.16 + 0.16 * smoothstep(0.25, 0.70, rime + (nz.g - 0.5) * 0.5)), 0.0, 0.92);
  float nl = max((dot(N, agSunDir.xyz) + 0.25) / 1.25, 0.0);
  vec3 amb = (agAmbient(N) + AG_PI * agEnvIrradiance(N) * 0.8) * (0.10 + 0.90 * d.x), dif = vec3(0.70, 0.80, 0.88) / AG_PI * (agSunColor.rgb * nl * lit + amb + agFxDiffuse(P, N, 0.5));
  // sun that enters the lit skin: pale, its warmth survives only near the surface
  vec3 sss = sunI * lit * (0.04 + 0.20 * nl) * iceAbsorb(1.0 + 3.6 * (1.0 - thin));
  IceOut o; o.gloss = clamp(0.66 - 0.60 * frost - 0.10 * milk, 0.04, 0.7);
  o.c = mix(body + fr + sss, dif, frost * 0.72);
  // lamps at the foot of the wall soak into it
  o.c += LAMP * j.z * (iceAbsorb(0.8) * (0.55 + 0.5 * milk + 0.5 * p1.b) + frost * 0.6) * 2.6 + camp * (iceAbsorb(0.9) * (0.3 + 0.6 * milk) + frost * 0.6);
  vec3 H = normalize(V + agSunDir.xyz); float a = mix(0.10, 0.45, frost), a2 = a * a; float nh = max(dot(N, H), 0.0), D = a2 / (AG_PI * agSq(nh * nh * (a2 - 1.0) + 1.0));
  o.c += agSunColor.rgb * lit * min(D * 0.02, 3.0) * max(dot(N, agSunDir.xyz), 0.0) * (0.3 + 2.0 * pow(1.0 - max(dot(V, H), 0.0), 5.0));
  o.c += agEnvRadiance(reflect(-V, N), agGlossToRough(o.gloss)) * agMirror(o.gloss, NoV) * (0.25 + 0.75 * d.x) + agFxDiffuse(P, N, 0.8) * iceAbsorb(1.5) * 0.10;
  return o;
}
`,U={x:-1472,z:-2896,size:4096},W={x:-7616,z:-9040,size:16384},G=`
#include <common>
#include <batching_pars_vertex>
varying vec3 vP; varying vec3 vN;
#ifdef USE_ICE
attribute vec4 _ice; attribute vec4 _ice2; varying vec4 vI; varying vec4 vJ;
#endif
void main() {
  #include <batching_vertex>
  vec4 p = vec4(position, 1.0);
  #ifdef USE_BATCHING
    p = batchingMatrix * p;
  #endif
  p = modelMatrix * p; vP = p.xyz;
  #ifdef USE_ICE
    vN = normal; vI = _ice; vJ = _ice2;
    #ifdef LOOSE
      vN = mat3(batchingMatrix) * normal;
    #endif
  #else
    vN = vec3(0.0, 1.0, 0.0);
  #endif
  gl_Position = projectionMatrix * viewMatrix * p;
}`;async function K(e,t={}){let r=await n(`boreal/${e}`),i=await createImageBitmap(r,{colorSpaceConversion:`none`,premultiplyAlpha:`none`}),a=new v(i);return a.flipY=!1,a.colorSpace=``,a.generateMipmaps=t.mips??!0,a.minFilter=a.generateMipmaps?m:f,a.magFilter=f,t.repeat&&(a.wrapS=a.wrapT=D),a.anisotropy=t.aniso??8,a.needsUpdate=!0,a}function q(e,t,n){let r=new i(n,n,{depthBuffer:!1,generateMipmaps:!0,minFilter:m,magFilter:f,anisotropy:8});r.texture.colorSpace=``;let a=new C({depthTest:!1,depthWrite:!1,uniforms:{t:{value:t}},vertexShader:`varying vec2 u; void main() { u = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`,fragmentShader:`varying vec2 u; uniform sampler2D t; void main() { vec2 q = u * 0.5; gl_FragColor = vec4(textureLod(t, q, 0.0).r, textureLod(t, q + vec2(0.5, 0.0), 0.0).r, textureLod(t, q + vec2(0.0, 0.5), 0.0).r, textureLod(t, q + 0.5, 0.0).r); }`}),o=new A;o.setAttribute(`position`,new E([-1,-1,0,3,-1,0,-1,3,0],3));let s=new g(o,a),c=new x;s.frustumCulled=!1,c.add(s);let l=e.getRenderTarget();return e.setRenderTarget(r),e.render(c,new O),e.setRenderTarget(l),o.dispose(),a.dispose(),t.dispose(),t.image.close?.(),r}var ne=e=>e.isOrthographicCamera===!0&&e.projectionMatrix.elements[0]<.005;function J(e,t,n){let r=0,i=0;for(let t of e)r+=t.geometry.attributes.position.count,i+=t.geometry.index.count;let a=new b(e.length,r,i,t);a.name=n,a.sortObjects=!0,a.perObjectFrustumCulled=!0,a.frustumCulled=!1,a.receiveShadow=!1;for(let t of e)a.addInstance(a.addGeometry(t.geometry));return a}async function re(e){let t=e.shared,n=new l;n.name=`borealLand`;let[r,i,a,o,s,c,u]=await Promise.all([e.loadModel(`boreal/terrain.glb`),e.loadModel(`boreal/ice.glb`),K(`land_in.webp`,{mips:!1}),K(`land_out.webp`,{mips:!1}),K(`snow.webp`,{repeat:!0}),K(`ice_n.webp`,{repeat:!0,aniso:4}),K(`ice_b.webp`,{repeat:!0,aniso:2})]),f=q(e.renderer,a,2048),p=q(e.renderer,o,2048),m=e=>new d(e.x,e.z,1/e.size,1/e.size),v={agShadow0:t.agShadow0,agShadow1:t.agShadow1,agShadow2:t.agShadow2,agEnv:t.agEnv,agEnvLod:t.agEnvLod,agNoiseTex:t.agNoiseTex,uIn:{value:f.texture},uOut:{value:p.texture},uInR:{value:m(U)},uOutR:{value:m(W)},uSnow:{value:s},uIceN:{value:c},uIceB:{value:u}},y=`#include <ag_common>
#include <ag_env>
#include <ag_sun>
varying vec3 vP; varying vec3 vN; uniform sampler2D agNoiseTex;
`+B+V,x=new C({name:`borealLand`,uniforms:v,vertexShader:G,fragmentShader:y+`
    void main() {
      vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; vec4 m = landMap(vP); vec3 Ng = landNormal(m); float shade; vec3 N = snowDetail(vP, Ng, dist, shade);
      float lit = m.b; if (dist < 900.0) lit = min(lit, agSunShadow(vP, Ng));
      vec3 c = snowLight(vP, N, Ng, V, lit, m.a, shade, dist);
      // rock breaks through where the slope sheds its snow
      vec4 r1 = texture(agNoiseTex, vP.xz / 310.0), r2 = texture(agNoiseTex, vec2(vP.x + vP.z, vP.y * 2.6) / 74.0), r3 = texture(agNoiseTex, vec2(vP.x - vP.z, vP.y * 1.5) / 21.0);
      float st = 1.0 - Ng.y, nf = smoothstep(2600.0, 500.0, dist), rk = smoothstep(0.392 - 0.005 * (1.0 - nf), 0.480 + 0.075 * (1.0 - nf), st + (m.a - 0.62) * 0.22 + (r2.r - 0.5) * 0.13 * nf + (r1.g - 0.5) * 0.16 + (texture(agNoiseTex, vP.xz / 1250.0).b - 0.5) * 0.22 + (r3.g - 0.5) * 0.07 * nf) * smoothstep(70.0, 160.0, vP.y + r1.r * 60.0);
      if (rk > 0.003) {
        vec3 rn = normalize(Ng + vec3(r3.r - 0.5, 0.0, r2.g - 0.5) * 1.1); vec3 alb = mix(vec3(0.036, 0.046, 0.074), vec3(0.108, 0.108, 0.128), r2.b * 0.6 + r3.b * 0.4) * (0.7 + 0.6 * r3.r);
        vec3 rc = alb / AG_PI * (agSunColor.rgb * max(dot(rn, agSunDir.xyz), 0.0) * lit + (agAmbient(rn) + AG_PI * agEnvIrradiance(rn)) * m.a); c = mix(c, rc, rk * 0.94);
      }
      // cold air lies in the valley: the ranges stand behind it, layer by layer, and take on the colour of the sky
      if (dist > 500.0) {
        float su = pow(max(dot(-V, agSunDir.xyz), 0.0), 3.0), far = smoothstep(500.0, 4200.0, dist), w = texture(agNoiseTex, vP.xz / 2900.0 + agTime.x * 0.0006).r - 0.5; vec3 air = agFogA.rgb * 1.10 + agFogC.rgb * su * 0.9;
        float sea = far * exp(-max(0.0, vP.y - 85.0 - 90.0 * w) / 75.0) * 0.72, veil = smoothstep(900.0, 7000.0, dist) * 0.36; c = mix(c, air + agSunColor.rgb * 0.035 * m.b, 1.0 - (1.0 - sea) * (1.0 - veil));
      }
      gl_FragColor = vec4(c, 0.0);
    }`}),S=y+H+`
    varying vec4 vI; varying vec4 vJ;
    void main() {
      vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; vec3 Ng = normalize(vN); vec4 d = vI;
      #ifdef LOOSE
        float lit = min(smoothstep(0.2, 0.7, landMap(vP).b), agSunShadow(vP, Ng));
      #else
        float lit = min(d.w * 1.2, agSunShadow(vP, Ng));
      #endif
      vec4 nz = texture(agNoiseTex, vP.xz / 17.0);
      #ifdef LOOSE
        float drift = vJ.w; vec4 j = vec4(vJ.xyz, 0.0); vec2 dq = vP.xz + vP.y * vec2(0.9, 0.7); d.y = max(d.y, 0.30); d.z *= 0.55; float top = max(smoothstep(0.34, 0.58, vJ.x * 2.0 - 1.0 + (nz.r - 0.5) * 0.24) * smoothstep(0.08, 0.26, d.x), smoothstep(0.42, 0.60, drift + (texture(agNoiseTex, dq / 17.0).g - 0.5) * 0.5 + (texture(agNoiseTex, dq / 5.0).r - 0.5) * 0.3)); d.x = max(d.x, drift * 0.85); vec3 Ns_ = normalize(mix(Ng, vec3(0.0, 1.0, 0.0), 0.75 * drift));
      #else
      vec4 j = vJ; vec3 Ns_ = Ng; float top = smoothstep(0.56, 0.74, vJ.x * 2.0 - 1.0 + (nz.r - 0.5) * 0.24) * smoothstep(0.10, 0.34, d.x + (nz.g - 0.5) * 0.2) * smoothstep(118.0, 136.0, length((vP - vec3(-250.3, 88.0, -1941.7)) * vec3(1.0, 1.1, 1.0)));
      #endif
      vec3 c = vec3(0.0); float gloss = 0.0;
      if (top < 0.99) { IceOut o = iceShade(vP, Ng, V, d, j, lit, dist); c = o.c; gloss = o.gloss; }
      if (top > 0.01) { float shade; vec3 N = snowDetail(vP, Ns_, dist, shade); vec3 s = snowLight(vP, N, Ns_, V, lit, 0.12 + 0.88 * d.x, shade, dist) + LAMP * vJ.z * 1.7; s += iceAbsorb(1.6) * d.z * agSky.rgb * 0.10; c = mix(c, s, top); gloss *= 1.0 - top; }
      gl_FragColor = vec4(c, gloss);
    }`,w=new C({name:`borealIce`,uniforms:v,defines:{USE_ICE:``},vertexShader:G,fragmentShader:S}),T=new C({name:`borealSerac`,uniforms:v,defines:{USE_ICE:``,LOOSE:``},vertexShader:G,fragmentShader:S}),E=[],D=[];r.updateMatrixWorld(!0),r.traverse(e=>{e.isMesh&&E.push(e)}),i.traverse(e=>{e.isMesh&&D.push(e)});let O=/^lo/,k=J(E.filter(e=>!O.test(e.name)),x,`land`),A=J(D.filter(e=>!O.test(e.name)),w,`ice`),ee=J(E.filter(e=>O.test(e.name)),x,`landReflected`),M=J(D.filter(e=>O.test(e.name)),w,`iceReflected`);A.castShadow=!0,k.layers.set(1),A.layers.set(1),ee.layers.set(2),M.layers.set(2),n.add(k,A,ee,M);let N=new h,P=D.filter(e=>!O.test(e.name)),F=P.map(e=>D.find(t=>t.name===`low`+e.name)??null),I=[],L=new b(Math.max(1,F.length),F.reduce((e,t)=>e+(t?t.geometry.attributes.position.count:0),3),F.reduce((e,t)=>e+(t?t.geometry.index.count:0),3),w),R=new j;L.name=`iceFar`,L.frustumCulled=!1,L.layers.set(1),n.add(L),P.forEach((e,t)=>{let n=F[t];if(!n)return;e.geometry.computeBoundingSphere();let r=e.geometry.boundingSphere.center,i=L.addInstance(L.addGeometry(n.geometry));L.setVisibleAt(i,!1),I.push({x:r.x,z:r.z,near:t,far:i,on:!1})});let z=J(P.map((e,t)=>F[t]??e),N,`iceShadow`),te=b.prototype.onBeforeShadow,re=(e,t)=>{e.castShadow=!0,e.onBeforeShadow=function(e,n,r,i,a,o,s){ne(i)===t?te.call(this,e,n,r,i,a,o,s):this._multiDrawCount=0}};z.layers.set(3),n.add(z),re(A,!1),re(z,!0);let ae=e=>{R.setFromMatrixPosition(e.matrixWorld);for(let e of I){let t=(e.x-R.x)**2+(e.z-R.z)**2>(e.on?211600:270400);t!==e.on&&(e.on=t,A.setVisibleAt(e.near,!t),L.setVisibleAt(e.far,t))}},Y=J(E.filter(e=>!e.name.startsWith(`out`)).filter(e=>e.name.startsWith(`in`)),N,`landShadow`);return Y.position.y=-1.6,Y.castShadow=!0,Y.layers.set(3),n.add(Y),n.add(ie(e,v),function(e){let t=new C({name:`borealFloor`,uniforms:e,vertexShader:`varying vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,fragmentShader:`
    #include <ag_common>
    #include <ag_env>
    varying vec3 vP; uniform sampler2D agNoiseTex; uniform sampler2D uIceN; uniform sampler2D uIceB;
    void main() {
      vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; vec2 u = vP.xz / 34.0; vec4 n = texture(agNoiseTex, vP.xz / 41.0), n2 = texture(agNoiseTex, vP.xz / 9.0); vec3 R = refract(-V, vec3(0, 1, 0), 1.0 / 1.31); vec2 r = R.xz / max(-R.y, 0.2);
      vec4 a = texture(uIceN, u), b = texture(uIceN, u * 0.8 + r * 0.030 + 0.3), c = texture(uIceN, u.yx * 0.55 + r.yx * 0.075 + 0.6); float mid = 1.0 / (1.0 + dist * 0.004);
      vec3 toA = vec3(-246.0, 70.0, -1938.0) - vP, toB = vec3(-284.0, 70.0, -1962.0) - vP; float pool = exp(-dot(toA.xz, toA.xz) / 620.0) * 1.5 + exp(-dot(toB.xz, toB.xz) / 300.0) * 1.0, la = 1.0 / (1.0 + dot(toA, toA) / 2600.0); vec3 day = vec3(0.62, 0.88, 1.05), L = day * (0.42 + 0.75 * la + 2.6 * pool), warm = vec3(1.0, 0.50, 0.17) * 0.9 / (1.0 + dot(toA, toA) / 500.0);
      float cr = a.b * 0.9 + b.b * 0.55 + c.b * 0.35, cloud = smoothstep(0.45, 0.8, n.r); vec3 ice = vec3(0.012, 0.085, 0.150) * (0.8 + 2.4 * cloud * (0.6 + 0.8 * b.r) + 1.2 * smoothstep(0.4, 0.8, texture(agNoiseTex, u * 0.7 + r * 0.12).g)) + cr * vec3(0.20, 0.42, 0.50) * (0.35 + 0.65 * mid) + texture(uIceB, u * 1.4 + r * 0.04).b * vec3(0.16, 0.30, 0.36);
      float rad = length(vP.xz - vec2(-250.3, -1941.7)), sn = smoothstep(0.60, 0.74, n.g * 0.60 + n2.r * 0.32 + smoothstep(96.0, 122.0, rad) * 0.22 - 0.02); vec3 col = ice * (L + warm * 0.6); col = mix(col, vec3(0.74, 0.82, 0.90) * (L + warm) * 0.55, sn * 0.9);
      float g = mix(0.93, 0.0, sn); vec2 sl = (a.rg - 0.5) * 0.02 + (n2.rg - 0.5) * 0.010; vec3 N = normalize(vec3(sl.x, 1.0, sl.y)); col += agEnvRadiance(reflect(-V, N), agGlossToRough(g)) * agMirror(g, max(dot(N, V), 0.0)) * 0.16 + agFxDiffuse(vP, N, 0.4) * 0.1; gl_FragColor = vec4(col, g);
    }`}),n=new g(new _(150,48).rotateX(-Math.PI/2).translate(-250.3,65,-1941.7),t);return n.name=`mirrorFloor`,n}(v)),{group:n,uniforms:v,iceMat:w,looseMat:T,update:ae,dispose(){T.dispose(),[k,A,ee,M,L,z,Y].forEach(e=>e.dispose()),x.dispose(),w.dispose(),N.dispose(),f.dispose(),p.dispose(),s.dispose(),c.dispose(),u.dispose()}}}function ie(e,t){let n=new C({name:`borealWater`,uniforms:t,vertexShader:`varying vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,fragmentShader:`
    #include <ag_common>
    #include <ag_env>
    #include <ag_sun>
    varying vec3 vP; uniform sampler2D agNoiseTex;`+B+V+`
    vec3 vor(vec2 p) { vec2 n = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), o = agHash22(n + g); vec2 r = g + o - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = agHash21(n + g + 5.0); } else if (d < b) b = d; } return vec3(sqrt(a), sqrt(b) - sqrt(a), id); }
    void main() {
      vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; vec4 m = landMap(vP); float lit = min(m.b, agSunShadow(vP, vec3(0, 1, 0)));
      vec4 w = texture(agNoiseTex, vP.xz / 260.0), w2 = texture(agNoiseTex, vP.xz / 61.0); vec2 q = vP.xz + (w2.rg - 0.5) * 16.0; vec3 a = vor(q / 21.0), b = vor(q / 6.3 + 9.0);
      float cover = smoothstep(0.40, 0.62, w.r * 0.75 + w2.g * 0.25), big = step(0.42 - cover * 0.35, a.z), fw = fwidth(q.x) + fwidth(q.y);
      float plate = smoothstep(0.055, 0.075 + fw * 0.04, a.y) * big * cover; float brash = smoothstep(0.09, 0.13 + fw * 0.12, b.y) * step(0.62, b.z) * (1.0 - plate) * smoothstep(0.30, 0.5, w.r);
      float ice = max(plate, brash * 0.9); float rim = plate * smoothstep(0.17, 0.08, a.y);
      vec3 N = vec3(0, 1, 0); vec3 sky = agSky.rgb + AG_PI * agEnvIrradiance(N);
      vec3 deep = vec3(0.006, 0.030, 0.045) * sky; float g = 0.93; vec2 rp = (texture(agNoiseTex, vP.xz / 9.0 + agTime.x * 0.012).rg - texture(agNoiseTex, vP.xz / 7.0 - agTime.x * 0.010).gr) * 0.016; vec3 Nw = normalize(vec3(rp.x, 1.0, rp.y));
      vec3 wc = deep + agEnvRadiance(reflect(-V, Nw), agGlossToRough(g)) * agMirror(g, max(dot(Nw, V), 0.0));
      vec3 H = normalize(V + agSunDir.xyz); wc += agSunColor.rgb * lit * pow(max(dot(Nw, H), 0.0), 900.0) * 6.0;
      float sh; vec3 Ns = snowDetail(vP, N, dist, sh); vec3 ic = snowLight(vP, Ns, N, V, lit, m.a * 0.5 + 0.5, sh, dist) * mix(vec3(0.55, 0.78, 0.92), vec3(1.0), 0.35 + 0.65 * smoothstep(0.3, 0.7, w2.r + a.z * 0.3)); ic *= 1.0 + 0.25 * rim;
      gl_FragColor = vec4(mix(wc, ic, ice), mix(1.0 + g, 0.12, ice));
    }`}),r=new T(1010,1500,1,1).rotateX(-Math.PI/2).translate(625,47,-1370),i=new g(r,n);return i.name=`water`,i}var ae=26*Math.PI/180,Y=9.5*Math.PI/180,X={sunDir:[Math.sin(ae)*Math.cos(Y),Math.sin(Y),-Math.cos(ae)*Math.cos(Y)],sunColor:`#ffb48a`,sunIntensity:6.2,hemiSky:`#7f9fe0`,hemiGround:`#8fa6cf`,hemiIntensity:.62,envIntensity:.62,exposure:.98,fog:{color:`#8ea3cf`,density:16e-5,heightFalloff:.0032,baseY:60,sunScatter:`#ff9a63`,sunScatterPower:5,sunScatterStrength:.62,maxOpacity:.9},bloom:{threshold:1.15,knee:.5,strength:.13,radius:.8},grade:{lift:[0,0,.002],gamma:[1,1,1],gain:[1,1,1],saturation:1.1,contrast:1.07,shadowTint:`#4f78b8`,highlightTint:`#ffd3b8`,tintStrength:.14},ssr:{strength:.9,maxRoughness:.5},ao:{strength:1,radius:2.4},godrays:.35,flare:.55,vignette:.22,grain:.015,weather:{kind:`none`,intensity:0}},oe={kind:`ceramic`,base:`#59626c`,line:`#eef4f8`,edge:`#ffa75a`,edgeEmissive:2.6,kerbA:`#e2515c`,kerbB:`#eef3f7`,roughness:.3,wetness:.12,rail:`glass`,railColor:`#dfeaf2`},Z=(e,t,n)=>e+(t-e)*n,se=(e,t,n)=>{let r=Math.max(0,Math.min(1,(n-e)/(t-e)));return r*r*(3-2*r)};function ce(e){let t=t=>e.features.zones.find(e=>e.tag===t),n=t(`canyon`),r=t(`cave`);return(e,t)=>{let i=se(n.s0+20,n.s0+160,e)*(1-se(r.s1-40,r.s1+30,e)),a=se(r.s0+4,r.s0+40,e)*(1-se(r.s1-30,r.s1+8,e));return t.exposure=Z(Z(X.exposure,1.2,i),1.32,a),t.sunIntensity=Z(X.sunIntensity,5.4,a),t.hemiIntensity=Z(Z(X.hemiIntensity,.84,i),.64,a),t.fog.color=a>.5?`#4f93c4`:i>.5?`#86b0da`:X.fog.color,t.fog.density=Z(Z(X.fog.density,.0011,i),.0016,a),t.fog.heightFalloff=Z(Z(X.fog.heightFalloff,.012,i),.006,a),t.fog.sunScatterStrength=Z(Z(X.fog.sunScatterStrength,.25,i),0,a),t.weather.intensity=X.weather.intensity,t.weather.kind=`none`,t.flare=Z(X.flare,0,a),t.godrays=Z(X.godrays,.1,a),t.ao.strength=1,t.bloom.strength=Z(X.bloom.strength,.17,a),t}}var le=14,ue=420,de=[60,760,3300,4300,7480],et=`
#include <common>
#include <batching_pars_vertex>
#include <ag_common>
attribute vec4 _c; attribute vec4 _a; attribute vec2 _u;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec4 vA; varying vec2 vU; varying vec2 vS;
void main() {
  #include <batching_vertex>
  vec4 inst = vec4(0.0); mat4 M = mat4(1.0);
  #ifdef USE_BATCHING
    M = batchingMatrix; inst = getBatchingColor(getIndirectIndex(gl_DrawID));
  #endif
  vec3 p = position; float kd = _a.w * 255.0; vA = vec4(_a.xyz, mod(kd + 0.5, 128.0) - 0.5); float metal = step(127.0, kd); vA.z = _a.z; vC = _c; vU = _u * 16.0; vS = vec2(inst.x, inst.y + metal * 10.0);
  vec3 n = normal;
  if (vA.w > 9.5) { // cloth in the wind
    float t = agTime.x * 5.2 + inst.y * 37.0, x = vU.x, a = x * (0.35 + 0.65 * x); p.z += (sin(x * 7.5 - t) * 0.30 + sin(x * 13.0 - t * 1.7 + vU.y * 2.0) * 0.10) * a; p.y -= x * x * 0.22; n = normalize(vec3(-(cos(x * 7.5 - t) * 0.9 + cos(x * 13.0 - t * 1.7 + vU.y * 2.0) * 0.5) * a, 0.0, 1.0)) * sign(normal.z);
  } else if (vA.w > 6.5 && vA.w < 7.5) { float h = fract(_a.z * 7.13 + inst.y * 3.7), j = abs(sin(agTime.x * (3.4 + 2.2 * h) + h * 31.0)); p.y += j * j * 0.16 * step(0.45, h) * smoothstep(0.3, 1.0, position.y); p.x += sin(agTime.x * 1.3 + h * 40.0) * 0.03 * position.y; }
  vec4 w = modelMatrix * (M * vec4(p, 1.0)); vP = w.xyz; mat3 R = mat3(modelMatrix) * mat3(M); vec3 sc = vec3(dot(R[0], R[0]), dot(R[1], R[1]), dot(R[2], R[2])); vN = normalize(R * (n / sc));
  gl_Position = projectionMatrix * viewMatrix * w;
}`,tt=`
#include <ag_common>
#include <ag_env>
#include <ag_sun>
uniform sampler2D agNoiseTex; uniform sampler2D uSigns; uniform vec4 uCave;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec4 vA; varying vec2 vU; varying vec2 vS;
const vec3 TINTS[6] = vec3[6](vec3(0.66, 0.70, 0.74), vec3(0.62, 0.11, 0.10), vec3(0.80, 0.36, 0.08), vec3(0.10, 0.36, 0.52), vec3(0.70, 0.74, 0.78), vec3(0.75, 0.52, 0.10));
const vec3 JACKET[8] = vec3[8](vec3(0.72, 0.10, 0.09), vec3(0.85, 0.32, 0.05), vec3(0.82, 0.58, 0.08), vec3(0.05, 0.36, 0.50), vec3(0.70, 0.74, 0.78), vec3(0.05, 0.10, 0.26), vec3(0.62, 0.20, 0.34), vec3(0.12, 0.42, 0.34));
void main() {
  vec3 N = normalize(vN), V = cameraPosition - vP; float dist = length(V); V /= dist; int kind = int(vA.w + 0.5); float metal = step(5.0, vS.y), seed = fract(vS.y), ao = vA.x, rough = vA.y; vec3 alb = vC.rgb * vC.rgb;
  vec4 nz = texture(agNoiseTex, (abs(N.y) > 0.7 ? vP.xz : vec2(vP.x + vP.z, vP.y)) / 5.3 + seed), nb = texture(agNoiseTex, vP.xz / 27.0 + vP.y * 0.01); float inCave = 1.0 - smoothstep(uCave.w, uCave.w + 8.0, length((vP - uCave.xyz) * vec3(1.0, 1.1, 1.0)));
  vec3 em = vec3(0.0); float gloss = 0.0, snowy = 1.0, e = vC.a * vC.a * 24.0;
  if (kind == 1) alb = TINTS[int(vS.x + 0.5)];
  else if (kind == 3) { vec3 t = texture(uSigns, vU).rgb; alb = t * t; em = alb * 0.32; snowy = 0.0; }
  else if (kind == 4) { snowy = 0.0; em = alb * e; if (e < 0.01) gloss = 0.86; }
  else if (kind == 5) { snowy = 0.0; float b = fract(agTime.x * 0.55 + seed * 7.0); em = alb * e * (0.04 + smoothstep(0.0, 0.03, b) * smoothstep(0.22, 0.08, b)); }
  else if (kind == 2) { // a lit room behind the pane
    snowy = 0.0; gloss = 0.80; vec3 T = normalize(cross(vec3(0, 1, 0), N)), B = cross(N, T); vec3 r = vec3(dot(-V, T), dot(-V, B), max(0.12, dot(V, N))); float id = floor(vA.z * 97.0 + seed * 53.0);
    float D = 3.2, tb = D / r.z, ty = r.y > 0.0 ? (2.5 - vU.y) / max(r.y, 1e-3) : (vU.y + 0.35) / max(-r.y, 1e-3), t = min(tb, ty); vec3 q = vec3(vU + r.xy * t, r.z * t); vec3 warm = vec3(1.0, 0.50, 0.19);
    float lamp = r.y > 0.0 && ty < tb ? smoothstep(0.10, 0.06, abs(fract(q.z * 0.62 + 0.2) - 0.5)) * 3.6 + 0.8 : 0.0, fl = r.y <= 0.0 && ty < tb ? 0.30 : 0.0, wall = tb <= ty ? 0.55 + 0.5 * smoothstep(0.0, 2.5, q.y) : 0.0;
    float box = step(agHash21(vec2(floor(q.x * 1.6), id)) * 1.7, q.y); wall *= mix(0.32, 1.0, box); vec2 pp = vec2((fract(q.x * 0.33 + agHash11(id)) - 0.5) / 0.33, q.y); float man = step(0.62, agHash21(vec2(floor(q.x * 0.33 + agHash11(id)), id + 3.0))) * (1.0 - smoothstep(0.17, 0.21, length(vec2(pp.x, max(0.0, pp.y - 1.1) * 0.9 + max(0.0, 0.0 - pp.y))))); wall *= 1.0 - 0.75 * man;
    float on = 0.25 + 0.75 * step(0.16, agHash11(id + 1.7)); em = warm * (lamp + fl + wall) * on * 2.1; alb = vec3(0.02);
  }
  else if (kind == 6) { float g = 0.55 + 0.6 * vA.z, y = smoothstep(16.0, -1.0, vP.y - uCave.y) * 0.0 + 1.0; em = vec3(1.0, 0.47, 0.16) * e * g * (0.55 + 0.75 * pow(max(dot(N, V), 0.0), 1.5)) * y; alb = vec3(0.62, 0.52, 0.42); snowy = 0.8; }
  else if (kind == 7) { float z = floor(vU.x * 4.0), h = fract(vA.z * 13.7 + seed * 5.3); alb = z < 0.5 ? JACKET[int(h * 7.99)] : z < 1.5 ? mix(vec3(0.50, 0.30, 0.22), vec3(0.16, 0.08, 0.05), fract(h * 7.0)) : z < 2.5 ? vec3(0.045, 0.055, 0.08) : JACKET[int(fract(h * 3.7) * 7.99)]; snowy = 0.0; }
  else if (kind == 8) { alb *= 0.65 + 0.8 * nz.r; N = normalize(N + (nz.rgg - 0.5).xyz * 0.35); snowy = 1.35; }
  else if (kind == 10) { alb = TINTS[int(vS.x + 0.5)]; float b = vU.y - 0.5, dg = vU.x * 1.35 - b * 0.9; alb = mix(alb, vec3(0.72, 0.76, 0.80), step(0.62, dg) * step(dg, 0.78) + step(0.86, dg) * step(dg, 0.92)); alb = mix(alb, alb * 0.45, step(0.92, dg)); alb = mix(alb, vec3(0.72, 0.76, 0.80), step(length(vec2((vU.x - 0.26) * 1.6, b)), 0.17) * step(0.10, length(vec2((vU.x - 0.26) * 1.6, b)))); snowy = 0.0; }
  // weather: rime on the edges, snow on whatever faces up
  float sn = snowy * smoothstep(0.62, 0.84, N.y + (nz.r - 0.5) * 0.45 + (nb.r - 0.5) * 0.25) * smoothstep(0.30, 0.75, ao) * (1.0 - inCave); if (kind == 9) sn = 1.0 - inCave * 0.6; float rime = snowy * 0.16 * smoothstep(0.45, 0.75, nz.r) * (1.0 - metal * 0.5);
  alb = mix(alb, vec3(0.80, 0.845, 0.90), max(sn, rime)); rough = mix(rough, 0.9, sn); metal *= 1.0 - sn; em *= 1.0 - sn; gloss *= 1.0 - sn;
  float sh = dot(N, agSunDir.xyz) > -0.2 ? agSunShadow(vP, N) : 0.0, nl = max(dot(N, agSunDir.xyz), 0.0), wrap = kind == 7 || kind == 10 || kind == 9 ? 0.25 : 0.0; nl = max((dot(N, agSunDir.xyz) + wrap) / (1.0 + wrap), 0.0);
  vec3 F0 = mix(vec3(0.04), alb, metal), dif = alb * (1.0 - metal), sun = agSunColor.rgb * sh; vec3 amb = (agAmbient(N) + AG_PI * agEnvIrradiance(N) * 0.85) * ao; if (inCave > 0.0) amb = mix(amb, vec3(0.10, 0.26, 0.42) * (0.5 + 0.5 * N.y) * ao + vec3(0.9, 0.42, 0.14) * 0.16 * (1.0 - 0.5 * N.y) * ao, inCave * 0.85);
  vec3 c = dif / AG_PI * (sun * nl + amb + agFxDiffuse(vP, N, 0.3)) + em;
  vec3 H = normalize(V + agSunDir.xyz); float a2 = max(rough * rough, 0.02), nh = max(dot(N, H), 0.0), D = a2 * a2 / (AG_PI * agSq(nh * nh * (a2 * a2 - 1.0) + 1.0)), NoV = max(dot(N, V), 0.02), vh = max(dot(V, H), 0.0); vec3 Fh = F0 + (1.0 - F0) * pow(1.0 - vh, 5.0);
  c += sun * nl * Fh * min(D * 0.25 / mix(1.0, NoV + nl, 0.8), 12.0);
  if (gloss > 0.0) c += agEnvRadiance(reflect(-V, N), agGlossToRough(gloss)) * agMirror(gloss, NoV) * mix(1.0, 0.25, inCave);
  else { vec3 Fr = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - NoV, 5.0); c += agEnvRadiance(reflect(-V, N), rough) * Fr * ao * (1.0 - sn) * mix(1.0, 0.3, inCave); }
  // sun through the thin things
  if (kind == 10) c += alb * agSunColor.rgb * sh * max(dot(-N, agSunDir.xyz), 0.0) * 0.16;
  gl_FragColor = vec4(c, gloss);
}`,nt=new o,rt=new c,Q=new j,$=new k,it=new j,at=new d,ot=new WeakMap,st=15;function ct(e){let t=ot.get(e);if(t)return t;let n=e.attributes.position,r=e.attributes.normal,i=e.index.array,a=n.count;if(i.length<1500)return t=new Uint32Array,ot.set(e,t),t;let o=e.boundingSphere,s=st/(2*o.radius),c=new Int32Array(a),l=new Int32Array(a),u=new Map,d=new Map,f=e=>(n.getX(e)-o.center.x)**2+(n.getY(e)-o.center.y)**2+(n.getZ(e)-o.center.z)**2,p=(e,t)=>(n.getX(e)-n.getX(t))**2+(n.getY(e)-n.getY(t))**2+(n.getZ(e)-n.getZ(t))**2,m=(e,t)=>Math.min(st,Math.max(0,Math.floor((e-t+o.radius)*s))),h=e=>{if(!r)return 0;let t=r.getX(e),n=r.getY(e),i=r.getZ(e),a=Math.abs(t),o=Math.abs(n),s=Math.abs(i);return a>o&&a>s?t>0?0:1:o>s?n>0?2:3:i>0?4:5};for(let e=0;e<a;e++){let t=c[e]=m(n.getX(e),o.center.x)+16*(m(n.getY(e),o.center.y)+16*m(n.getZ(e),o.center.z)),r=u.get(t);(r===void 0||f(e)>f(r))&&u.set(t,e)}for(let e=0;e<a;e++){let t=c[e],n=t*6+h(e),r=u.get(t),i=d.get(n);(i===void 0||p(e,r)<p(i,r))&&d.set(n,e),l[e]=n}let g=[];for(let e=0;e<i.length;e+=3){let t=i[e],n=i[e+1],r=i[e+2];c[t]!==c[n]&&c[n]!==c[r]&&c[t]!==c[r]&&g.push(d.get(l[t]),d.get(l[n]),d.get(l[r]))}return t=new Uint32Array(g),ot.set(e,t),t}var lt=class extends b{n=0;sph;gid;st=[];ct=[];lt=[];gs=[];noShadow;ids=new Map;tiny=.0032;tinyShadow=.4;rough=.017;roughShadow=.026;constructor(e,t,n){let r=0,i=0;for(let e of t)e.boundingSphere||e.computeBoundingSphere(),r+=e.attributes.position.count,i+=e.index.count+ct(e).length;super(e,r,i,n),this.sph=new Float32Array(e*4),this.gid=new Uint16Array(e),this.noShadow=new Uint8Array(e),this.sortObjects=!1,this.perObjectFrustumCulled=!1;for(let e of t){let t=ct(e),n=this.addGeometry(e,-1,e.index.count+t.length),r=this.getGeometryRangeAt(n),i=this.geometry.index.array;this.ids.set(e,n),this.st[n]=r.start,this.ct[n]=r.count,this.lt[n]=t.length;for(let e=0;e<t.length;e++)i[r.start+r.count+e]=t[e]+r.vertexStart;this.gs[n]=e.boundingSphere}}put(e,t,n,r,i=!0){let a=this.ids.get(e),o=this.addInstance(a);return this.gid[o]=a,this.n=o+1,this.noShadow[o]=+!i,this.setColorAt(o,at.set(n,r,0,1)),this.move(o,t),o}move(e,t){this.setMatrixAt(e,t);let n=t.elements,r=this.gs[this.gid[e]],i=r.center,a=e*4;this.sph[a]=n[0]*i.x+n[4]*i.y+n[8]*i.z+n[12],this.sph[a+1]=n[1]*i.x+n[5]*i.y+n[9]*i.z+n[13],this.sph[a+2]=n[2]*i.x+n[6]*i.y+n[10]*i.z+n[14],this.sph[a+3]=r.radius*Math.sqrt(Math.max(n[0]*n[0]+n[1]*n[1]+n[2]*n[2],n[4]*n[4]+n[5]*n[5]+n[6]*n[6],n[8]*n[8]+n[9]*n[9]+n[10]*n[10]))}seal(){let e=new ee,t=this.sph;for(let n=0;n<this.n;n++){let r=t[n*4+3];e.expandByPoint(Q.set(t[n*4]-r,t[n*4+1]-r,t[n*4+2]-r)),e.expandByPoint(Q.set(t[n*4]+r,t[n*4+1]+r,t[n*4+2]+r))}return this.boundingBox=e,this.boundingSphere=e.getBoundingSphere(new w),this}cull(e,t){nt.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),rt.setFromProjectionMatrix(nt,e.coordinateSystem,e.reversedDepth),Q.setFromMatrixPosition(e.matrixWorld);let n=this,r=n._indirectTexture.image.data,i=n._multiDrawStarts,a=n._multiDrawCounts,{sph:o,gid:s}=this,c=rt.planes,l=this.geometry.index.array.BYTES_PER_ELEMENT,u=e.fov===90&&e.aspect===1,d=1/e.projectionMatrix.elements[0],f=t?Math.max(this.tinyShadow,d*.0045):0,p=t&&ne(e)?d*this.roughShadow:0,m=u?.0049:this.tiny*this.tiny,h=u?1e9:this.rough*this.rough,g=0;e:for(let e=0;e<this.n;e++){let n=e*4,u=o[n],d=o[n+1],_=o[n+2],v=o[n+3],y;if(t){if(v<f||this.noShadow[e])continue;y=v<p}else{let t=u-Q.x,n=d-Q.y,r=_-Q.z,i=t*t+n*n+r*r;if(v*v<m*(this.noShadow[e]?6:1)*i)continue;y=v*v<h*i}for(let e=0;e<6;e++){let t=c[e],n=t.normal;if(n.x*u+n.y*d+n.z*_+t.constant<-v)continue e}let b=s[e],x=y?this.lt[b]:0;i[g]=(x?this.st[b]+this.ct[b]:this.st[b])*l,a[g]=x||this.ct[b],r[g++]=e}n._multiDrawCount=g,n._indirectTexture.needsUpdate=!0}onBeforeRender=(e,t,n)=>{this.cull(n,!1)};onBeforeShadow=(e,t,n,r)=>{this.cull(r,!0)}};async function ut(t,n,r){let[i,a,s]=await Promise.all([t.loadModel(`boreal/kit.glb`),e(`boreal/sites.json`),t.loadModel(`boreal/serac.glb`)]),c=t.shared,u=new l;u.name=`borealProps`;let f=new Map;i.traverse(e=>{let t=e;if(!t.isMesh)return;let n=t.geometry;n.index.array instanceof Uint32Array||n.setIndex(new S(new Uint32Array(n.index.array),1)),n.computeBoundingSphere(),f.set(t.name,n)});let p=new C({name:`borealKit`,vertexShader:et,fragmentShader:tt,uniforms:{agShadow0:c.agShadow0,agShadow1:c.agShadow1,agShadow2:c.agShadow2,agEnv:c.agEnv,agEnvLod:c.agEnvLod,agNoiseTex:c.agNoiseTex,uSigns:{value:r},uCave:{value:new d(-250.3,88,-1941.7,118)}}}),m=t.quality===`low`,h=a.d,g=h.length/le,_=new Map,v=[],y=[];for(let e=0;e<g;e++){let t=e*le;if(m&&h[t+13]===0)continue;if(a.names[h[t]]===`rotor`){v.push(e);continue}let n=`${Math.floor(h[t+1]/ue)},${Math.floor(h[t+3]/ue)}`,r=_.get(n);r?r.push(e):_.set(n,[e])}let b=(e,t)=>{let n=e*le;return t.compose(Q.set(h[n+1],h[n+2],h[n+3]),$.set(h[n+4],h[n+5],h[n+6],h[n+7]),it.set(h[n+8],h[n+9],h[n+10]))},x=new o;for(let e of _.values()){let t=[...new Set(e.map(e=>f.get(a.names[h[e*le]])))],n=new lt(e.length,t,p);n.name=`kit`;for(let t of e){let e=t*le;n.put(f.get(a.names[h[e]]),b(t,x),h[e+11],h[e+12],!/^(crowd|lamp|pole|sledcamp|flood|crates|fence|sensor|fire|flag)/.test(a.names[h[e]]))}n.seal(),n.castShadow=!0,m&&(n.tiny=.005),u.add(n),y.push(n)}{let e=new Map;s.traverse(t=>{let n=t;if(!n.isMesh)return;let r=n.geometry;r.index.array instanceof Uint32Array||r.setIndex(new S(new Uint32Array(r.index.array),1)),r.computeBoundingSphere(),e.set(n.name,r)});let t=a.ice,r=t.length/9,i=new lt(r,[...e.values()],n.looseMat);i.name=`seracs`,i.tiny=m?.018:.012,i.rough=.026,i.roughShadow=.045;for(let n=0;n<r;n++){let r=n*9;i.put(e.get(a.iceNames[t[r]]),x.compose(Q.set(t[r+1],t[r+2],t[r+3]),$.set(t[r+4],t[r+5],t[r+6],t[r+7]),it.setScalar(t[r+8])),0,0)}i.seal(),i.castShadow=!0,u.add(i),y.push(i)}let w=m?5:9,T=m?2:5,E=new lt(v.length+w+T+1,[`rotor`,`cabin`,`drone`,`airship`].map(e=>f.get(e)),p),D=v.map(e=>b(e,new o));E.name=`kitMovers`;let O=D.map((e,t)=>E.put(f.get(`rotor`),e,0,t*.13)),k=Array.from({length:w},(e,t)=>E.put(f.get(`cabin`),x.identity(),0,t*.17)),A=Array.from({length:T},(e,t)=>E.put(f.get(`drone`),x.identity(),0,t*.23)),ee=E.put(f.get(`airship`),x.identity(),0,.5);E.frustumCulled=!1,E.castShadow=!0,u.add(E),y.push(E);let M=a.cable,N=(e,t,n)=>{let r=M[e],i=M[e+1],a=Math.hypot(i[0]-r[0],i[2]-r[2]);return n.set(r[0]+(i[0]-r[0])*t,r[1]+(i[1]-r[1])*t-4*t*(1-t)*a*.055,r[2]+(i[2]-r[2])*t)},P=M.map(()=>0);for(let e=1;e<M.length;e++)P[e]=P[e-1]+Math.hypot(M[e][0]-M[e-1][0],M[e][2]-M[e-1][2]);let F=M[M.length-1][0]-M[0][0],I=M[M.length-1][2]-M[0][2],L=Math.hypot(F,I),R=-I/L,z=F/L,te=f.get(`rodunit`),B=new lt((M.length-1)*10*2,[te],p),V=new j(0,1,0),H=new j,U=new j,W=new j,G=new j,K=new j;for(let e=0;e<M.length-1;e++)for(let t=0;t<10;t++)for(let n of[-1,1]){N(e,t/10,H),N(e,(t+1)/10,U),H.x+=R*3.2*n,H.z+=z*3.2*n,U.x+=R*3.2*n,U.z+=z*3.2*n,W.subVectors(U,H);let r=W.length();W.divideScalar(r),G.crossVectors(V,W).normalize(),K.crossVectors(W,G),x.makeBasis(G.multiplyScalar(.09),K.multiplyScalar(.09),W.multiplyScalar(r)),x.setPosition(H),B.put(te,x,0,0)}B.name=`cables`,B.tiny=0,B.seal(),u.add(B),y.push(B);let q=t.track,ne=new o,J=(e,t)=>{for(let e=0;e<O.length;e++)E.move(O[e],x.multiplyMatrices(D[e],ne.makeRotationZ(-t*(.85+e%5*.07)-e)));let n=M.length-1;for(let e=0;e<w;e++){let r=(e/w+t*.0052)%1,i=r>=.5;r=i?(1-r)*2:r*2;let a=r*P[n]*.9999,o=i?1:-1,s=0;for(;s<n-1&&P[s+1]<a;)s++;N(s,(a-P[s])/(P[s+1]-P[s]),H),$.setFromAxisAngle(V,Math.atan2(F,I)+(i?Math.PI:0)),x.compose(Q.set(H.x+R*3.2*o,H.y-.1,H.z+z*3.2*o),$,it.setScalar(1.25)),E.move(k[e],x)}for(let e=0;e<T;e++){let n=q.wrap(q.startS+de[e]+Math.sin(t*.21+e*2)*55),r=15+3*Math.sin(t*.7+e),i=Math.sin(t*.33+e*1.7)*13;q.toWorld(n,i,0,H),q.toWorld(n+4,i,0,U),x.lookAt(U,H,V),x.setPosition(H.x,H.y+r,H.z),E.move(A[e],x)}{let e=t*.012+.6;H.set(590+Math.cos(e)*330,236+Math.sin(t*.16)*4,-1080+Math.sin(e)*380),$.setFromAxisAngle(V,Math.atan2(-Math.sin(e)*330,Math.cos(e)*380)),x.compose(H,$,it.set(1.15,1.15,1.15)),E.move(ee,x)}};return J(0,0),{group:u,sites:a,geo:f,mat:p,update:J,dispose(){y.forEach(e=>e.dispose()),p.dispose()}}}var dt={def:t,async build(e){let t=new l;t.name=`boreal`,e.progress(.05);let[n,r,i]=await Promise.all([re(e),K(`clouds.webp`),K(`signs.webp`)]);r.wrapS=D,t.add(n.group),e.progress(.6);let o=await ut(e,n,i),s=z(e,o.sites,n.uniforms);t.add(o.group,s.group),e.progress(.9);let c=function(e,t){let n=new C({name:`borealSky`,side:1,depthWrite:!1,uniforms:{agNoiseTex:e.agNoiseTex,uClouds:{value:t}},defines:{AURORA_STEPS:10,HAS_CLOUDS:+!!t},vertexShader:`varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,fragmentShader:`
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
      }`}),r=new g(new a(900,5),n),i=new l;return i.add(r),i}(e.shared,r);return e.progress(1),{group:t,sky:c,look:X,road:oe,lookAt:ce(e.track),update(e,t,r,i){n.update(r),o.update(e,t),s.update(e,t,r,i)},dispose(){s.dispose(),o.dispose(),n.dispose(),r.dispose(),i.dispose()}}}};export{dt as module};