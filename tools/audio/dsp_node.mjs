// Runs the audio-thread DSP in Node and writes raw float32 stereo for measurement.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
export const SR = 48000;
export function loadWorklet() {
  const reg = {};
  class Base { constructor() { this.port = { onmessage: null, postMessage() {} }; } }
  new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', readFileSync(join(here, '../../src/audio/worklet.js'), 'utf8'))(Base, (n, c) => { reg[n] = c; }, SR);
  return reg;
}
/** fn(t) returns {param: value}; renders `sec` seconds. */
export function renderNode(cls, opt, sec, fn, input) {
  const p = new cls({ processorOptions: opt });
  const desc = (cls.parameterDescriptors || []);
  const P = {}; for (const d of desc) P[d.name] = new Float32Array([d.defaultValue]);
  const N = Math.floor(sec * SR / 128); const out = new Float32Array(N * 256);
  const L = new Float32Array(128), R = new Float32Array(128);
  const t0 = performance.now();
  for (let b = 0; b < N; b++) {
    if (fn) { const v = fn(b * 128 / SR); for (const k in v) P[k][0] = v[k]; }
    p.process(input ? [[input[0].subarray(b * 128, b * 128 + 128), input[1].subarray(b * 128, b * 128 + 128)]] : [], [[L, R]], P);
    for (let i = 0; i < 128; i++) { out[(b * 128 + i) * 2] = L[i]; out[(b * 128 + i) * 2 + 1] = R[i]; }
  }
  return { out, load: (performance.now() - t0) / (sec * 1000) };
}
export const save = (path, a) => writeFileSync(path, Buffer.from(a.buffer, a.byteOffset, a.byteLength));
