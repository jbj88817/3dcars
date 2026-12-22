#!/usr/bin/env node
/**
 * Do the chevron boards point into the bend? Looks at the pixels, so it covers geometry and shader together.
 *   node src/render/preview/signs.mjs [--tracks meridian,shinkai,perihelion,boreal] [--shots shots/render/signs]
 * Every board is drawn alone, seen from the road. In an arrow the middle rows lie further towards the tip than the outer rows: the shift between them
 * gives the direction. It must match the bend (sign of the largest kappa on the next 36 m, + = right, the stretch the board stands for).
 * `--shots` also takes the chase camera's view of the sharpest left and right row on each circuit. Exit code 1 if a board is wrong or unreadable.
 */
import { mkdirSync } from 'node:fs';
import { createServer as net } from 'node:net';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const ROOT = resolve(fileURLToPath(import.meta.url), '../../../..'), A = {}; { const v = process.argv.slice(2); for (let i = 0; i < v.length; i++) if (v[i].startsWith('--')) A[v[i].slice(2)] = v[i + 1]?.startsWith('--') || v[i + 1] === undefined ? '1' : v[++i]; }
const port = await new Promise((ok) => { const s = net(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); }), { createServer } = await import('vite');
const server = await createServer({ root: ROOT, logLevel: 'error', server: { port, strictPort: true, host: '127.0.0.1', hmr: false, watch: null, open: false } }); await server.listen();
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--hide-scrollbars'] });
let bad = 0; if (A.shots) mkdirSync(resolve(ROOT, A.shots), { recursive: true });
for (const track of (A.tracks ?? 'meridian,shinkai,perihelion,boreal').split(',')) {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  await p.goto(`http://127.0.0.1:${port}/?mode=trial&skip=1&demo=1&mute=1&ui=0&seed=1&auto=1&freeze=1&q=high&track=${track}`); await p.waitForFunction('window.__ag?.ready', null, { timeout: 120000 });
  const boards = await p.evaluate(async () => {
    const THREE = await import('/node_modules/.vite/deps/three.js').catch(() => import('three')), A = window.__ag, a = A.app, T = a.race.track, r = A.engine.renderer, tick = a.tick.bind(a); a.tick = () => {}; window.__tick = tick; tick(1 / 60, 1 / 60);
    let mesh = null; a.stage.group.traverse((o) => { if (o.name === 'roadFeatures') mesh = o; }); if (!mesh) return [];
    const at = mesh.geometry.attributes, P = at.position, K = at.aKind, W = 128, H = 48, rt = new THREE.WebGLRenderTarget(W, H), px = new Uint8Array(W * H * 4), cam = new THREE.PerspectiveCamera(20, 2.7 / 1.05, 0.05, 50), out = [];
    const v = (i) => new THREE.Vector3().fromBufferAttribute(P, i), keep = mesh.parent, scene = new THREE.Scene();
    const all = mesh.geometry.index, range = { ...mesh.geometry.drawRange }, start = new Map(); for (let i = 0; i < all.count; i += 6) start.set(all.getX(i), i);
    scene.add(mesh); scene.matrixWorldAutoUpdate = true; const old = r.getRenderTarget(), auto = r.autoClear; r.autoClear = true;
    for (let i = 0; i < P.count; i++) {
      if (K.getX(i) !== 3 || K.getW(i) !== 0) continue; const q = [v(i), v(i + 1), v(i + 2), v(i + 3)]; // v = 0: two corners, v = 1: two corners
      const c = q[0].clone().add(q[1]).add(q[2]).add(q[3]).multiplyScalar(0.25), up = q[2].clone().sub(q[0]).normalize(), s = T.project(c).s, road = T.toWorld(s, 0, 0.5, new THREE.Vector3());
      const n = new THREE.Vector3().crossVectors(q[1].clone().sub(q[0]), up).normalize(); if (n.dot(road.clone().sub(c)) < 0) n.negate(); // the side the drivers see
      let k = 0; for (let j = 0; j <= 9; j++) { const x = T.kappaAt(s + j * 4); if (Math.abs(x) > Math.abs(k)) k = x; }
      cam.position.copy(c).addScaledVector(n, 1.05 / 2 / Math.tan(THREE.MathUtils.degToRad(10))); cam.up.copy(up); cam.lookAt(c); cam.updateMatrixWorld();
      mesh.geometry.setDrawRange(start.get(i), 6); r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, W, H, px);
      const row = (ys) => { const o = new Float32Array(W); for (const y of ys) for (let x = 0; x < W; x++) o[x] += px[(y * W + x) * 4] / ys.length; return o; }, mid = row([22, 23, 24, 25]), outer = row([8, 9, 10, 37, 38, 39]);
      let best = 0, bv = -1; for (let d = -18; d <= 18; d++) { let m = 0, e1 = 0, e2 = 0; for (let x = 22; x < W - 22; x++) { m += mid[x + d] * outer[x]; e1 += mid[x + d] ** 2; e2 += outer[x] ** 2; } m /= Math.sqrt(e1 * e2) + 1; if (m > bv) { bv = m; best = d; } }
      out.push({ s: Math.round(s), k: +k.toFixed(4), shift: best, match: +bv.toFixed(2) }); i += 3;
    }
    mesh.geometry.setDrawRange(range.start, range.count); keep.add(mesh); r.setRenderTarget(old); r.autoClear = auto; rt.dispose(); return out;
  });
  const wrong = boards.filter((x) => Math.abs(x.shift) < 4 || x.match < 0.6 || Math.sign(x.shift) !== Math.sign(x.k)), L = boards.filter((x) => x.k < 0).length, own = await p.evaluate(() => window.__ag.app.stage.env.road?.boards === false); bad += wrong.length + (boards.length || own ? 0 : 1);
  console.log(`${track.padEnd(10)} ${boards.length} boards (${L} in left, ${boards.length - L} in right bends): ${boards.length ? (wrong.length ? `${wrong.length} WRONG ${JSON.stringify(wrong.slice(0, 6))}` : 'all point into the bend') : own ? 'the track has its own signs, look at the --shots' : 'NONE FOUND'}`);
  if (A.shots) for (const [name, sg] of [['left', -1], ['right', 1]]) {
    // first board of the row with the sharpest bend that way
    const of = boards.filter((x) => Math.sign(x.k) === sg).sort((x, y) => x.s - y.s); let row = null, top = null; for (const x of of) { if (!row || x.s - row.last > 5) row = { s: x.s, last: x.s, k: 0, n: 0 }; row.last = x.s; row.n++; row.k = Math.max(row.k, Math.abs(x.k)); if (row.n > 5 && (!top || row.k > top.k)) top = row; }
    const plain = !top; if (!top) top = { s: await p.evaluate((sg) => { const T = window.__ag.app.race.track; let m = 0, at = 0; for (let s = 0; s < T.length; s += 5) { const k = T.kappaAt(s) * sg; if (k > m && Math.abs(T.curlAt(s)) < 0.004 && !(T.flagsAt(s) & 7)) { m = k; at = s; } } return T.wrap(at - 30); }, sg) }; // no board that way: the sharpest bend
    await p.evaluate((s) => { window.__ag.at(s - 4, 40); for (let i = 0; i < 6; i++) window.__tick(1 / 60, 1 / 60); }, top.s); await p.screenshot({ path: resolve(ROOT, A.shots, `${track}-${name}.png`) }); console.log(`  ${name}: s=${top.s}${plain ? ' (no red boards in bends this way)' : ''}`);
  }
  await p.close();
}
await b.close(); await server.close(); process.exit(bad ? 1 : 0);
