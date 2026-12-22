// Temporal stability of 8 consecutive frames taken with cam=pan or cam=dolly (content moves less than a pixel per frame, so a
// steady image has a small second difference and shimmer a large one). Always compare with the same shot at dpr=3 without TAA
// (the floor, ?dpr=3 + skip taa) and at dpr=1 without TAA (the control): node stab.mjs x,y,w,h base [base...]
import { execFileSync } from 'node:child_process';
const N = 8, [X, Y, W, H] = process.argv[2].split(',').map(Number), big = { maxBuffer: 1 << 28 };
for (const base of process.argv.slice(3)) {
  const F = Array.from({ length: N }, (_, i) => execFileSync('ffmpeg', ['-loglevel', 'error', '-i', `${base}_${String(i).padStart(2, '0')}.png`, '-vf', `scale=1920:1080:flags=area,crop=${W}:${H}:${X}:${Y}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], big));
  const out = Buffer.alloc(W * H), all = []; let sum = 0;
  for (let p = 0; p < W * H; p++) { let m = 0; for (let i = 1; i < N - 1; i++) { const d = Math.abs(F[i + 1][p] - 2 * F[i][p] + F[i - 1][p]); sum += d; if (d > m) m = d; } all.push(m); out[p] = Math.min(255, m * 3); }
  all.sort((a, b) => a - b); const over = (t) => (100 * all.filter((v) => v > t).length / all.length).toFixed(3);
  console.log(base.padEnd(34), `mean ${(sum / (W * H * (N - 2))).toFixed(3)}  p99 ${all[Math.floor(all.length * 0.99)]}  max ${all.at(-1)}  >16 ${over(16)}%  >40 ${over(40)}%`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${W}x${H}`, '-i', '-', `${base}_flick.png`], { input: out });
}
