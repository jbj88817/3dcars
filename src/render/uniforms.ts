/**
 * three's setter for vec3 and vec4 uniforms takes vectors, colours and arrays through the same property loads. V8 gives up on those
 * and boxes every number it reads: 15-20 KB of garbage per frame. These setters ask for the kind first and pass a typed array on.
 */
import * as THREE from 'three';

interface Uniform { type?: number; addr?: WebGLUniformLocation; cache: Float32Array | number[]; size?: number; seq?: Uniform[]; setValue(gl: WebGL2RenderingContext, v: never): void }
const FLOAT_VEC3 = 0x8b51, FLOAT_VEC4 = 0x8b52;

function vec3(this: Uniform, gl: WebGL2RenderingContext, v: THREE.Vector3 | THREE.Color | ArrayLike<number>) {
  const c = this.cache as Float32Array; let x = 0, y = 0, z = 0;
  if ((v as THREE.Vector3).isVector3 === true) { const a = v as THREE.Vector3; x = a.x; y = a.y; z = a.z; } else if ((v as THREE.Color).isColor === true) { const a = v as THREE.Color; x = a.r; y = a.g; z = a.b; } else { const a = v as ArrayLike<number>; x = a[0]; y = a[1]; z = a[2]; }
  x = Math.fround(x); y = Math.fround(y); z = Math.fround(z);
  if (c[0] === x && c[1] === y && c[2] === z) return; c[0] = x; c[1] = y; c[2] = z; gl.uniform3fv(this.addr!, c);
}
function vec4(this: Uniform, gl: WebGL2RenderingContext, v: THREE.Vector4 | THREE.Quaternion | ArrayLike<number>) {
  const c = this.cache as Float32Array; let x = 0, y = 0, z = 0, w = 0;
  if ((v as THREE.Vector4).isVector4 === true) { const a = v as THREE.Vector4; x = a.x; y = a.y; z = a.z; w = a.w; } else if ((v as THREE.Quaternion).isQuaternion === true) { const a = v as THREE.Quaternion; x = a.x; y = a.y; z = a.z; w = a.w; } else { const a = v as ArrayLike<number>; x = a[0]; y = a[1]; z = a[2]; w = a[3]; }
  x = Math.fround(x); y = Math.fround(y); z = Math.fround(z); w = Math.fround(w);
  if (c[0] === x && c[1] === y && c[2] === z && c[3] === w) return; c[0] = x; c[1] = y; c[2] = z; c[3] = w; gl.uniform4fv(this.addr!, c);
}

/** Replaces the setters of every program that exists now. Safe to call again. */
export function leanUniforms(r: THREE.WebGLRenderer) {
  const walk = (list: Uniform[]) => {
    for (const u of list) {
      if (u.seq) walk(u.seq);
      else if (u.size === undefined && u.addr && Array.isArray(u.cache) && (u.type === FLOAT_VEC3 || u.type === FLOAT_VEC4)) { const three = u.type === FLOAT_VEC3; u.cache = new Float32Array(three ? 3 : 4).fill(NaN); u.setValue = (three ? vec3 : vec4) as Uniform['setValue']; }
    }
  };
  for (const p of (r.info.programs ?? []) as unknown as { getUniforms(): { seq: Uniform[] } }[]) walk(p.getUniforms().seq);
}
