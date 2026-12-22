/** Baked light volume: every sign, lamp and lantern of the city splats its light into a coarse 3D texture that all shaders sample. */
import * as THREE from 'three';

const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
export class LightGrid {
  readonly nx: number; readonly ny: number; readonly nz: number;
  private a: Float32Array; readonly uniforms: Record<'uVol' | 'uVolMin' | 'uVolInv', THREE.IUniform>; lights = 0;
  constructor(readonly min: THREE.Vector3, max: THREE.Vector3, readonly h = 7, readonly v = 4) {
    this.nx = Math.ceil((max.x - min.x) / h) + 1; this.ny = Math.ceil((max.y - min.y) / v) + 1; this.nz = Math.ceil((max.z - min.z) / h) + 1;
    this.a = new Float32Array(this.nx * this.ny * this.nz * 3);
    this.uniforms = { uVol: { value: null }, uVolMin: { value: min.clone().sub(new THREE.Vector3(h / 2, v / 2, h / 2)) }, uVolInv: { value: new THREE.Vector3(1 / (this.nx * h), 1 / (this.ny * v), 1 / (this.nz * h)) } };
  }
  /** Light of colour rgb (linear, strength at ~2 m), reach in metres; an optional direction makes it a half-space emitter. */
  add(x: number, y: number, z: number, r: number, g: number, b: number, reach: number, dx = 0, dy = 0, dz = 0) {
    const { h, v, nx, ny, nz, a, min } = this, R2 = reach * reach, dir = dx !== 0 || dy !== 0 || dz !== 0; this.lights++;
    const i0 = Math.max(0, Math.ceil((x - reach - min.x) / h)), i1 = Math.min(nx - 1, Math.floor((x + reach - min.x) / h)), j0 = Math.max(0, Math.ceil((y - reach - min.y) / v)), j1 = Math.min(ny - 1, Math.floor((y + reach - min.y) / v)), k0 = Math.max(0, Math.ceil((z - reach - min.z) / h)), k1 = Math.min(nz - 1, Math.floor((z + reach - min.z) / h));
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) {
      const pz = min.z + k * h - z, py = min.y + j * v - y; let o = (k * ny + j) * nx * 3 + i0 * 3;
      for (let i = i0; i <= i1; i++, o += 3) {
        const px = min.x + i * h - x, d2 = px * px + py * py + pz * pz; if (d2 >= R2) continue;
        let w = 1 - d2 / R2; w = w * w / (1 + d2 * 0.045);
        if (dir) { const c = (px * dx + py * dy + pz * dz) / Math.sqrt(d2 + 9); w *= c <= -0.35 ? 0 : Math.min(1, (c + 0.35) * 1.1); }
        a[o] += r * w; a[o + 1] += g * w; a[o + 2] += b * w;
      }
    }
  }
  sample(x: number, y: number, z: number, out: THREE.Color): THREE.Color {
    const { h, v, nx, ny, nz, a, min } = this, i = Math.round((x - min.x) / h), j = Math.round((y - min.y) / v), k = Math.round((z - min.z) / h);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return out.setRGB(0, 0, 0);
    const o = ((k * ny + j) * nx + i) * 3; return out.setRGB(a[o], a[o + 1], a[o + 2]);
  }
  /** Texture layout is x, y, z = i, j, k. */
  finish(): THREE.Data3DTexture {
    const n = this.nx * this.ny * this.nz, a = this.a, d = new Uint32Array(n);
    for (let i = 0, o = 0; i < n; i++, o += 3) {
      const r = a[o], g = a[o + 1], b = a[o + 2], m = Math.max(r, g, b); if (m < 1e-4) continue;
      f32[0] = m; const e = Math.max(-16, (u32[0] >>> 23) - 127) + 16, s = 2 ** (24 - e);             // shared exponent, 9 bit mantissas
      let R = (r * s + 0.5) | 0, G = (g * s + 0.5) | 0, B = (b * s + 0.5) | 0, E = e; if (R > 511 || G > 511 || B > 511) { R >>= 1; G >>= 1; B >>= 1; E++; }
      d[i] = (E << 27 | B << 18 | G << 9 | R) >>> 0;
    }
    const t = new THREE.Data3DTexture(d as unknown as Uint32Array<ArrayBuffer>, this.nx, this.ny, this.nz);
    t.format = THREE.RGBFormat; t.type = THREE.UnsignedInt5999Type; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 4; t.needsUpdate = true; this.uniforms.uVol.value = t; return t;
  }
  free() { this.a = new Float32Array(0); }
}

export const VOLUME_GLSL = /* glsl */`
uniform highp sampler3D uVol; uniform vec3 uVolMin, uVolInv;
vec3 cityLight(vec3 p) { return textureLod(uVol, (p - uVolMin) * uVolInv, 0.0).rgb; }
`;
