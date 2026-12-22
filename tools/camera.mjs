#!/usr/bin/env node
/**
 * Is the player's car always fully on screen and where it should be? No browser needed.
 *   node tools/camera.mjs [--track <id>] [--cam chase|far] [--diff pro] [--aspect 0.89] [--verbose]
 * Races one lap with every car and prints, per kind of road, where the car sits (-1 bottom/left edge, 1 top/right edge) and how often it is cropped.
 * Exit code 1 if the car is cropped in more than 0.2% of the frames.
 */
import { importTs } from './lib/ts.mjs';
const val = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; }, only = val('track'), mode = val('cam', 'chase'), aspect = +val('aspect', 16 / 9), diffs = val('diff') ? [val('diff')] : ['cadet', 'pro', 'apex'];
const { measure, SPECS } = await importTs('src/app/camcheck.ts');
const defs = only ? [(await importTs(`src/tracks/${only}/layout.ts`)).def] : (await importTs('src/tracks/index.ts')).trackDefs;
const q = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))], sort = (f, k) => f.map((x) => x[k]).sort((a, b) => a - b); let bad = 0;
for (const def of defs) for (const d of diffs) {
  const all = SPECS.flatMap((s) => measure(def, s, d, mode, 3, 1, aspect).map((f) => ({ ...f, car: s.id })));
  const cropped = all.filter((f) => f.lo < -1 || f.l < -1 || f.r > 1 || f.hi > 1), share = cropped.length / all.length; if (share > 0.002) bad++;
  console.log(`${def.id} ${d} ${mode}: ${all.length} frames, cropped ${(share * 100).toFixed(2)}%`);
  for (const tag of [...new Set(all.map((f) => f.tag))].sort()) {
    const f = all.filter((x) => x.tag === tag), cy = sort(f, 'cy'), lo = sort(f, 'lo'), cx = sort(f, 'cx'), size = sort(f, 'size');
    console.log(`   ${tag.padEnd(9)} ${String(f.length).padStart(6)}  middle y ${q(cy, 0.01).toFixed(2)} .. ${q(cy, 0.5).toFixed(2)} .. ${q(cy, 0.99).toFixed(2)}   lowest edge ${lo[0].toFixed(2)}   x ${q(cx, 0.01).toFixed(2)} .. ${q(cx, 0.99).toFixed(2)}   width ${(q(size, 0.5) * 50).toFixed(0)}% of the screen (${(q(size, 0.01) * 50).toFixed(0)}-${(q(size, 0.99) * 50).toFixed(0)})`);
  }
  if (process.argv.includes('--verbose')) for (const f of cropped.sort((a, b) => a.lo - b.lo).slice(0, 8)) console.log('   ', f.car, f.tag, `s ${f.s.toFixed(0)} t ${f.t.toFixed(1)} low ${f.lo.toFixed(2)} l ${f.l.toFixed(2)} r ${f.r.toFixed(2)} cy ${f.cy.toFixed(2)}`);
}
process.exit(bad ? 1 : 0);
