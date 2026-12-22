/** The global per-frame uniform block (see glsl/common.ts). One buffer, bound to binding point 0, shared by every program. */
import { AG_CARS, AG_CASCADES, AG_LIGHTS } from './glsl/common';

const V = 4;
let o = 0;
const vec = (n = 1) => { const r = o; o += V * n; return r; };

/** Float offsets into the block. */
export const F = {
  time: vec(), res: vec(), cam: vec(), sunDir: vec(), sunColor: vec(), sky: vec(), ground: vec(),
  fogA: vec(), fogB: vec(), fogC: vec(), weather: vec(), misc: vec(),
  lightPos: vec(AG_LIGHTS), lightCol: vec(AG_LIGHTS),
  carPos: vec(AG_CARS), carFwd: vec(AG_CARS), carUp: vec(AG_CARS), carGlow: vec(AG_CARS),
  shadowMat: vec(4 * AG_CASCADES), shadowInfo: vec(AG_CASCADES),
  rigKey: vec(), rigRim: vec(), rigHero: vec(),
} as const;
export const FRAME_FLOATS = o;

export class FrameBlock {
  readonly data = new Float32Array(FRAME_FLOATS);
  private buf: WebGLBuffer | null = null;
  constructor(private gl: WebGL2RenderingContext) {
    for (let i = 0; i < AG_CARS; i++) this.data[F.carPos + i * 4 + 3] = 100;
    this.create();
  }
  create() {
    const gl = this.gl;
    this.buf = gl.createBuffer();
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.buf);
    gl.bufferData(gl.UNIFORM_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.buf);
  }
  set(at: number, x: number, y: number, z: number, w: number) { const d = this.data; d[at] = x; d[at + 1] = y; d[at + 2] = z; d[at + 3] = w; }
  upload() {
    const gl = this.gl;
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.buf);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, this.data);
  }
  dispose() { this.gl.deleteBuffer(this.buf); }
}
