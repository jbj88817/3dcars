import{p as e,u as t}from"./index-Mh_PGEW6.js";var n=(e,t,n)=>e<t?t:e>n?n:e,r=e=>e<0?0:e>1?1:e,i=(e,t,n)=>e+(t-e)*n,a=(e,t,n)=>{let i=r((n-e)/(t-e));return i*i*(3-2*i)},o=(e,t)=>1-Math.exp(-e/t),s=e=>2**(e/12),c=e=>10**(e/20),l=class{p;ctx;tau;eps;last=NaN;constructor(e,t,n=.03,r=.002){this.p=e,this.ctx=t,this.tau=n,this.eps=r}set(e,t=this.tau){Math.abs(e-this.last)<=this.eps*(Math.abs(this.last)+.05)||(this.last=e,this.p.setTargetAtTime(e,this.ctx.currentTime,t))}jump(e){this.last=e,this.p.cancelScheduledValues(0),this.p.setValueAtTime(e,this.ctx.currentTime)}},u={aurelle:7,hadrian:2,lancet:3,basalto:5},d=e=>{let t=u[e];if(t!==void 0)return t;let n=7;for(let t=0;t<e.length;t++)n=n*31+e.charCodeAt(t)>>>0;return n%8},f=[.15,.28,.42,.57,.72,.87],p=[.1,.44,.5,.55,.59,.62,.64],m=f.length+1,h=class{gear=0;rpm=.05;load=0;cut=0;settle=0;neutral=0;wob=Math.random()*9;shifted=!1;update(e,t,n){let i=Math.max(0,e.speed)/Math.max(30,e.topSpeed);this.shifted=!1,this.wob+=t;let a=e.cometTime>0?1:e.stunTime>0||e.respawnTime>0?0:r(e.input.throttle*(1-e.input.brake)),s,c,l;if(!n)s=.05+.86*a,c=s>this.rpm?.16:.42,l=this.rpm>.8&&a>.5&&Math.sin(this.wob*82)>.2?.05:.15+.75*a,this.gear=0;else{for(;this.gear<m-1&&i>f[this.gear];)this.gear++,this.cut=.075,this.shifted=!0;for(;this.gear>0&&i<f[this.gear-1]-.035;)this.gear--,this.cut=.03;let t=this.gear?f[this.gear-1]:0,n=this.gear<m-1?f[this.gear]:1.3,o=r((i-t)/(n-t));s=p[this.gear]+(.98-p[this.gear])*(this.gear?o:o**.7),l=a,c=.05,e.drift&&(s+=.05+.02*Math.sin(this.wob*7.3),l=Math.max(l,.75)),e.grounded||(s+=.13,l*=.55,c=.14),e.stunTime>0&&(s=.22+.06*Math.sin(this.wob*31),l=.1,c=.2),e.empTime>0&&(s*=.62+.1*Math.sin(this.wob*47),l*=.3,c=.09),s+=.05*e.boostVis+.1*r((i-1.3)/.7);let u=Math.sin(this.wob*.83)*.5+Math.sin(this.wob*.37+1.3)*.5;s+=.022*u-.03*Math.abs(e.steerVis),l*=.86+.14*u-.12*Math.abs(e.steerVis)}this.cut>0&&(this.cut-=t,l=.04),this.rpm+=(Math.min(1.16,s)-this.rpm)*o(t,c),this.load+=(l-this.load)*o(t,.03)}},g=4,_=class{engine;foley;place;scrape=0;calm=0;profile=-1;tunnel=0;wet=0;speed=0;constructor(e,t,n){this.engine=e.create(`ag-engine`,{detail:1,profile:0}),this.foley=e.create(`ag-foley`),this.place=[[this.engine,t],[this.foley,n]].map(([e,t])=>{let n=t.context.createStereoPanner();return e.node.connect(n).connect(t),n})}reset(e){this.scrape=0,this.calm=0,this.profile=-1;for(let t of this.place)t.pan.value=e}silence(){this.engine.p.gain.value=0,this.foley.p.gain.value=0}update(t,n,i,a,s,c,l){let u=this.engine.p,f=d(i.info.carId);f!==this.profile&&(this.profile=f,this.engine.send({profile:f}));let p=Math.max(0,i.speed)/Math.max(30,i.topSpeed);this.speed=p;let m=n.track.flagsAt(i.s),h=m&e.Tunnel?1:0;this.tunnel+=(h-this.tunnel)*o(t,.14),this.wet+=((m&e.Wet||c&&!h?1:0)-this.wet)*o(t,.3);let g=+(a.cut>0||i.drift!==0||i.boostVis>.3||!i.grounded||i.input.throttle<.5);this.calm+=(+!g-this.calm)*o(t,g?.12:3.2);let _=i.finished?.55:1,v=i.respawnTime>0?.25:1;u.rpm.value=a.rpm,u.load.value=a.load,u.boost.value=i.boostVis,u.grav.value=i.gravLock,u.gain.value=.3*l*_*v*(1-.46*this.calm)*(1+.15*this.tunnel),this.scrape=Math.max(0,this.scrape-t*5.5);let y=this.foley.p,b=i.grounded&&i.respawnTime<=0?r(Math.abs(i.slip)/16):0;y.speed.value=p<1?p:1.4-.4*Math.exp((1-p)*1.5),y.ground.value=+!!i.grounded,y.wet.value=this.wet,y.slip.value=i.drift?.3+.6*b:b>.22?b*.7:0,y.charge.value=i.driftCharge,y.drift.value=i.drift&&i.grounded?1:0,y.note.value=s,y.grav.value=i.gravLock,y.scrape.value=r(this.scrape),y.stream.value=i.slipstream,y.boost.value=i.boostVis,y.emp.value=+(i.empTime>0),y.gain.value=.27*l*(i.finished?.7:1)}},v=.5,y=.24,b=class{host;engines;foley;own=[];riv=[];box=[];dist=new Float32Array(64);near=new Uint8Array(64);taken=new Uint8Array(64);pick=0;lx=NaN;ly=0;lz=0;vx=0;vy=0;vz=0;onPass=()=>{};tunnel=0;speed=0;crowd=1;constructor(e,t,n){this.host=e,this.engines=t,this.foley=n,this.own.push(new _(e,t,n));for(let n=0;n<g;n++){let r=e.create(`ag-engine`,{detail:0,profile:n});r.node.connect(t),this.riv.push({d:r,car:-1,g:0,dop:1,side:0,ear:0})}}reset(e=1){for(;this.own.length<e;)this.own.push(new _(this.host,this.engines,this.foley));this.own.forEach((t,n)=>{t.reset(e>1?n?v:-.5:0),n>=e&&t.silence()}),this.box=[],this.tunnel=0,this.lx=NaN;for(let e of this.riv)e.car=-1,e.g=0}wall(e,t){let n=this.own[e];n&&(n.scrape=Math.max(n.scrape,r(.25+t*.16)))}silence(){for(let e of this.own)e.silence();for(let e of this.riv)e.d.p.gain.value=0}update(e,t,a,s,c,l){let u=t.cars,d=Math.min(u.length,64),f=t.phase===`racing`||t.phase===`finished`,p=a.length>1,m=s[0];for(;this.box.length<d;)this.box.push(new h);for(let t=0;t<d;t++)this.box[t].update(u[t],e,f);this.tunnel=0,this.speed=0;for(let n=0;n<a.length;n++){let r=this.own[n];r.update(e,t,u[a[n]],this.box[a[n]],n?c*1.49831:c,l,p?.78:1),this.tunnel+=r.tunnel/a.length,this.speed+=r.speed/a.length}if(this.lx===this.lx&&e>0){let t=(m.x-this.lx)/e,n=(m.y-this.ly)/e,r=(m.z-this.lz)/e,i=o(e,.12);t*t+n*n+r*r<62500&&(this.vx+=(t-this.vx)*i,this.vy+=(n-this.vy)*i,this.vz+=(r-this.vz)*i)}this.lx=m.x,this.ly=m.y,this.lz=m.z;for(let e=0;e<d;e++){let t=u[e].pos,n=1e9,r=0;if(e!==a[0]&&e!==a[1])for(let e=0;e<s.length;e++){let i=s[e],a=t.x-i.x,o=t.y-i.y,c=t.z-i.z,l=Math.sqrt(a*a+o*o+c*c);l<n&&(n=l,r=e)}this.dist[e]=n,this.near[e]=r}this.pick-=e,this.pick<=0&&(this.pick=.12,this.assign(d,u));let g=0;for(let t of this.riv){let c=t.d.p;if(t.car<0||t.car>=d){t.g+=(0-t.g)*o(e,.05),c.gain.value=t.g;continue}let l=u[t.car],m=this.box[t.car],h=Math.max(1,this.dist[t.car]),_=this.near[t.car],y=s[_];_!==t.ear&&(t.ear=_,t.side=0);let b=(l.pos.x-y.x)/h,x=(l.pos.y-y.y)/h,S=(l.pos.z-y.z)/h,C=b*y.rx+x*y.ry+S*y.rz,w=b*y.fx+x*y.fy+S*y.fz,T=_?u[a[_]].vel:null,E=T?T.x:this.vx,D=T?T.y:this.vy,O=T?T.z:this.vz,k=(E-l.vel.x)*b+(D-l.vel.y)*x+(O-l.vel.z)*S;t.dop+=(n(1+k/240,.72,1.4)-t.dop)*o(e,.05);let A=.52/(1+(h/8.5)**1.55),j=h>170?0:A*(w<0?.85:1)*(l.finished?.6:1)*(f?1:.55)*(p?.8:1);g+=j*j,t.g+=(j*this.crowd-t.g)*o(e,.05);let M=n(C*Math.min(1,h/4)*.9,-1,1);c.rpm.value=m.rpm,c.load.value=Math.max(.12,m.load),c.boost.value=l.boostVis,c.grav.value=l.gravLock,c.gain.value=t.g,c.pan.value=p?(_?v:-.5)+M*.4:M,c.doppler.value=t.dop,c.air.value=1/(1+(h/45)**1.4)*(w<-.2?.75:1);let N=w>.12?1:w<-.12?-1:0;N&&t.side&&N!==t.side&&h<11&&f&&this.own[_].speed>.3&&this.onPass(n(C*1.2,-1,1),r(.35+Math.abs(k)/40)*i(1,.4,r(h/11)),_),N&&(t.side=N)}g=Math.sqrt(g),this.crowd=g>y?(y/g)**.7:1}assign(e,t){this.taken.fill(0);for(let t of this.riv)t.car>=0&&t.car<e&&this.dist[t.car]<180?this.taken[t.car]=1:t.car=-1;for(let n=0;n<g;n++){let n=-1;for(let t=0;t<e;t++)!this.taken[t]&&this.dist[t]<160&&(n<0||this.dist[t]<this.dist[n])&&(n=t);if(n<0)return;let r=null;for(let e of this.riv)if(e.car<0){r=e;break}else(!r||this.dist[e.car]>this.dist[r.car])&&(r=e);if(!r||r.car>=0&&this.dist[r.car]<this.dist[n]*1.25+2)return;if(r.car>=0&&(this.taken[r.car]=0),r.g>.02){r.car=-1;return}r.car=n,r.side=0,this.taken[n]=1,r.d.send({profile:d(t[n].info.carId)})}}},x=`// AFTERGLOW GP audio-thread DSP: engines, continuous car foley, master limiter.
// Plain JS on purpose: loaded as raw text into an AudioWorklet (and into Node by tools/audio for offline measurement).
// No allocations inside process().

const TAU = Math.PI * 2;
const SR = sampleRate;
const K = (name, def, min, max) => ({ name, defaultValue: def, minValue: min, maxValue: max, automationRate: 'k-rate' });

let seed = 0x2545f491;
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
const noise = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed / 2147483648; };
const smooth = (ms) => 1 - Math.exp(-128 / (SR * ms * 0.001));

const SIN_N = 4096;
const SIN = new Float32Array(SIN_N + 1);
for (let i = 0; i <= SIN_N; i++) SIN[i] = Math.sin((i / SIN_N) * TAU);
/** Sine of a phase in cycles, any non-negative phase. */
const sn = (p) => { const x = (p - Math.floor(p)) * SIN_N; const i = x | 0; const a = SIN[i]; return a + (SIN[i + 1] - a) * (x - i); };
const sat = (x) => { const a = x < -3 ? -3 : x > 3 ? 3 : x; const b = a * a; return (a * (27 + b)) / (27 + 9 * b); };

/** Zero-delay state-variable filter. */
class Svf {
  constructor() { this.a = 0; this.b = 0; this.g = 0.1; this.k = 1; this.d = 1; this.lp = 0; this.bp = 0; this.hp = 0; }
  set(f, q) { const g = Math.tan(Math.PI * Math.min(f, SR * 0.45) / SR); this.g = g; this.k = 1 / q; this.d = 1 / (1 + g * (g + this.k)); }
  run(x) {
    const v3 = x - this.b;
    const v1 = this.d * (this.a + this.g * v3);
    const v2 = this.b + this.g * v1;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b;
    this.lp = v2; this.bp = v1 * this.k; this.hp = x - this.bp - v2;
    return v2;
  }
}

/** Low revs keep their full fundamental, high revs lose up to 10 dB of it. */
const clampDip = (f) => { const x = (f - 120) / 240; return 0.7 * (x < 0 ? 0 : x > 1 ? 1 : x); };

/** PolyBLEP saw, phase kept by the caller in cycles. */
const saw = (p, dt) => {
  let v = 2 * p - 1;
  if (p < dt) { const t = p / dt; v -= t + t - t * t - 1; } else if (p > 1 - dt) { const t = (p - 1) / dt; v -= t * t + t + t + 1; }
  return v;
};

/**
 * Engine characters. cyl: firing offsets over two crank turns (uneven spacing = burble), f0/f1 crank Hz at idle and at the limiter,
 * pipe: two exhaust delays in ms, form: body resonances, turbine: gear-mesh ratios to the crank, mix: [combustion, turbine, sub, air], edge: pulse sharpness.
 */
const PROFILES = [
  { cyl: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875], amp: [1, 0.55, 0.88, 0.7, 0.97, 0.48, 0.8, 0.62], f0: 13.5, f1: 62, pipe: [3.1, 4.7], form: [118, 430, 1650], turbine: [19, 27.4, 38.2], mix: [1, 0.55, 0.9, 0.5], edge: 1, rough: 0.1, lv: 0.75 },
  { cyl: [0, 0.1667, 0.3333, 0.5, 0.6667, 0.8333], amp: [1, 0.58, 0.9, 0.5, 0.96, 0.62], f0: 17, f1: 84, pipe: [2.3, 3.4], form: [165, 620, 2300], turbine: [15, 21.6, 29.3], mix: [0.95, 0.6, 0.75, 0.55], edge: 1.35, rough: 0.07, lv: 0.8 },
  { cyl: [0, 0.09, 0.25, 0.34, 0.5, 0.59, 0.75, 0.84], amp: [1, 0.55, 0.9, 0.6, 0.95, 0.52, 0.88, 0.62], f0: 11.5, f1: 52, pipe: [3.7, 5.9], form: [92, 300, 1250], turbine: [23, 31.7, 44], mix: [1.1, 0.42, 1, 0.45], edge: 0.8, rough: 0.14, lv: 0.6 },
  { cyl: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9], amp: [1, 0.55, 0.9, 0.48, 0.96, 0.6, 0.84, 0.5, 0.98, 0.44], f0: 15, f1: 72, pipe: [2.75, 4.3], form: [170, 800, 2700], turbine: [17, 24.8, 33.1], mix: [0.9, 0.62, 0.7, 0.6], edge: 1.6, rough: 0.08, lv: 0.86 },
  { cyl: [0, 0.25, 0.5, 0.75], amp: [1, 0.8, 0.94, 0.86], f0: 19, f1: 92, pipe: [2.9, 5.2], form: [140, 560, 1900], turbine: [12.5, 18.9, 25.2], mix: [0.8, 0.85, 0.7, 0.6], edge: 1.1, rough: 0.12, lv: 0.88 },
  { cyl: [0, 0.31, 0.5, 0.81], amp: [1, 0.78, 0.9, 0.7], f0: 16, f1: 76, pipe: [3.1, 4.6], form: [108, 600, 1500], turbine: [16, 23.3, 35.5], mix: [1, 0.5, 0.95, 0.5], edge: 0.95, rough: 0.16, lv: 0.58 },
  { cyl: [0, 0.3333, 0.6667], amp: [1, 0.88, 0.94], f0: 23, f1: 112, pipe: [2.1, 3.1], form: [210, 860, 2650], turbine: [9.5, 14.2, 20.3], mix: [0.7, 1, 0.6, 0.7], edge: 1.3, rough: 0.08, lv: 0.84 },
  { cyl: [0, 0.0833, 0.1667, 0.25, 0.3333, 0.4167, 0.5, 0.5833, 0.6667, 0.75, 0.8333, 0.9167], amp: [1, 0.42, 0.86, 0.5, 0.97, 0.38, 0.9, 0.46, 0.99, 0.4, 0.84, 0.52], f0: 11.5, f1: 54, pipe: [2.35, 3.6], form: [150, 610, 2900], turbine: [21, 29.5, 41], mix: [0.85, 0.72, 0.75, 0.55], edge: 1.5, rough: 0.07, lv: 1.17 },
];

class EngineProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [K('rpm', 0, 0, 1.3), K('load', 0, 0, 1), K('boost', 0, 0, 1), K('grav', 0, 0, 1), K('gain', 0, 0, 2), K('pan', 0, -1, 1), K('doppler', 1, 0.5, 2), K('air', 1, 0, 1)];
  }

  constructor(o) {
    super();
    const p = (o && o.processorOptions) || {};
    this.detail = p.detail ? 1 : 0;
    this.setProfile(p.profile || 0);
    this.ph = rnd(); this.tp = new Float64Array(3); this.sp = 0;
    this.cur = new Float32Array(8);
    this.primed = false;
    this.jit = new Float32Array(12).fill(1); this.last = new Float32Array(12);
    this.dl = new Float32Array(2048); this.w = 0; this.c1 = 0; this.c2 = 0;
    this.f1 = new Svf(); this.f2 = new Svf(); this.f3 = new Svf(); this.lpf = new Svf(); this.nf = new Svf(); this.bf = new Svf(); this.sf = new Svf(); this.fu = new Svf(); this.fu2 = new Svf();
    this.dcx = 0; this.dcy = 0; this.wander = 0; this.wt = 0; this.flut = 0;
    this.prevLoad = 0; this.crack = 0; this.pop = 0; this.popE = 0;
    this.dR = new Float32Array(1024); this.dw = 0; this.air1 = 0; this.air2 = 0;
    this.port.onmessage = (e) => { if (e.data.profile !== undefined) this.setProfile(e.data.profile); if (e.data.stop) this.dead = true; };
  }

  setProfile(i) { this.p = PROFILES[((i % PROFILES.length) + PROFILES.length) % PROFILES.length]; }

  process(_in, outs, P) {
    if (this.dead) return false;
    const out = outs[0]; const L = out[0]; const R = out[1] || out[0]; const n = L.length;
    const c = this.cur; const p = this.p;
    const tg = [P.rpm[0], P.load[0], P.boost[0], P.grav[0], P.gain[0], P.pan[0], P.doppler[0], P.air[0]];
    return this.render(L, R, n, c, p, tg);
  }

  render(L, R, n, c, p, tg) {
    if (!this.primed) { for (let i = 0; i < 8; i++) c[i] = tg[i]; this.primed = true; }
    // rpm follows quickly, load slower, so throttle blips have a body
    const k0 = smooth(16); const k1 = smooth(28); const k2 = smooth(60);
    const rpm0 = c[0]; const gain0 = c[4]; const pan0 = c[5];
    c[0] += (tg[0] - c[0]) * k0; c[1] += (tg[1] - c[1]) * k1; c[2] += (tg[2] - c[2]) * k2; c[3] += (tg[3] - c[3]) * k2;
    c[4] += (tg[4] - c[4]) * k1; c[5] += (tg[5] - c[5]) * k1; c[6] += (tg[6] - c[6]) * k1; c[7] += (tg[7] - c[7]) * k1;
    if (c[4] < 1e-4 && tg[4] < 1e-4) { L.fill(0); if (R !== L) R.fill(0); return true; }
    // slow random drift and flutter: nothing real holds a perfectly static pitch
    if (--this.wt <= 0) { this.wt = 40 + rnd() * 90; this.wander = noise() * 0.018; }
    this.flut += (this.wander - this.flut) * 0.02;
    const load = c[1]; const boost = c[2]; const grav = c[3];
    const r = Math.min(1.25, c[0]);
    // overrun crackle after a lift at high revs
    const fall = this.prevLoad - load; this.prevLoad += (load - this.prevLoad) * 0.06;
    if (this.detail && fall > 0.12 && r > 0.45) this.crack = Math.min(1, this.crack + fall * 0.25);
    this.crack *= 0.986;

    const span = p.f1 - p.f0;
    const fA = (p.f0 + span * rpm0) * c[6] * (1 + this.flut) * (1 + 0.05 * boost);
    const fB = (p.f0 + span * c[0]) * c[6] * (1 + this.flut) * (1 + 0.05 * boost);
    const nc = p.cyl.length;
    const fire = fB * nc * 0.5 * 2; // crank here is half-speed: one cycle = two turns
    const dop = c[6];
    const open = 0.18 + 0.82 * load;
    const dec = (5 + 9 * p.edge * open + 3 * r);                 // pulse decay per cylinder slot
    const atk = Math.max(0.02, 10 * fB * nc / SR);
    this.f1.set(p.form[0] * (1 + 0.25 * r) * dop, 1.2); this.f2.set(p.form[1] * (1 + 0.2 * r) * dop, 1.2); this.f3.set(p.form[2] * (1 + 0.15 * r) * dop, 1.5);
    const cut = (480 + 3900 * open * (0.35 + 0.65 * r) + 1500 * boost) * (1 - 0.55 * grav) * (0.22 + 0.78 * c[7]);
    this.lpf.set(cut * p.edge ** 0.4 + 200, 0.72);
    this.nf.set((520 + 1900 * r) * dop, 1.1); this.bf.set((300 + 900 * boost + 500 * r), 0.8);
    this.sf.set(Math.min(9000, 1200 + 7000 * c[7]), 0.7);
    // tracking dips on the firing rate and twice that: the growl between the orders carries the sound, not one whistle
    this.fu.set(Math.max(60, fB * nc), 1.6); this.fu2.set(Math.max(120, fB * nc * 2), 2.2); const dip = clampDip(fB * nc);
    const d1 = p.pipe[0] * 0.001 * SR / dop; const d2 = p.pipe[1] * 0.001 * SR / dop;
    const drive = 1.1 + 1.9 * load + 1.2 * boost;
    const gc = p.mix[0] * (0.5 + 0.5 * load) * (1 - 0.5 * grav);
    // turbine: audible as a halo, never a dentist's drill: capped level, softened as it climbs
    const gt = p.mix[1] * (0.012 + 0.05 * r * r) * (0.55 + 0.45 * load + 0.5 * boost + 0.7 * grav);
    const gs = p.mix[2] * (0.34 - 0.12 * r) * (0.6 + 0.4 * load);
    const ga = p.mix[3] * (0.02 + 0.10 * r * open + 0.16 * boost);
    // sub: two octave-related partials of the firing rate cross-fade so there is always weight between 38 and 110 Hz, without octave jumps
    const oct = Math.log2(Math.max(38.01, fire) / 38); const ok = Math.floor(oct); const of = oct - ok;
    const dv1 = 1 / (1 << ok); const dv2 = 2 * dv1; const ga1 = Math.sin(of * Math.PI / 2); const ga2 = Math.cos(of * Math.PI / 2) * 0.8;
    const airK = 0.08 + 0.92 * c[7] * c[7];
    const aL = Math.cos((c[5] + 1) * Math.PI / 4) * 1.4142; const aR = Math.sin((c[5] + 1) * Math.PI / 4) * 1.4142;
    const aL0 = Math.cos((pan0 + 1) * Math.PI / 4) * 1.4142; const aR0 = Math.sin((pan0 + 1) * Math.PI / 4) * 1.4142;
    const nt = this.detail ? 3 : 1;
    const dl = this.dl; const M = 2047;
    const cyl = p.cyl; const amp = p.amp;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const f = fA + (fB - fA) * u;
      this.ph += f / SR; if (this.ph >= 1) this.ph -= 1;
      // combustion: one shaped pressure pulse per cylinder, each with its own weight and cycle-to-cycle variation
      let x = 0;
      for (let j = 0; j < nc; j++) {
        let q = this.ph - cyl[j]; if (q < 0) q += 1;
        if (q < this.last[j]) { this.jit[j] = 1 + noise() * p.rough * (1.6 - load * 0.7); }
        this.last[j] = q;
        const y = q * nc;
        if (y < 1.6) x += amp[j] * this.jit[j] * Math.exp(-y * dec * 0.42) * (y < atk ? y / atk : 1);
      }
      const nz = noise();
      x = x * 1.25 + nz * x * (0.18 + 0.2 * r) * open;
      const dy = x - this.dcx + 0.9965 * this.dcy; this.dcx = x; this.dcy = dy; x = dy;
      // two exhaust paths with reflections
      const w = this.w;
      const r1 = w - d1; const i1 = Math.floor(r1); const e1 = r1 - i1;
      const r2 = w - d2; const i2 = Math.floor(r2); const e2 = r2 - i2;
      const t1 = dl[i1 & M] * (1 - e1) + dl[(i1 + 1) & M] * e1;
      const t2 = dl[i2 & M] * (1 - e2) + dl[(i2 + 1) & M] * e2;
      this.c1 += 0.42 * (t1 - this.c1); this.c2 += 0.34 * (t2 - this.c2);
      dl[w & M] = x - 0.46 * this.c1 - 0.3 * this.c2; this.w = (w + 1) & 0xffff; if (this.w < 2048 && w > 60000) { this.w = 2048 + (this.w & M); }
      const pipe = x * 0.6 + this.c1 * 0.75 + this.c2 * 0.55;
      this.f1.run(pipe); this.f2.run(pipe); this.f3.run(pipe);
      let y = pipe * 0.45 + this.f1.bp * 1.1 + this.f2.bp * (0.6 + 0.5 * open) + this.f3.bp * (0.22 + 0.5 * open * r);
      this.fu.run(y); y -= this.fu.bp * dip; this.fu2.run(y); y -= this.fu2.bp * dip * 0.45;
      y = sat(y * drive * 1.35) / (0.6 + 0.28 * drive);
      y = this.lpf.run(y) * gc;
      // overrun pops
      if (this.crack > 0.03) {
        if (rnd() < 0.0009 * this.crack) { this.popE = 0.35 + 0.65 * rnd(); }
        this.popE *= 0.9955;
        this.pop += (noise() * this.popE - this.pop) * 0.35;
        y += this.pop * 0.9 * gc;
      }
      // turbine halo with slow beating
      let tb = 0;
      for (let j = 0; j < nt; j++) {
        this.tp[j] += (f * p.turbine[j]) / SR; if (this.tp[j] >= 1) this.tp[j] -= 1;
        tb += sn(this.tp[j] + 0.11 * sn(this.ph * 2 + j * 0.3)) * (j === 0 ? 1 : j === 1 ? 0.6 : 0.34);
      }
      this.sp += f * nc / SR; if (this.sp >= 64) this.sp -= 64;
      const sb = (sn(this.sp * dv1) * ga1 + sn(this.sp * dv2) * ga2) * gs;
      this.nf.run(nz);
      const ar = this.nf.bp * ga * (0.55 + Math.min(1.2, x > 0 ? x : 0));
      this.bf.run(noise());
      const jet = this.bf.bp * boost * 0.2;
      let m = y + tb * gt + sb + ar + jet;
      // distance: one more gentle roll-off
      if (c[7] < 0.995) { m = this.sf.run(m); this.air1 += airK * (m - this.air1); m = this.air1; }
      const g = gain0 + (c[4] - gain0) * u;
      m = sat(m * 0.95) * g * p.lv;
      // short decorrelating delay for width on the player car, mids only
      if (this.detail) {
        const dR = this.dR; const dw = this.dw;
        const hi = (y * 0.32 + tb * gt * 0.5 + jet * 0.7) * g;
        dR[dw] = hi; const s = dR[(dw - 331) & 1023]; this.dw = (dw + 1) & 1023;
        L[i] = m + s * 0.55; R[i] = m - s * 0.55;
      } else {
        L[i] = m * (aL0 + (aL - aL0) * u);
        R[i] = m * (aR0 + (aR - aR0) * u);
      }
    }
    return true;
  }
}

/** Everything else the player's car says continuously. */
class FoleyProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [K('speed', 0, 0, 1.4), K('ground', 1, 0, 1), K('wet', 0, 0, 1), K('slip', 0, 0, 1), K('charge', 0, 0, 3), K('drift', 0, 0, 1), K('note', 220, 40, 2000), K('grav', 0, 0, 1),
      K('scrape', 0, 0, 1), K('stream', 0, 0, 1), K('boost', 0, 0, 1), K('gain', 0, 0, 2), K('emp', 0, 0, 1)];
  }

  constructor() {
    super();
    this.c = new Float32Array(13); this.t = new Float32Array(13); this.primed = false;
    const F = () => new Svf();
    this.wl = F(); this.wr = F(); this.wh = F(); this.rl = F(); this.rr = F(); this.hs = F(); this.s1 = F(); this.s2 = F(); this.sl = F(); this.cf = F(); this.cg = F();
    this.gf = F(); this.sc1 = F(); this.sc2 = F(); this.sc3 = F(); this.st = F(); this.bl = F(); this.br = F(); this.rot = F();
    this.pk = new Float32Array(6); this.gust = 0; this.gt = 0; this.gc = 0; this.gust2 = 0;
    this.p = new Float64Array(12); this.grain = 0; this.grainE = 0; this.cr = 0; this.crE = 0; this.sj = 0; this.fr = 0;
    this.nHz = 220;
    this.port.onmessage = (e) => { if (e.data.stop) this.dead = true; };
  }

  process(_in, outs, P) {
    if (this.dead) return false;
    const t = this.t;
    t[0] = P.speed[0]; t[1] = P.ground[0]; t[2] = P.wet[0]; t[3] = P.slip[0]; t[4] = P.charge[0]; t[5] = P.drift[0]; t[6] = P.note[0]; t[7] = P.grav[0];
    t[8] = P.scrape[0]; t[9] = P.stream[0]; t[10] = P.boost[0]; t[11] = P.gain[0]; t[12] = P.emp[0];
    return this.render(outs[0][0], outs[0][1] || outs[0][0], outs[0][0].length);
  }

  render(L, R, n) {
    const c = this.c; const t = this.t;
    if (!this.primed) { for (let i = 0; i < 13; i++) c[i] = t[i]; this.primed = true; }
    const g0 = c[11]; const dr0 = c[5]; const sc0 = c[8]; const sl0 = c[3];
    const ka = smooth(40); const kf = smooth(18);
    for (let i = 0; i < 13; i++) c[i] += (t[i] - c[i]) * (i === 8 || i === 3 || i === 1 || i === 5 ? kf : ka);
    if (c[11] < 1e-4 && t[11] < 1e-4) { L.fill(0); if (R !== L) R.fill(0); return true; }
    const v = Math.min(1.35, c[0]);
    if (--this.gt <= 0) { this.gt = 60 + rnd() * 200; this.gc = noise(); }
    this.gust += (this.gc - this.gust) * 0.012; this.gust2 += (this.gust - this.gust2) * 0.02;
    const gu = 1 + this.gust * 0.35;
    // wind: broadband rush with a separate, quieter ear-level hiss
    const v2 = v * v;
    this.wl.set((260 + 1150 * v2) * (1 + 0.25 * this.gust), 0.75); this.wr.set((260 + 1150 * v2) * (1 + 0.25 * this.gust2 + 0.05), 0.75);
    this.wh.set(2600 + 2600 * v, 0.6);
    const gW = 0.42 * v2 * gu * (1 - 0.25 * c[7]) * (1 + 0.5 * (1 - c[1]) * v); const gWh = 0.05 * v2 * v;
    // road
    const road = c[1] * (1 - c[7]) * v;
    this.rl.set(120 + 210 * v, 0.9); this.rr.set(128 + 220 * v, 0.9); this.hs.set(4200, 0.5);
    const gR = 0.75 * road; const gWet = 0.11 * c[2] * road * (0.4 + v);
    // tyres searing light into the road: two moving friction resonances plus sizzle
    const f1 = 620 + 420 * v + 90 * this.gust + 120 * c[4]; this.s1.set(f1, 5.5); this.s2.set(f1 * 1.92, 6.5); this.sl.set(3400 + 900 * c[4], 0.7);
    // charge tone: root → fifth → octave → octave and fifth, with colour and pulse per tier
    const q = c[4]; const tier = Math.min(3, Math.floor(q + 0.02)); const frac = Math.min(1, q - tier + 0.0001);
    const ratio = tier === 0 ? 1 : tier === 1 ? 1.49831 : tier === 2 ? 2 : 2.99661;
    this.nHz += (c[6] * ratio - this.nHz) * smooth(22);
    const hz = this.nHz * (1 + 0.012 * frac);
    const trem = tier === 0 ? 5 + 3 * frac : tier === 1 ? 8 + 3 * frac : tier === 2 ? 12 + 4 * frac : 18;
    const bright = 0.25 + 0.25 * tier + 0.2 * frac;
    this.cf.set(Math.min(9000, hz * (1.5 + 5.5 * bright)), 1.4 + 0.5 * tier);
    this.cg.set(hz * 2 * (1 + 0.5 * frac), 7);
    const gC = 0.17 + 0.05 * tier + 0.05 * frac;
    const tremD = 0.18 + 0.12 * tier;
    const dt = hz / SR;
    // grav rotors
    this.gf.set((230 + 620 * v) * (1 + 0.3 * this.gust2), 1.6); this.rot.set(700 + 1500 * v, 1.4);
    const gG = 0.11 * c[7] * (1 + 0.35 * this.gust); const gRot = 0.30 * c[7] * v;
    // wall scrape
    this.sc1.set(1750 + 700 * v, 3.2); this.sc2.set(3350 + 900 * v, 4.5); this.sc3.set(420, 1.2);
    // slipstream: a clean pitched rush that climbs as it charges
    const stq = c[9]; this.st.set(480 * Math.pow(2, 1.35 * stq), 7 + 9 * stq); const gSt = 2.4 * stq * (0.4 + 0.6 * stq);
    this.bl.set(420 + 1500 * c[10], 0.7); this.br.set(460 + 1500 * c[10], 0.7); const gB = 0.42 * c[10];
    const p = this.p; const pk = this.pk;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const a = noise(); const b = noise();
      // cheap pink-ish tilt
      pk[0] += 0.05 * (a - pk[0]); pk[1] += 0.05 * (b - pk[1]); pk[2] += 0.3 * (a - pk[2]); pk[3] += 0.3 * (b - pk[3]);
      const pa = pk[0] * 2.4 + pk[2] * 0.8 + a * 0.12; const pb = pk[1] * 2.4 + pk[3] * 0.8 + b * 0.12;
      let l = 0; let r = 0;
      this.wl.run(pa); this.wr.run(pb); l += this.wl.bp * gW; r += this.wr.bp * gW;
      this.wh.run(a); l += this.wh.bp * gWh; r += (this.wh.bp * 0.6 + b * 0.12) * gWh;
      this.rl.run(pa); this.rr.run(pb); l += (this.rl.bp * 1.0 + this.rl.lp * 0.25) * gR; r += (this.rr.bp * 1.0 + this.rr.lp * 0.25) * gR;
      if (gWet > 1e-4) { this.hs.run(b); l += this.hs.bp * gWet; r += (this.hs.bp * 0.5 + a * 0.4) * gWet; }
      const sl = sl0 + (c[3] - sl0) * u;
      if (sl > 0.002) {
        this.sj += (a - this.sj) * 0.06;
        const x = a * 0.75 + this.sj * 2.2; this.s1.run(x); this.s2.run(x); this.sl.run(b);
        if (rnd() < 0.0011 * sl * (1 + q)) this.crE = 1; this.crE *= 0.982;
        const y = (this.s1.bp * 0.62 + this.s2.bp * 0.30 + this.sl.bp * 0.20 + b * this.crE * 0.5) * sl;
        l += y * 0.62; r += y * 0.62 + this.sl.bp * sl * 0.05;
      }
      const dr = dr0 + (c[5] - dr0) * u;
      if (dr > 0.002) {
        p[0] += dt; if (p[0] >= 1) p[0] -= 1; p[1] += dt * 1.006; if (p[1] >= 1) p[1] -= 1; p[2] += dt * 0.994; if (p[2] >= 1) p[2] -= 1; p[3] += dt * 0.5; if (p[3] >= 1) p[3] -= 1;
        p[4] += trem / SR; if (p[4] >= 1) p[4] -= 1;
        const s0 = sn(p[0]) * 0.8 + sn(p[3]) * 0.4; const sw = (saw(p[0], dt) + saw(p[1], dt) + saw(p[2], dt)) * 0.32;
        const mixS = Math.min(1, 0.12 + 0.3 * tier + 0.1 * frac);
        let y = s0 * (1 - mixS) + sw * mixS + a * 0.10;
        this.cf.run(y); this.cg.run(b); y = sat((this.cf.lp + this.cg.bp * 0.10) * (1 + 0.5 * tier));
        y *= gC * dr * (1 - tremD + tremD * sn(p[4])) * (c[1] * 0.6 + 0.4);
        const wd = (saw(p[1], dt) - saw(p[2], dt)) * 0.10 * mixS * gC * dr;
        l += y + wd; r += y - wd;
      }
      if (c[7] > 0.003) {
        p[5] += 55.0 / SR; if (p[5] >= 1) p[5] -= 1; p[6] += 82.6 / SR; if (p[6] >= 1) p[6] -= 1; p[7] += 110.7 / SR; if (p[7] >= 1) p[7] -= 1; p[8] += (17 + 46 * v) / SR; if (p[8] >= 1) p[8] -= 1;
        const h = saw(p[5], 55 / SR) * 0.5 + saw(p[6], 82.6 / SR) * 0.35 + saw(p[7], 110.7 / SR) * 0.4;
        this.gf.run(h); const chop = 0.5 + 0.5 * sn(p[8]); this.rot.run(pa);
        const y = this.gf.lp * gG; const z = this.rot.bp * gRot * chop * chop;
        l += y + z; r += y + this.rot.bp * gRot * (1 - chop) * (1 - chop);
      }
      const sc = sc0 + (c[8] - sc0) * u;
      if (sc > 0.002) {
        if (rnd() < 0.018 + 0.05 * v) this.grain = 0.35 + 0.65 * rnd(); this.grainE += (this.grain - this.grainE) * 0.05; this.grain *= 0.9982;
        const x = a * this.grainE; this.sc1.run(x); this.sc2.run(x); this.sc3.run(pa);
        const y = sat((this.sc1.bp * 1.5 + this.sc2.bp * 1.0 + this.sc3.bp * 0.8 + x * 0.35) * 1.5) * sc * 0.55; l += y; r += y * 0.92 + this.sc2.bp * sc * 0.12;
      }
      if (gSt > 1e-3) { this.st.run(pa * 0.5 + a * 0.3); const y = this.st.bp * gSt; l += y; r += y * 0.75 + pb * 0.05 * gSt; }
      if (gB > 1e-3) { this.bl.run(pa); this.br.run(pb); l += sat(this.bl.bp * 1.6) * gB; r += sat(this.br.bp * 1.6) * gB; }
      if (c[12] > 0.003) { if (rnd() < 0.0016) this.fr = 0.3 + rnd(); this.fr *= 0.997; const y = noise() * this.fr * this.fr * c[12] * 0.14; l += y; r -= y * 0.6; }
      const g = g0 + (c[11] - g0) * u;
      L[i] = l * g; R[i] = r * g;
    }
    return true;
  }
}

/** Stereo-linked look-ahead brick wall. Input is delayed 3 ms; reduction is smoothed so it never clicks. */
class LimiterProcessor extends AudioWorkletProcessor {
  constructor(o) {
    super();
    this.ceil = (o && o.processorOptions && o.processorOptions.ceiling) || 0.84;
    this.N = 256; this.look = 144;
    this.l = new Float32Array(this.N); this.r = new Float32Array(this.N); this.w = 0;
    this.need = new Float32Array(this.N).fill(1);
    this.env = 1; this.avg = new Float32Array(64).fill(1); this.ai = 0; this.sum = 64; this.pl = 0; this.pr = 0;
    this.rel = 1 - Math.exp(-1 / (SR * 0.09)); this.min = 1; this.mi = 0; this.gr = 1; this.cnt = 0;
  }

  process(ins, outs) {
    const I = ins[0]; const O = outs[0];
    if (!I || !I.length) return true;
    const a = I[0]; const b = I[1] || I[0]; const x = O[0]; const y = O[1] || O[0]; const M = this.N - 1; const need = this.need;
    for (let i = 0; i < a.length; i++) {
      const u = a[i]; const v = b[i]; const w = this.w;
      this.l[w] = u; this.r[w] = v;
      // sample peak plus the midpoint estimate, which catches most inter-sample overs
      let pk = Math.abs(u); let q = Math.abs(v); if (q > pk) pk = q;
      q = Math.abs(u + this.pl) * 0.62; if (q > pk) pk = q; q = Math.abs(v + this.pr) * 0.62; if (q > pk) pk = q;
      this.pl = u; this.pr = v;
      const nd = pk > this.ceil ? this.ceil / pk : 1;
      need[w] = nd;
      // sliding minimum over the look-ahead (rescans only when the old minimum leaves)
      if (nd <= this.min) { this.min = nd; this.mi = w; } else if (((w - this.mi) & M) >= this.look) {
        let mn = 2; let k = w; for (let j = 0; j < this.look; j++) { const z = need[(w - j) & M]; if (z < mn) { mn = z; k = (w - j) & M; } } this.min = mn; this.mi = k;
      }
      const t = this.min; this.env = t < this.env ? t : this.env + (t - this.env) * this.rel;
      this.sum += this.env - this.avg[this.ai]; this.avg[this.ai] = this.env; this.ai = (this.ai + 1) & 63;
      if (this.ai === 0) { let s = 0; for (let j = 0; j < 64; j++) s += this.avg[j]; this.sum = s; }
      const g = this.sum * 0.015625;
      const d = (w - this.look + 32) & M;
      x[i] = this.l[d] * g; y[i] = this.r[d] * g;
      this.w = (w + 1) & M;
    }
    return true;
  }
}

registerProcessor('ag-engine', EngineProcessor);
registerProcessor('ag-foley', FoleyProcessor);
registerProcessor('ag-limiter', LimiterProcessor);
`,S=class{ctx;classes=null;ready=!1;native;constructor(e){this.ctx=e,this.native=!!e.audioWorklet&&typeof AudioWorkletNode<`u`}async load(){if(this.native){let e=location.protocol===`file:`,t=e?`data:text/javascript;charset=utf-8,${encodeURIComponent(x)}`:URL.createObjectURL(new Blob([x],{type:`text/javascript`}));try{await this.ctx.audioWorklet.addModule(t),this.ready=!0;return}catch(e){console.info(`no audio worklet here, using the script processor:`,e),this.native=!1}finally{e||URL.revokeObjectURL(t)}}let e={};class t{port={onmessage:null,postMessage(){}}}Function(`AudioWorkletProcessor`,`registerProcessor`,`sampleRate`,x)(t,(t,n)=>{e[t]=n},this.ctx.sampleRate),this.classes=e,this.ready=!0}create(e,t={}){if(this.native){let n=new AudioWorkletNode(this.ctx,e,{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:t}),r={};return n.parameters.forEach((e,t)=>{r[t]=e}),{node:n,p:r,send:e=>n.port.postMessage(e)}}let n=this.classes[e],r=new n({processorOptions:t}),i={},a={};for(let e of n.parameterDescriptors??[]){let t=i[e.name]=new Float32Array([e.defaultValue]);a[e.name]={get value(){return t[0]},set value(e){t[0]=e}}}let o=this.ctx.createScriptProcessor(1024,0,2),s=new Float32Array(128),c=new Float32Array(128),l=[[s,c]];return o.onaudioprocess=e=>{let t=e.outputBuffer.getChannelData(0),n=e.outputBuffer.getChannelData(1);for(let e=0;e<t.length;e+=128)r.process([],l,i),t.set(s,e),n.set(c,e)},{node:o,p:a,send:e=>r.port.onmessage?.({data:e})}}limiter(e){if(this.native)return new AudioWorkletNode(this.ctx,`ag-limiter`,{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:`explicit`,processorOptions:{ceiling:e}});let t=this.ctx.createDynamicsCompressor();return t.threshold.value=-6,t.ratio.value=20,t.knee.value=0,t.attack.value=.001,t.release.value=.09,t}},C={meridian:{stems:[`meridian.base.webm`,`meridian.drive.webm`,`meridian.peak.webm`],bpm:124,bar:1.9354839,intro:7.741935,loopStart:10.9419375,loopEnd:119.3290417,climax:54.193548,root:2,minor:!1,chords:[[0,7,2756],[1,6,1108],[2,11,2630],[3,9,2705],[3.5,2,2133],[4,7,2756],[5,6,1618],[6,11,2630],[7,9,2705],[7.5,2,2133],[8,7,2756],[9,6,1108],[10,11,2630],[11,4,2388],[12,7,2756],[13,6,1618],[14,11,2630],[15,9,2705],[15.5,2,2133],[16,7,2756],[17,6,1108],[18,11,2630],[19,4,2388],[19.5,9,2756],[20,4,2260],[21,6,594],[22,7,2756],[23,9,2756],[24,4,2260],[25,6,1108],[26,7,2756],[26.5,8,2340],[27,9,2756],[27.5,9,2754],[28,7,2756],[29,9,2754],[30,6,594],[31,11,2630],[32,4,2260],[33,9,2756],[34,2,598],[35,2,2133],[36,7,2756],[37,9,2754],[38,6,594],[39,11,2633],[40,4,2260],[41,7,1172],[42,2,580],[42.5,11,2628],[43,4,2260],[43.5,9,2756],[44,10,1573],[45,0,661],[46,2,598],[48,10,1573],[49,0,661],[50,4,2260],[51,9,2756],[52,7,2756],[53,9,2754],[54,6,594],[55,11,2630],[56,4,2260],[57,7,1172],[58,2,598],[59,9,2705],[59.5,2,2133]],bars:60,introBars:4},shinkai:{stems:[`shinkai.base.webm`,`shinkai.drive.webm`,`shinkai.peak.webm`],bpm:172,bar:1.3953488,intro:11.162791,loopStart:14.3627917,loopEnd:114.8279167,climax:66.976744,root:5,minor:!0,chords:[[0,5,425],[2,1,299],[4,10,1315],[6,0,1187],[8,5,425],[10,1,299],[12,10,1315],[14,6,1122],[15,0,1171],[16,5,425],[18,1,299],[20,8,1417],[22,0,1187],[23,0,1171],[24,1,299],[26,3,1193],[28,0,1161],[30,5,425],[32,1,299],[34,3,1193],[36,8,1417],[37,0,1161],[38,6,1122],[39,0,1171],[40,10,1315],[42,5,425],[44,6,1123],[46,0,1187],[47,0,1171],[48,5,425],[50,5,425],[52,6,1122],[54,5,425],[56,5,425],[58,5,425],[60,1,299],[62,0,1171],[64,5,425],[66,6,1122],[68,5,425],[70,10,1315],[71,0,1171],[72,1,299],[74,3,1193],[76,5,425],[78,6,1122],[79,0,1171]],bars:80,introBars:8},perihelion:{stems:[`perihelion.base.webm`,`perihelion.drive.webm`,`perihelion.peak.webm`],bpm:138,bar:1.7391304,intro:6.956522,loopStart:10.1565208,loopEnd:121.460875,climax:62.608696,root:7,minor:!0,chords:[[0,7,1668],[2,3,1676],[4,7,1700],[6,3,1164],[8,0,1165],[10,2,645],[11,2,580],[12,7,1700],[14,3,1164],[16,8,393],[18,2,645],[19,2,580],[20,3,1196],[21,5,549],[22,7,1700],[23,10,1060],[24,3,1196],[25,0,1165],[26,8,393],[27,2,645],[28,3,1196],[29,5,549],[30,7,1700],[31,10,1060],[32,0,1165],[33,3,1164],[34,2,645],[35,2,580],[36,7,1156],[37,3,1164],[38,10,1060],[39,5,545],[40,7,1156],[41,3,1164],[42,8,393],[43,2,580],[44,7,1156],[45,3,1164],[46,10,1060],[47,5,545],[48,7,1156],[49,3,1164],[50,0,1165],[51,2,645],[51.5,2,580],[52,7,1156],[54,7,1156],[55,8,265],[56,7,1156],[58,3,1164],[59,2,589],[60,3,1164],[61,5,545],[62,7,1156],[63,10,1060],[64,3,1164],[65,5,545],[66,8,393],[67,2,645],[67.5,2,580]],bars:68,introBars:4},boreal:{stems:[`boreal.base.webm`,`boreal.drive.webm`,`boreal.peak.webm`],bpm:130,bar:1.8461538,intro:7.384615,loopStart:10.984625,loopEnd:129.1384792,climax:51.692308,root:4,minor:!1,chords:[[0,4,2392],[2,6,1090],[4,4,2392],[6,6,1090],[8,1,2330],[10,9,2834],[11,11,2834],[12,4,2392],[13,8,2376],[14,9,2834],[16,1,2330],[17,11,2376],[18,9,2834],[19,11,2834],[20,6,850],[22,8,2376],[24,9,2834],[26,11,2642],[27,11,2120],[28,9,2834],[29,4,2320],[30,6,850],[31,1,2322],[32,9,2834],[33,4,2320],[34,11,2642],[35,11,2120],[36,9,2834],[37,4,2320],[38,1,2330],[39,11,2376],[40,6,850],[41,4,2320],[42,9,2834],[43,11,2642],[43.5,11,2120],[44,0,2257],[46,8,2376],[48,2,838],[50,6,850],[52,1,2330],[53,4,2320],[54,9,2834],[55,11,2642],[55.5,11,2120],[56,9,2834],[57,11,2376],[58,1,2330],[59,8,2376],[60,9,2834],[61,11,2120],[62,8,2376],[63,1,2330],[64,6,850],[65,4,2320],[66,9,2834],[67,11,2642],[67.5,11,2120]],bars:68,introBars:4},title:{stems:[`title.webm`],bpm:100,bar:2.4,intro:9.6,loopStart:13.6,loopEnd:80.8,climax:0,root:2,minor:!1,chords:[[0,2,596],[2,7,2756],[3,9,2708],[4,2,596],[5,11,2630],[6,7,2756],[7,9,2756],[8,2,596],[9,6,594],[10,7,2756],[11,7,1172],[12,11,2630],[13,6,594],[14,7,2756],[15,2,580],[16,4,2260],[17,6,594],[18,7,2756],[19,9,2756],[19.5,9,2754],[20,10,1573],[21,0,661],[22,2,596],[23,11,2630],[24,10,1573],[25,0,661],[26,7,2756],[27,9,2756],[28,7,2756],[29,9,2708],[30,2,596],[31,9,2708]],bars:32,introBars:4},garage:{stems:[`garage.webm`],bpm:86,bar:2.7906977,intro:0,loopStart:3,loopEnd:69.97675,climax:0,root:7,minor:!1,chords:[[0,0,2197],[1,11,2628],[1.5,4,2452],[2,9,2705],[3,2,2133],[3.5,2,589],[4,7,2756],[5,4,2260],[6,9,2705],[7,0,649],[7.5,2,2133],[8,0,2197],[9,11,2628],[9.5,4,2452],[10,9,2705],[11,2,2133],[11.5,2,589],[12,7,2756],[13,1,2194],[13.5,6,1108],[14,11,2630],[14.5,4,2356],[15,9,2705],[15.5,2,2133],[16,3,1196],[17,5,677],[18,7,2756],[19,4,2260],[20,3,1196],[21,5,677],[22,11,2628],[22.5,4,2452],[23,9,2705],[23.5,2,2133]],bars:24,introBars:0},results:{stems:[`results.webm`],bpm:112,bar:2.1428571,intro:0,loopStart:3,loopEnd:37.2857083,climax:0,root:2,minor:!1,chords:[[0,7,2756],[1,9,2754],[2,6,594],[3,11,2630],[4,4,2260],[5,9,2756],[6,2,598],[7,9,2705],[7.5,2,2133],[8,7,2756],[9,9,2754],[10,6,594],[11,11,2633],[12,4,2260],[13,7,1172],[14,2,598],[14.5,11,2628],[15,4,2260],[15.5,9,2756]],bars:16,introBars:0},podium:{stems:[`podium.webm`],bpm:126,bar:1.9047619,intro:15.238095,loopStart:17.7381042,loopEnd:32.9762083,climax:0,root:2,minor:!1,chords:[[0,2,580],[1,7,2180],[2,11,2628],[3,9,660],[3.5,9,530],[4,10,1572],[5,0,145],[6,2,516],[7,2,580],[8,7,2756],[9,9,2754],[10,6,594],[11,11,2630],[12,10,1573],[13,0,661],[14,2,596],[15,9,2756]],bars:16,introBars:8}},w=`sfx.webm`,T=.05,E={count:{t:.12,d:.9,k:1},go:{t:1.07,d:2.4,k:1},lap:{t:3.52,d:1.681021,k:1},lapbest:{t:5.251021,d:1.958187,k:1},final:{t:7.259208,d:3.6,k:1},finish:{t:10.909208,d:4.6,k:1},rankup:{t:15.559208,d:.675687,k:1},rankdown:{t:16.284896,d:.621125,k:1},uimove:{t:16.956021,d:.22,k:1},uiselect:{t:17.226021,d:1,k:1},uiback:{t:18.276021,d:.6,k:1},uidenied:{t:18.926021,d:.5},photon:{t:19.476021,d:.719562,k:1},photonlo:{t:20.245583,d:.770104,k:1},photonmax:{t:21.065687,d:1.4,k:1},box:{t:22.515687,d:1.091104},tick:{t:23.656792,d:.190062,k:1},ready:{t:23.896854,d:1.5,k:1},missile:{t:25.446854,d:1.7},mine:{t:27.196854,d:1.154187},shieldup:{t:28.401042,d:1.8,k:1},shieldblock:{t:30.251042,d:1.8,k:1},shielddown:{t:32.101042,d:1.1,k:1},emp:{t:33.251042,d:3},emphit:{t:36.301042,d:1.6},comet:{t:37.951042,d:3},explode:{t:41.001042,d:2.6},hit:{t:43.651042,d:1.247083},lock:{t:44.948125,d:.16},locksolid:{t:45.158125,d:.5},hop1:{t:45.708125,d:.206333},hop2:{t:45.964458,d:.207},land1:{t:46.221458,d:.530646},land2:{t:46.802104,d:.503479},landhard:{t:47.355583,d:1.1},wall1:{t:48.505583,d:.499146},wall2:{t:49.054729,d:.528438},wall3:{t:49.633167,d:.526021},bump1:{t:50.209187,d:.491708},bump2:{t:50.750896,d:.505188},driftstart1:{t:51.306083,d:.309979},driftstart2:{t:51.666063,d:.310083},tier1:{t:52.026146,d:.71725,k:1},tier2:{t:52.793396,d:.796396,k:1},tier3:{t:53.639792,d:1,k:1},release1:{t:54.689792,d:1.1,k:1},release2:{t:55.839792,d:1.5,k:1},release3:{t:57.389792,d:2.183729,k:1},boostpad:{t:59.623521,d:1.5,k:1},boostsurge:{t:61.173521,d:2.074083,k:1},boostslip:{t:63.297604,d:1.6},booststart:{t:64.947604,d:2,k:1},trick:{t:66.997604,d:.733875},trickland:{t:67.781479,d:1.3,k:1},gravon:{t:69.131479,d:1.4},gravoff:{t:70.581479,d:.834979},respawn:{t:71.466458,d:1.8,k:1},wrong:{t:73.316458,d:.8},pass1:{t:74.166458,d:.694875},pass2:{t:74.911333,d:.695896},nearmiss:{t:75.657229,d:.812625,k:1},sub:{t:76.519854,d:.9},rain:{t:77.529854,d:7,loop:1},sea:{t:84.679854,d:9,loop:1},space:{t:93.829854,d:8,loop:1},wind:{t:101.979854,d:11,loop:1},missileloop:{t:113.129854,d:1,loop:1},cometloop:{t:114.279854,d:2,loop:1},shieldloop:{t:116.429854,d:2,loop:1,k:1}},D=class{ctx;music;engines;foley;shots;ambience;ui;master;out;duckG;musicVol;worldVol;uiVol;musicLp;worldLp;worldGate;tunnelSend;kDuck;kMusicLp;kWorldLp;kWorldGate;kTunnel;kMusicPause;musicPause;duckNow=1;duckHold=0;duckTo=1;duckRel=.5;muffle=0;limit;enginesOut;paused=!1;constructor(e,t){this.ctx=e;let n=(t=1)=>{let n=e.createGain();return n.gain.value=t,n},r=()=>{let t=e.createBiquadFilter();return t.type=`lowpass`,t.frequency.value=2e4,t.Q.value=.5,t};this.music=n(),this.duckG=n(),this.musicLp=r(),this.musicPause=n(),this.musicVol=n(),this.engines=n(),this.foley=n(),this.shots=n(),this.ambience=n(),this.ui=n(),this.worldLp=r(),this.worldGate=n(),this.worldVol=n(),this.uiVol=n(),this.master=n(),this.out=n(),this.music.connect(this.duckG).connect(this.musicLp).connect(this.musicPause).connect(this.musicVol).connect(this.master);let i=n(),a=this.enginesOut=e.createBiquadFilter();a.type=`peaking`,a.frequency.value=1900,a.Q.value=.6,a.gain.value=-4.5,this.engines.connect(a);for(let e of[a,this.foley,this.shots,this.ambience])e.connect(i);i.connect(this.worldLp).connect(this.worldGate).connect(this.worldVol).connect(this.master),this.ui.connect(this.uiVol).connect(this.master),this.tunnelSend=n(0);let o=e.createConvolver();o.buffer=O(e);for(let e of[a,this.foley,this.shots])e.connect(this.tunnelSend);this.tunnelSend.connect(o).connect(this.worldLp),this.limit=t.limiter(c(-1.5)),this.master.connect(this.limit).connect(this.out).connect(e.destination),this.kDuck=new l(this.duckG.gain,e,.03),this.kMusicLp=new l(this.musicLp.frequency,e,.09,.01),this.kMusicPause=new l(this.musicPause.gain,e,.12),this.kWorldLp=new l(this.worldLp.frequency,e,.08,.01),this.kWorldGate=new l(this.worldGate.gain,e,.09),this.kTunnel=new l(this.tunnelSend.gain,e,.12)}volumes(e,t,n){let i=this.ctx.currentTime,a=e=>r(e)**1.2;this.master.gain.setTargetAtTime(a(e),i,.04),this.musicVol.gain.setTargetAtTime(a(t)*1.45,i,.04),this.worldVol.gain.setTargetAtTime(a(n)*1.25,i,.04),this.uiVol.gain.setTargetAtTime(a(n)*1.25,i,.04)}duck(e,t,n=.6){e>this.duckTo&&this.duckHold>0||(this.duckTo=e,this.duckHold=t,this.duckRel=n)}concuss(e){this.muffle=Math.max(this.muffle,e)}tunnel(e){this.kTunnel.set(e*.5)}update(e){this.duckHold>0?(this.duckHold-=e,this.duckNow+=(this.duckTo-this.duckNow)*(1-Math.exp(-e/.035))):this.duckNow+=(1-this.duckNow)*(1-Math.exp(-e/this.duckRel)),this.kDuck.set(this.duckNow),this.muffle=Math.max(0,this.muffle-e*1.1),this.kMusicLp.set(this.paused?520:this.muffle>0?2e4*.03**Math.min(1,this.muffle*1.4):2e4)}setPaused(e){this.paused=e,this.kMusicLp.set(e?520:2e4,e?.07:.16),this.kMusicPause.set(e?.62:1),this.kWorldLp.set(e?260:2e4,e?.05:.12),this.kWorldGate.set(+!e,e?.14:.08)}};function O(e){let t=e.sampleRate,n=Math.floor(t*1.5),r=e.createBuffer(2,n,t),i=12345,a=()=>(i^=i<<13,i^=i>>>17,(i^=i<<5)/0x80000000),o=0;for(let e=0;e<2;e++){let i=r.getChannelData(e),s=0,c=0;for(let e=0;e<n;e++){let n=e/t,r=.62*Math.exp(-n*2.4)+.06;s+=r*(a()-s),c+=.02*(s-c),i[e]=(s-c)*Math.exp(-n*4.6)*Math.min(1,n/.004)}for(let n=1;n<9;n++){let r=Math.floor(t*(.0105*n+(e?.0017:0)));i[r]+=.55*.72**n*(n%2?1:-1),i[r+1]+=.35*.72**n}for(let e=0;e<n;e++)o+=i[e]*i[e]}let s=1/Math.sqrt(o/2);for(let e=0;e<2;e++){let t=r.getChannelData(e);for(let e=0;e<n;e++)t[e]*=s}return r}var k=2**(1/12),A=class e{ctx;mix;raw=new Map;bufs=new Map;high=null;want=null;take=null;level=.5;target=.5;boost=0;floor=0;token=0;drift=0;latency=0;untilGo=()=>null;constructor(e,t){this.ctx=e,this.mix=t}static resolve(e){return e===null?null:C[e]?e:`meridian`}get cue(){return this.want}get playing(){return!!this.take}get lifted(){return!!this.take&&this.take.rate>1.001}get meta(){return C[this.want??`title`]??C.title}get keyShift(){return(this.meta.root+6)%12-6+ +!!this.lifted}fetchRaw(e){let n=this.raw.get(e);return n||((n=t(`audio/${e}`)).catch(()=>this.raw.delete(e)),this.raw.set(e,n)),n}async prefetch(e){for(let t of e)for(let e of C[t].stems)try{await this.fetchRaw(e)}catch{return}}load(e){for(let t of this.bufs.keys())t!==e&&this.bufs.delete(t);let t=this.bufs.get(e);return t||((t=Promise.all(C[e].stems.map(async e=>this.ctx.decodeAudioData((await this.fetchRaw(e)).slice(0))))).catch(()=>this.bufs.delete(e)),this.bufs.set(e,t)),t}prepareLift(){let e=this.want;if(!e||this.high?.id===e||!C[e].climax)return;let t=C[e],n=this.ctx.sampleRate,r=Math.round(n/k),i=Math.round((t.climax+this.latency)*r),a=Math.round((t.bars*t.bar-t.climax)*r),o=Math.round(.05*n),s=async()=>{let e=new OfflineAudioContext(2,1,r),s=this.ctx.createBuffer(2,a,n),c=[s.getChannelData(0),s.getChannelData(1)];for(let n of t.stems){let t=await e.decodeAudioData((await this.fetchRaw(n)).slice(0));if(Math.abs(t.sampleRate-r)>1)throw Error(`decoded at ${t.sampleRate}`);for(let e=0;e<2;e++){let n=t.getChannelData(Math.min(e,t.numberOfChannels-1)),r=c[e];for(let e=0;e<a;e+=1<<17){let t=Math.min(a,e+(1<<17));for(let s=e;s<t;s++){let e=s<a-o?0:(s-(a-o))/o;r[s]+=e?n[i+s]*(1-e)+n[i+s-a]*e:n[i+s]}await new Promise(e=>setTimeout(e))}}}return s};this.high={id:e,ratio:n/r,buf:s().catch(e=>(console.info(`final lap falls back to playbackRate`,e),null))}}async play(t){let n=e.resolve(t);if(n===this.want&&(this.take||n===null))return;this.want=n;let r=++this.token;if(this.high?.id!==n&&(this.high=null),!n){this.stop(this.take,.5),this.take=null;return}let i=this.take,a;i&&i.id!==n&&(this.stop(i,.55),this.take=null),this.floor=0;try{a=await this.load(n)}catch(e){console.warn(`music`,n,e);return}if(r!==this.token)return;let o=C[n],s=this.untilGo(),c=s!==null&&o.intro>0?o.intro-s+.02:0;this.start(n,a,c,1,s!==null&&s>.3&&c>0?.35:.012),this.drift=0}async go(){let e=this.want;if(!e)return;let t=C[e];if(this.floor=0,this.take&&Math.abs(this.time()-t.intro)<.045&&this.take.rate===1)return;let n=this.token,r=this.ctx.currentTime,i=await this.load(e).catch(()=>null);if(!i||n!==this.token)return;let a=this.take,o=this.ctx.currentTime-r;this.start(e,i,t.intro+o,1,.012),this.stop(a,.07)}async finalLap(e){let t=this.want;if(!t||!this.take||!C[t].climax)return;this.prepareLift();let n=this.token,r=this.ctx.currentTime,i=this.high,a=await i?.buf??null,o=C[t],s=a?[a]:await this.load(t).catch(()=>null);if(!s||n!==this.token)return;let c=Math.max(this.ctx.currentTime+.01,r+e),l=this.take;this.floor=.93,this.level=Math.max(this.level,.95),a?this.start(t,s,o.climax,i.ratio,.004,c,!0):this.start(t,s,o.climax,k,.004,c),this.stop(l,.03,c),a&&(this.high=null,this.bufs.delete(t))}start(e,t,n,r,i,a=this.ctx.currentTime+.02,o=!1){let s=this.ctx,c=C[e],u=s.createGain(),d=s.sampleRate,f=e=>Math.round(e*d)/d;n<0&&(a-=n,n=0);let p=o?c.climax:0,m=o?r:1,h=o?0:this.latency,g=e=>f((e-p)/m+h),_=o?c.climax:c.loopStart,v=o?c.bars*c.bar:c.loopEnd,y=Math.max(0,g(n)),b=g(_),x=o?t[0].duration:b+f((v-_)/m);a=f(a),u.gain.value=0,u.gain.setValueAtTime(0,a),u.gain.linearRampToValueAtTime(1,a+i),u.connect(this.mix.music);let S={id:e,meta:c,from:_,to:v,src:[],stems:[],out:u,knobs:[],t0:a,offset:n,rate:r,bufs:t};this.take=S,t.forEach((e,n)=>{let i=s.createBufferSource(),o=s.createGain();i.buffer=e,i.loop=!0,i.loopStart=b,i.loopEnd=x,i.playbackRate.value=r/m;let c=new l(o.gain,s,.06);o.gain.value=0,c.jump(this.stemGain(n,t.length)),i.connect(o).connect(u),i.start(a,y),S.src.push(i),S.stems.push(o),S.knobs.push(c)})}stop(e,t,n=this.ctx.currentTime){if(!e)return;e.out.gain.cancelScheduledValues(n),e.out.gain.setTargetAtTime(0,n,t/3);for(let r of e.src)r.stop(n+t*2+.05);let r=e.src[e.src.length-1];r.onended=()=>{e.out.disconnect()}}async held(){let e=new Set(this.take?.bufs??[]);for(let t of this.bufs.values())for(let n of await t.catch(()=>[]))e.add(n);let t=await this.high?.buf;t&&e.add(t);let n=0;for(let t of e)n+=t.length*t.numberOfChannels*4;return n/1e6}time(){let e=this.take;if(!e)return 0;let t=e.offset+(this.ctx.currentTime-e.t0)*e.rate;return t<e.to?t:e.from+(t-e.from)%(e.to-e.from)}chordMask(){let e=this.meta,t=this.time()/e.bar;t>=e.bars&&(t-=e.bars-e.introBars);let n=4095;for(let r=0;r<e.chords.length&&e.chords[r][0]<=t+.02;r++)n=e.chords[r][2];return n}stemGain(e,t){return t===1||e===0?1:e===1?a(.2,.46,this.level):a(.55,.84,this.level)}setIntensity(e){this.target=r(e)}push(e){this.boost=Math.max(this.boost,e)}follow(e){let t=this.take,n=t&&t.rate===1&&t.meta.intro>0?this.untilGo():null;!t||n===null||n<.5||Math.abs(this.time()-(t.meta.intro-n))<.05?this.drift=0:(this.drift+=e)<.15||(this.drift=0,this.start(t.id,t.bufs,t.meta.intro-n+.02,1,.1),this.stop(t,.12))}update(e){this.follow(e),this.boost*=Math.exp(-e/1.4);let t=Math.min(1,Math.max(this.floor,this.target+this.boost));this.level+=(t-this.level)*o(e,t>this.level?.35:2.2);let n=this.take;if(n)for(let e=1;e<n.knobs.length;e++)n.knobs[e].set(this.stemGain(e,n.knobs.length))}},j={wall:.1,bump:.11,land:.08,hop:.06,photon:.025,photonlo:.025,tick:.03,uimove:.03,rankup:.35,rankdown:.35,explode:.05,pass:.3,nearmiss:.2},M={hop:2,land:2,wall:3,bump:2,driftstart:2,pass:2},N=26,P=4,F=class{ctx;world;ui;buffer=null;shift=0;offset=0;v=[];last={};rr={};loops=[];ears=[{x:0,y:0,z:0,rx:1,ry:0,rz:0,fx:0,fy:0,fz:-1}];seatPan=[0,0];constructor(e,t,n){this.ctx=e,this.world=t,this.ui=n;for(let t=0;t<32;t++){let t=e.createGain(),n=e.createStereoPanner(),r=e.createBiquadFilter();r.type=`lowpass`,r.frequency.value=2e4,r.Q.value=.4,r.connect(t).connect(n),this.v.push({g:t,p:n,f:r,src:null,name:``,prio:0,end:0,t:0,bus:null})}}async load(){let e=await this.ctx.decodeAudioData(await t(`audio/${w}`)),n=e.getChannelData(0),r=Math.floor(.14*e.sampleRate),i=0;for(let e=0;e<r;e++)i=Math.max(i,Math.abs(n[e]));let a=0;for(;a<r&&Math.abs(n[a])<i*.5;)a++;this.offset=i>.2&&a<r?a/e.sampleRate-T:0,this.buffer=e}play(e,t={}){let r=this.buffer;if(!r)return;let i=this.ctx.currentTime,a=j[e]??.04;if(!t.delay&&i-(this.last[e]??-9)<a)return;let o=t.gain??1;if(o<.012)return;this.last[e]=i;let c=e,l=M[e];l&&(c=e+((this.rr[e]=((this.rr[e]??0)+1)%l)+1));let u=E[c];if(!u)return;let d=this.grab(e,t.prio??1,i);if(!d)return;let f=(t.rate??1)*(u.k?s(this.shift+(t.st??0)):s(t.st??0)),p=this.ctx.createBufferSource(),m=i+(t.delay??0);p.buffer=r,p.playbackRate.value=f,p.connect(d.f),d.g.gain.cancelScheduledValues(0),d.g.gain.setValueAtTime(o,i),d.p.pan.value=n(t.pan??0,-1,1),d.f.frequency.value=t.lp??2e4;let h=t.ui?this.ui:this.world;d.bus!==h&&(d.p.disconnect(),d.p.connect(h),d.bus=h),p.start(m,u.t+this.offset,u.d),d.src=p,d.name=e,d.prio=t.prio??1,d.t=i,d.end=m+u.d/f,p.onended=()=>{d.src===p&&(d.src=null),p.disconnect()}}grab(e,t,n){let r=null,i=0,a=0,o=null,s=null;for(let t of this.v)t.src?t.prio<0||(i++,t.name===e&&(a++,!o||t.t<o.t)&&(o=t),(!s||t.prio<s.prio||t.prio===s.prio&&t.end<s.end)&&(s=t)):r??=t;if(a>=P&&o)this.kill(o,n);else if(i>=N&&s){if(s.prio>t)return null;this.kill(s,n)}return r}kill(e,t){e.prio=-1,e.g.gain.cancelScheduledValues(0),e.g.gain.setTargetAtTime(0,t,.006);try{e.src?.stop(t+.04)}catch{}}cut(e){let t=this.ctx.currentTime;for(let n of this.v)n.src&&n.name===e&&this.kill(n,t)}who=0;range(e){let t=1e9;this.who=0;for(let n=0;n<this.ears.length;n++){let r=this.ears[n],i=e.x-r.x,a=e.y-r.y,o=e.z-r.z,s=Math.sqrt(i*i+a*a+o*o);s<t&&(t=s,this.who=n)}return t}bearing(e,t){let n=this.ears[this.who];return((e.x-n.x)*n.rx+(e.y-n.y)*n.ry+(e.z-n.z)*n.rz)/Math.max(t,1)}at(e,t,r=1,i={}){let a=this.range(t),o=this.bearing(t,a),s=this.ears.length>1;a>190||(i.gain=r/(1+(a/16)**1.35),i.pan=n(o*Math.min(1,a/5),-1,1)*(s?.4:.85)+this.seatPan[this.who],i.lp=2e4/(1+(a/38)**1.3),this.play(e,i))}loop(e,t=this.world){let n=new I(this.ctx,this,e,t);return this.loops.push(n),n}},I=class{ctx;bank;name;src=null;g;p;f;kg;kp;kf;quiet=0;constructor(e,t,n,r){this.ctx=e,this.bank=t,this.name=n,this.g=e.createGain(),this.g.gain.value=0,this.p=e.createStereoPanner(),this.f=e.createBiquadFilter(),this.f.type=`lowpass`,this.f.frequency.value=2e4,this.f.connect(this.g).connect(this.p).connect(r),this.kg=new l(this.g.gain,e,.05),this.kp=new l(this.p.pan,e,.04,.01),this.kf=new l(this.f.frequency,e,.1,.02)}set(e,t=0,n=2e4,r=1,i=.016){if(e>.003){if(this.quiet=0,!this.src&&this.bank.buffer){let e=E[this.name],t=this.ctx.createBufferSource(),n=this.bank.offset;t.buffer=this.bank.buffer,t.loop=!0,t.loopStart=e.t+n,t.loopEnd=e.t+e.d+n,t.connect(this.f),t.start(0,e.t+n+Math.random()*e.d*.8),this.src=t}this.src&&(this.src.playbackRate.value=r)}else this.src&&(this.quiet+=i)>1.5&&(this.src.stop(),this.src.disconnect(),this.src=null);this.kg.set(e),this.kp.set(t),this.kf.set(n)}},L=7,R=[0,2,4,7,9],z=[0,3,5,7,10],B={pad:`boostpad`,drift1:`release1`,drift2:`release2`,drift3:`release3`,surge:`boostsurge`,slip:`boostslip`,trick:`trickland`,start:`booststart`,comet:``},V=class{shield;car=-1;pan=0;streak=0;streakT=0;lockT=0;lockHot=!1;tickT=0;tickN=0;shieldWas=0;gravWas=0;blockT=0;lapPending=0;wallT=9;near=0;nearT=0;last=!1;constructor(e){this.shield=e}reset(e,t,n){this.car=e,this.pan=t,this.streak=this.streakT=this.lockT=this.tickT=this.tickN=this.shieldWas=this.blockT=this.lapPending=this.near=this.nearT=0,this.gravWas=n,this.wallT=9,this.lockHot=this.last=!1}},H=class{debug={ctx:null,mixer:null,music:null,shots:null,cars:null,cpuMs:0};ctx=null;mix;mus;sh;cars;up=!1;opening=null;race=null;cue=null;vol=[.8,.7,.9];paused=!1;intensity=.5;rain;sea;space;wind;missile;comet;seats=[];people=0;carOf=[];wrongT=-1;lastLap=!1;quietT=0;amb=0;unlock(){return this.opening?(this.ctx?.state===`suspended`&&!document.hidden&&this.ctx.resume(),this.opening):this.opening=this.open().catch(e=>{throw this.opening=null,e})}async open(){let e=window.AudioContext??window.webkitAudioContext,t=this.ctx=this.ctx??new e({sampleRate:48e3,latencyHint:`interactive`}),n=t.resume(),r=new S(t);await r.load(),this.mix=new D(t,r),this.sh=new F(t,this.mix.shots,this.mix.ui),this.mus=new A(t,this.mix),this.cars=new b(r,this.mix.engines,this.mix.foley),this.mus.untilGo=()=>{let e=this.race;return e&&e.mode!==`attract`&&(e.phase===`intro`||e.phase===`countdown`)?Math.max(0,-e.time):null},this.cars.onPass=(e,t,n)=>{let r=this.seats[n];r&&r.nearT<6.3&&this.play(r,`pass`,{pan:e,gain:t*.8})},this.rain=this.sh.loop(`rain`,this.mix.ambience),this.sea=this.sh.loop(`sea`,this.mix.ambience),this.space=this.sh.loop(`space`,this.mix.ambience),this.wind=this.sh.loop(`wind`,this.mix.ambience),this.seats=[new V(this.sh.loop(`shieldloop`)),new V(this.sh.loop(`shieldloop`))],this.seat(),this.cars.reset(Math.max(1,this.people)),this.missile=this.sh.loop(`missileloop`),this.comet=this.sh.loop(`cometloop`),Object.assign(this.debug,{ctx:t,mixer:this.mix,music:this.mus,shots:this.sh,cars:this.cars}),this.mix.volumes(...this.vol),this.mix.setPaused(this.paused),document.addEventListener(`visibilitychange`,()=>{document.hidden?t.suspend():t.resume()}),await this.sh.load().then(()=>{this.mus.latency=this.sh.offset},e=>console.warn(`sound effects:`,e)),this.up=!0,this.mus.setIntensity(this.intensity),this.mus.play(this.cue).then(()=>this.mus.prefetch(Object.keys(C))),await n}setVolumes(e,t,n){this.vol=[e,t,n],(this.up||this.mix)&&this.mix?.volumes(e,t,n)}setPaused(e){this.paused!==e&&(this.paused=e,this.mix?.setPaused(e))}music(e){this.cue=e,this.up&&this.mus.play(e)}setIntensity(e){this.intensity=e,this.up&&this.mus.setIntensity(e)}setRace(e){this.race=e,this.wrongT=-1,this.lastLap=!1,this.quietT=0,this.seat(),this.up&&(this.cars.reset(Math.max(1,this.people)),e&&e.mode!==`attract`&&this.mus.playing&&this.mus.cue===A.resolve(e.track.def.music)&&this.mus.play(null).then(()=>this.mus.play(this.cue??e.track.def.music)))}seat(){let e=this.race,t=e?.mode===`versus`&&e.cars.length>1;this.people=!e||e.mode===`attract`?0:t?2:1,this.carOf=[],this.seats.forEach((n,r)=>{let i=r<this.people?r?e.playerIndex===1?0:1:e.playerIndex:-1;n.reset(i,t?r?v:-v:0,i<0?0:e.cars[i].gravLock),i>=0&&this.carOf.push(i)}),this.sh&&(this.sh.ears.length=1,t&&this.sh.ears.push({x:0,y:0,z:0,rx:1,ry:0,rz:0,fx:0,fy:0,fz:-1}),this.sh.seatPan=[this.seats[0]?.pan??0,this.seats[1]?.pan??0])}get on(){return this.up&&!this.paused&&!!this.race}mine(e){for(let t=0;t<this.people;t++)if(this.seats[t].car===e)return this.seats[t];return null}play(e,t,n={}){this.people>1&&(n.pan=e.pan+(n.pan??0)*.4,n.gain=(n.gain??1)*.82),this.sh.play(t,n)}blow(e){this.mix.concuss(this.people>1?e*.45:e)}far(e,t,n){let r=this.race.cars[t];r&&this.sh.at(e,r.pos,n*.6,{prio:0})}bind(e){let t=(t,n)=>e.on(t,e=>{this.on&&n(e)}),i=(t,n)=>e.on(t,()=>{this.up&&this.sh.play(n,{ui:!0,prio:2})});i(`uiMove`,`uimove`),i(`uiSelect`,`uiselect`),i(`uiBack`,`uiback`),i(`uiDenied`,`uidenied`),t(`countdown`,e=>{this.mix.duck(.55,.22,.4),this.sh.play(`count`,{prio:3,gain:.85+.05*(3-e.n)})}),t(`go`,()=>{this.mus.go(),this.mus.push(.4),this.sh.play(`go`,{prio:4}),this.mix.duck(.75,.15,.5),this.quietT=3}),t(`lap`,e=>{let t=this.mine(e.car);t&&(t.lapPending=e.best&&e.lap>1?2:1)}),t(`finalLap`,e=>{let t=this.mine(e.car);t&&!t.last&&(t.last=!0,this.lastLap?t.lapPending=2:(this.lastLap=!0,t.lapPending=0,this.sh.play(`final`,{prio:5,st:1}),this.mix.duck(.22,.86,.12),this.blow(.55),this.mus.finalLap(1)))}),t(`finish`,e=>{let t=this.mine(e.car);if(!t)return;t.lapPending=0;let n=this.people>1;this.play(t,`finish`,{prio:5,gain:n||e.rank<=3?1:.8}),e.rank>3&&!n&&this.blow(.5),this.mix.duck(n?.5:.3,n?1.6:3.2,1.6)}),t(`rank`,e=>{let t=this.mine(e.car);if(!t||this.quietT>0||this.race.phase!==`racing`)return;let n=e.to<e.from;this.play(t,n?`rankup`:`rankdown`,{prio:2,gain:n&&e.to===1?1.1:.75,st:n&&e.to===1?5:0})}),t(`nearMiss`,e=>{let t=this.mine(e.car);if(!t)return;let i=this.race.cars,a=this.scale,o=Math.min(t.near,9);t.near++,t.nearT=L;let s=this.sh.range(i[e.other].pos),c=n(this.sh.bearing(i[e.other].pos,s)*2.5,-1,1);this.play(t,`nearmiss`,{prio:3,st:a[o%5]+12*Math.floor(o/5),gain:.85+.35*r(1-e.gap),pan:c*.55}),this.mus.push(.08+.03*o),o>=3&&this.play(t,`sub`,{gain:.3})}),t(`driftStart`,e=>{let t=this.mine(e.car);t&&this.play(t,`driftstart`,{gain:.72,pan:e.dir*.12})}),t(`driftTier`,e=>{let t=this.mine(e.car);t&&(this.play(t,`tier${e.tier}`,{prio:3,gain:.72+.12*(e.tier-1)}),this.mus.push(.05*e.tier))}),t(`boost`,e=>{let t=B[e.kind];if(!t)return;let n=this.mine(e.car);if(n){this.play(n,t,{prio:3});let r=e.kind===`surge`||e.kind===`drift3`||e.kind===`start`;this.mus.push(r?.3:.15),r&&(this.play(n,`sub`,{prio:2,gain:.7}),this.mix.duck(.72,.1,.35))}else this.far(t,e.car,.75)}),t(`hop`,e=>{let t=this.mine(e.car);t&&this.play(t,`hop`,{gain:.85,rate:.97+Math.random()*.06})}),t(`jump`,e=>{let t=this.mine(e.car);t&&this.play(t,`hop`,{gain:.8,rate:.72})}),t(`trick`,e=>{let t=this.mine(e.car);t&&this.play(t,`trick`,{prio:2,rate:.94+.05*e.id})}),t(`land`,e=>{let t=this.mine(e.car);t?e.force>13?this.play(t,`landhard`,{prio:2,gain:n(.5+e.force/40,.6,1.1)}):this.play(t,`land`,{prio:2,gain:n(.3+e.force/16,.35,1),rate:1.06-e.force*.006}):this.far(`land`,e.car,r(e.force/18)*.7)}),t(`wall`,e=>{let t=this.mine(e.car);t?(this.cars.wall(this.seats.indexOf(t),e.force),e.force>4&&(t.near=0),t.wallT>.16&&this.play(t,`wall`,{prio:2,gain:n(.16+e.force/11,.2,1.1),rate:1.08-r(e.force/14)*.2+Math.random()*.05}),e.force>9&&t.wallT>.16&&this.mix.duck(.7,.08,.4),t.wallT=0):e.force>3&&this.sh.at(`wall`,e.pos,r(e.force/12)*.7,{prio:0})}),t(`bump`,e=>{let t=this.mine(e.a),r=this.mine(e.b),i=t||r,a=n(.25+e.force/11,.25,1.05);t&&(t.near=0),r&&(r.near=0),this.sh.at(`bump`,e.pos,i?a*1.2:a*.6,{prio:i?2:0,rate:.95+Math.random()*.1})}),t(`photon`,e=>{let t=this.mine(e.car);if(!t)return;if(e.total>=10&&t.streak>=0){this.play(t,`photonmax`,{prio:2}),t.streak=-1,t.streakT=1.5;return}(t.streakT<=0||t.streak<0)&&(t.streak=0);let n=this.scale,r=Math.min(t.streak,11),i=n[r%5]+12*Math.floor(r/5);this.play(t,i>=9?`photon`:`photonlo`,{st:i>=9?i-12:i,gain:.9}),t.streak++,t.streakT=1.3}),t(`itemBox`,e=>{let t=this.mine(e.car);t?(this.play(t,`box`,{prio:2}),t.tickT=.09,t.tickN=0):this.far(`box`,e.car,.5)}),t(`itemReady`,e=>{let t=this.mine(e.car);t&&this.play(t,`ready`,{prio:3})}),t(`itemUse`,e=>{let t=e.item===`missile`?`missile`:e.item===`mine`?`mine`:e.item===`aegis`?`shieldup`:e.item===`emp`?`emp`:e.item===`comet`?`comet`:``;if(!t)return;let n=this.mine(e.car);if(n)this.play(n,t,{prio:4}),t===`emp`||t===`comet`?(this.mix.duck(.35,.55,.9),this.mus.push(.5)):t===`missile`&&this.mix.duck(.7,.1,.4);else if(t===`emp`||t===`comet`){let n=this.race.cars[e.car];this.sh.at(t,n.pos,1.3,{prio:2})}else this.far(t,e.car,.9)}),t(`hit`,e=>{let t=this.mine(e.car),n=this.mine(e.by);if(t){if(e.blocked){this.play(t,`shieldblock`,{prio:4}),t.blockT=.5,this.mix.duck(.5,.15,.5);return}t.near=0,this.play(t,e.item===`emp`?`emphit`:`hit`,{prio:5}),this.mix.duck(.3,.35,.8),this.blow(e.item===`emp`?.7:1)}else this.sh.at(e.blocked?`shieldblock`:e.item===`emp`?`emphit`:`hit`,e.pos,.8,{prio:1});n&&n!==t&&!e.blocked&&this.play(n,`rankup`,{prio:2,st:7,gain:.9,delay:.12})}),t(`explode`,e=>{this.sh.at(`explode`,e.pos,1.15,{prio:3}),this.sh.range(e.pos)<40&&this.mix.duck(.45,.2,.7)}),t(`respawn`,e=>{let t=this.mine(e.car);t&&(t.near=0,this.play(t,`respawn`,{prio:3}))}),t(`wrongWay`,e=>{this.wrongT=e.on?0:-1})}get scale(){return this.mus.meta.minor?z:R}update(e,t){if(!this.up)return;let n=performance.now(),r=this.sh,i=t.matrixWorld.elements,a=r.ears[0],o=this.race;if(e=Math.min(e,.1),a.rx=i[0],a.ry=i[1],a.rz=i[2],a.fx=-i[8],a.fy=-i[9],a.fz=-i[10],a.x=i[12],a.y=i[13],a.z=i[14],this.people>1&&o&&this.follow(r.ears[1],o.cars[this.seats[1].car]),this.mix.update(e),this.mus.update(e),r.shift=this.mus.keyShift,!o||!this.people){this.cars.silence(),this.ambience(e,null,0);for(let e of this.seats)e.shield.set(0);this.missile.set(0),this.comet.set(0),this.mix.tunnel(0)}else this.paused||this.drive(e,o);this.debug.cpuMs+=(performance.now()-n-this.debug.cpuMs)*.05}follow(e,t){let n=t.quat,r=t.vel,i=Math.sqrt(r.x*r.x+r.y*r.y+r.z*r.z);i>3&&(e.fx=r.x/i,e.fy=r.y/i,e.fz=r.z/i);let a=2*(n.x*n.y-n.w*n.z),o=1-2*(n.x*n.x+n.z*n.z),s=2*(n.y*n.z+n.w*n.x);e.rx=e.fy*s-e.fz*o,e.ry=e.fz*a-e.fx*s,e.rz=e.fx*o-e.fy*a,e.x=t.pos.x-e.fx*6+a*2,e.y=t.pos.y-e.fy*6+o*2,e.z=t.pos.z-e.fz*6+s*2}person(e,t,i){if(e.streakT-=i,e.blockT-=i,e.wallT+=i,(e.nearT-=i)<=0&&(e.near=0),e.lapPending&&(this.play(e,e.lapPending===2?`lapbest`:`lap`,{prio:3}),e.lapPending=0,this.mix.duck(.7,.2,.6)),t.threat>0&&t.respawnTime<=0?(e.lockT-=i,t.threat<.42?e.lockHot||(e.lockHot=!0,this.play(e,`locksolid`,{prio:4,gain:1.1})):(e.lockHot=!1,e.lockT<=0&&(e.lockT=n(t.threat*.17,.085,.5),this.play(e,`lock`,{prio:4,gain:.95,rate:1+.12*r(1-t.threat/3)})))):(e.lockT=0,e.lockHot=!1),t.itemRoll>0&&(e.tickT-=i,e.tickT<=0)){let n=1-r(t.itemRoll/1.35),i=this.scale,a=e.tickN*3%7;e.tickN++,e.tickT=.052+.13*n*n,this.play(e,`tick`,{st:i[a%5]+(a>4?12:0),gain:.5+.25*n,pan:e.tickN&1?.25:-.25})}let a=t.shieldTime;e.shield.set(a>0?a<1.5&&Math.sin(a*26)<0?.25:.9:0,e.pan,2e4,s(this.sh.shift),i),e.shieldWas>0&&a<=0&&e.blockT<=0&&this.play(e,`shielddown`,{prio:2}),e.shieldWas=a,e.gravWas<.08&&t.gravLock>=.08?this.play(e,`gravon`,{prio:2,gain:.8}):e.gravWas>.9&&t.gravLock<=.9&&this.play(e,`gravoff`,{prio:2,gain:.8}),e.gravWas=t.gravLock}drive(e,t){let n=this.sh,r=t.track.def.id,i=this.people>1;this.quietT-=e,this.cars.update(e,t,this.carOf,n.ears,164.81*s((this.mus.meta.root+8)%12+ +!!this.mus.lifted),r.startsWith(`shinkai`)),this.mix.tunnel(this.cars.tunnel);let a=0;for(let n=0;n<this.people;n++){let r=t.cars[this.seats[n].car];r.lap>a&&(a=r.lap),this.person(this.seats[n],r,e)}t.laps>1&&a===t.laps-1&&t.time>8&&this.mus.prepareLift(),this.wrongT>=0&&((this.wrongT===0||this.wrongT>1.7)&&(n.play(`wrong`,{prio:3}),this.wrongT=0),this.wrongT+=e);let o=90,c=0;for(let e=0;e<t.missiles.length;e++){let r=t.missiles[e];if(!r.alive)continue;let a=n.range(r.pos);a<o&&(o=a,c=n.bearing(r.pos,a)*(i?.4:.8)+n.seatPan[n.who])}this.missile.set(o<90?.9/(1+(o/12)**1.4):0,c,14e3/(1+o/30),1,e);let l=0,u=0;for(let e=0;e<t.cars.length;e++){let r=t.cars[e];if(r.cometTime<=0)continue;let a=this.mine(e);if(a){l=.75*Math.min(1,r.cometTime*2),u=a.pan;break}let o=n.range(r.pos),s=.8/(1+(o/16)**1.4);o<150&&s>l&&(l=s,u=n.bearing(r.pos,o)*(i?.4:.8)+n.seatPan[n.who])}this.comet.set(l,u,2e4,1,e),this.ambience(e,r,this.cars.tunnel)}ambience(e,t,n){this.amb+=(+!!t-this.amb)*o(e,.4);let i=1-n,a=this.amb;this.rain.set(t?.startsWith(`shinkai`)?a*(.19+.56*i):0,0,1200+16e3*i*i,1,e),this.sea.set(t?.startsWith(`meridian`)?a*i*(1-.6*r(this.cars.speed)):0,0,2e4,1,e),this.space.set(t?.startsWith(`perihelion`)?a*.8:0,0,2e4,1,e),this.wind.set(t?.startsWith(`boreal`)?a*(.45+.55*i)*(1-.35*r(this.cars.speed)):0,0,700+14e3*i*i,1-.12*n,e)}};function U(){return new H}function W(){return new H}export{U as createAudio,W as createDebugAudio};