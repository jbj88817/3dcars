/**
 * Hosts the custom DSP. Normally on the audio thread (AudioWorklet); on plain-http origins, where worklets do not exist, or if the worklet is refused,
 * the same code runs in a ScriptProcessor so the game still sounds right.
 */
import source from './worklet.js?raw';

export interface DspNode { node: AudioNode; p: Record<string, { value: number }>; send(msg: unknown): void }

interface Proc { process(i: Float32Array[][], o: Float32Array[][], p: Record<string, Float32Array>): boolean; port: { onmessage: ((e: { data: unknown }) => void) | null } }
interface ProcClass { new (o: unknown): Proc; parameterDescriptors?: { name: string; defaultValue: number }[] }

export class DspHost {
  private classes: Record<string, ProcClass> | null = null;
  ready = false;
  native: boolean;
  constructor(private ctx: AudioContext) { this.native = !!ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined'; }

  async load() {
    if (this.native) {
      // a page opened by double click (file://) may not run code from blob addresses, but from data addresses it may
      const file = location.protocol === 'file:', url = file ? `data:text/javascript;charset=utf-8,${encodeURIComponent(source)}` : URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
      try { await this.ctx.audioWorklet.addModule(url); this.ready = true; return; } catch (e) { console.info('no audio worklet here, using the script processor:', e); this.native = false; } finally { if (!file) URL.revokeObjectURL(url); }
    }
    const reg: Record<string, ProcClass> = {};
    class Base { port = { onmessage: null, postMessage() {} }; }
    new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', source)(Base, (n: string, c: ProcClass) => { reg[n] = c; }, this.ctx.sampleRate);
    this.classes = reg; this.ready = true;
  }

  create(name: string, opts: Record<string, unknown> = {}): DspNode {
    if (this.native) {
      const node = new AudioWorkletNode(this.ctx, name, { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: opts });
      const p: Record<string, { value: number }> = {};
      node.parameters.forEach((v, k) => { p[k] = v; });
      return { node, p, send: (m) => node.port.postMessage(m) };
    }
    const Cls = this.classes![name], proc = new Cls({ processorOptions: opts });
    const arr: Record<string, Float32Array> = {}, p: Record<string, { value: number }> = {};
    for (const d of Cls.parameterDescriptors ?? []) { const a = (arr[d.name] = new Float32Array([d.defaultValue])); p[d.name] = { get value() { return a[0]; }, set value(v) { a[0] = v; } }; }
    const node = this.ctx.createScriptProcessor(1024, 0, 2), l = new Float32Array(128), r = new Float32Array(128), outs = [[l, r]];
    node.onaudioprocess = (e) => {
      const L = e.outputBuffer.getChannelData(0), R = e.outputBuffer.getChannelData(1);
      for (let i = 0; i < L.length; i += 128) { proc.process([], outs, arr); L.set(l, i); R.set(r, i); }
    };
    return { node, p, send: (m) => proc.port.onmessage?.({ data: m }) };
  }

  /** Brick-wall limiter for the master bus. */
  limiter(ceiling: number): AudioNode {
    if (this.native) return new AudioWorkletNode(this.ctx, 'ag-limiter', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit', processorOptions: { ceiling } });
    const c = this.ctx.createDynamicsCompressor();
    c.threshold.value = -6; c.ratio.value = 20; c.knee.value = 0; c.attack.value = 0.001; c.release.value = 0.09;
    return c;
  }
}
