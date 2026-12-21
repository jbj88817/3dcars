import { loadWorklet, renderNode, save } from './dsp_node.mjs';
const out = process.argv[2] || 'shots/audio';
const reg = loadWorklet();
// idle, pull through five virtual gears, hold, lift (overrun), boost
export const drive = (t) => {
  const G = [[1, 2.2], [2.2, 3.9], [3.9, 6.1], [6.1, 8.9], [8.9, 12.5]];
  if (t < 1) return { rpm: 0.04, load: 0.1, gain: 1, boost: 0, air: 1, doppler: 1 };
  for (let i = 0; i < G.length; i++) { const [a, b] = G[i]; if (t < b) { const u = (t - a) / (b - a); const lo = i ? 0.5 + 0.05 * i : 0.08; return { rpm: lo + (0.97 - lo) * u ** 0.8, load: t < a + 0.07 && i ? 0.05 : 1, gain: 1, boost: 0 }; } }
  if (t < 15.5) return { rpm: 0.86, load: 0.9, gain: 1, boost: 0 };
  if (t < 17.5) return { rpm: 0.86 - (t - 15.5) * 0.22, load: 0, gain: 1, boost: 0 };
  return { rpm: Math.min(1.08, 0.45 + (t - 17.5) * 0.4), load: 1, gain: 1, boost: t < 19.6 ? 1 : 0 };
};
for (let p = 0; p < 8; p++) {
  const { out: o, load } = renderNode(reg['ag-engine'], { detail: 1, profile: p }, 21, drive);
  save(`${out}/engine${p}.f32`, o); console.log('engine', p, 'cpu', (load * 100).toFixed(2) + '%');
}
{ const { load } = renderNode(reg['ag-engine'], { detail: 0, profile: 0 }, 10, (t) => ({ rpm: 0.7, load: 1, gain: 0.5, air: 0.5, pan: Math.sin(t) })); console.log('rival cpu', (load * 100).toFixed(2) + '%'); }
// foley tour: speed, drift through the tiers, grav, scrape, slipstream, boost
const z = { ground: 1, wet: 0, slip: 0, charge: 0, drift: 0, note: 293.66, grav: 0, scrape: 0, stream: 0, boost: 0, gain: 1, emp: 0 };
const { out: f, load } = renderNode(reg['ag-foley'], {}, 24, (t) => {
  const v = { ...z, speed: Math.min(1, t / 4) };
  if (t > 5 && t < 10) { v.slip = 0.8; v.drift = 1; v.charge = Math.min(3, (t - 5) * 0.68); }
  if (t > 11 && t < 14) v.grav = 1;
  if (t > 14.5 && t < 16) v.scrape = 0.8;
  if (t > 16.5 && t < 19) v.stream = (t - 16.5) / 2.5;
  if (t > 19.5 && t < 21) v.boost = 1;
  if (t > 21.5) v.wet = 1;
  return v;
});
save(`${out}/foley.f32`, f); console.log('foley cpu', (load * 100).toFixed(2) + '%');
