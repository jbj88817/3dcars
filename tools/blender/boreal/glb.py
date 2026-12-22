"""Raw buffers for pack.mjs."""
import json, subprocess
import numpy as np
from common import *

class Glb:
    def __init__(self): self.b = bytearray(); self.m = []
    def put(self, a):
        off = len(self.b); self.b += a.tobytes(); self.b += b'\0' * (-len(self.b) % 4); return off
    def add(self, name, p, i, n=None, u8=None, u16=None, bits=15, extras=None):
        p = np.asarray(p, np.float32); i = np.asarray(i, np.uint32).ravel()
        used, inv = np.unique(i, return_inverse=True); i = inv.astype(np.uint32); p = p[used]
        at = {'POSITION': {'off': self.put(p), 'bits': bits}}
        if n is not None: at['NORMAL'] = {'off': self.put(np.asarray(n, np.float32)[used])}
        for k, v in (u8 or {}).items(): v = np.asarray(v)[used]; at[k] = {'off': self.put(np.ascontiguousarray(v).astype(np.uint8)), 'type': 'u8', 'n': v.shape[1]}
        for k, v in (u16 or {}).items(): v = np.asarray(v)[used]; at[k] = {'off': self.put(np.ascontiguousarray(v).astype(np.uint16)), 'type': 'u16', 'n': v.shape[1]}
        self.m.append({'name': name, 'nv': len(p), 'ni': len(i), 'attrs': at, 'idx': self.put(i), **({'extras': extras} if extras else {})})
    def write(self, file):
        base = os.path.join(TMP, 'pack_' + file.replace('.glb', '')); open(base + '.bin', 'wb').write(self.b); json.dump({'meshes': self.m}, open(base + '.json', 'w'))
        subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), base, os.path.join(OUT, file)], check=True)

def tiles(p, i, size):
    """Split triangles into square tiles by centroid."""
    c = (p[i[:, 0]] + p[i[:, 1]] + p[i[:, 2]]) / 3; k = np.floor(c[:, [0, 2]] / size).astype(int); key = k[:, 0] * 10007 + k[:, 1]
    for u in np.unique(key): yield int(u), i[key == u]
