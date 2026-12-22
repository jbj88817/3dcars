// meshopt simplification with a locked border and detail that fades with the distance to the road. Usage: node simplify.mjs <base> <error m>
import fs from 'node:fs';
import { MeshoptSimplifier as S } from 'meshoptimizer';
await S.ready; S.useExperimentalFeatures = true;
const [, , base, err] = process.argv, rd = (e, T) => { const b = fs.readFileSync(base + e); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const P = rd('.p', Float32Array), I = rd('.i', Uint32Array), D = rd('.d', Float32Array), n = P.length / 3;
// two passes: gentle everywhere, then harder for what is far from the road (near vertices locked)
let [idx] = S.simplify(I, P, 3, 0, +err, ['LockBorder', 'ErrorAbsolute']);
const far = (d0, e) => { const lock = new Uint8Array(n); for (let i = 0; i < n; i++) lock[i] = D[i] < d0 ? 1 : 0; [idx] = S.simplifyWithAttributes(idx, P, 3, new Float32Array(n), 1, [0], lock, 0, e, ['LockBorder', 'ErrorAbsolute']); };
console.log('  pass 1', I.length / 3, '→', idx.length / 3); far(75, +err * 2.6); console.log('  pass 2 →', idx.length / 3); far(190, +err * 6); console.log('  pass 3 →', idx.length / 3);
const map = new Uint32Array(n).fill(0xffffffff), out = new Uint32Array(idx.length); let k = 0; const op = [];
for (let i = 0; i < idx.length; i++) { const v = idx[i]; if (map[v] === 0xffffffff) { map[v] = k++; op.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } out[i] = map[v]; }
fs.writeFileSync(base + '.op', Buffer.from(new Float32Array(op).buffer)); fs.writeFileSync(base + '.oi', Buffer.from(out.buffer));
