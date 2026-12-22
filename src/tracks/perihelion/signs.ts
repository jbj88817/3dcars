/** Everything written on the station: one 2048 x 2048 atlas. Top eighth = the gantry, below it 2 x 6 pictures (11 sponsor boards and the timing screen). Own stroke lettering, no fonts. */
import * as THREE from 'three';

const INK = '#060709', PAPER = '#f4ead6', GOLD = '#ffb245', EMBER = '#e8431c', BLUE = '#46aaff';
// letters on a 4 x 6 grid; "x,y x,y;…" strokes
const G: Record<string, string> = {
  A: '0,6 0,1.6 1.6,0 4,0 4,6;0,3.8 4,3.8', B: '0,0 3,0 4,1 4,2 3,3 0,3;3,3 4,4 4,5 3,6 0,6 0,0', C: '4,0 1.4,0 0,1.4 0,6 4,6', D: '0,0 2.6,0 4,1.4 4,6 0,6 0,0', E: '4,0 0,0 0,6 4,6;0,3 3.2,3', F: '4,0 0,0 0,6;0,3 3.2,3', G: '4,0 1.4,0 0,1.4 0,6 4,6 4,3.2 2.2,3.2',
  H: '0,0 0,6;4,0 4,6;0,3 4,3', I: '0,0 0,6', J: '4,0 4,4.6 2.6,6 0,6', K: '0,0 0,6;4,0 0.4,3 4,6', L: '0,0 0,6 4,6', M: '0,6 0,0 2.5,3 5,0 5,6', N: '0,6 0,0 4,6 4,0', O: '1.4,0 4,0 4,4.6 2.6,6 0,6 0,1.4 1.4,0', P: '0,6 0,0 4,0 4,3.4 0,3.4', Q: '1.4,0 4,0 4,6 0,6 0,1.4 1.4,0;2.6,4.4 4.4,6.6', R: '0,6 0,0 4,0 4,3.2 0,3.2;2,3.2 4,6',
  S: '4,0 0,0 0,3 4,3 4,6 0,6', T: '0,0 4,0;2,0 2,6', U: '0,0 0,6 2.6,6 4,4.6 4,0', V: '0,0 2,6 4,0', W: '0,0 0,6 2.5,3 5,6 5,0', X: '0,0 4,6;4,0 0,6', Y: '0,0 2,3 4,0;2,3 2,6', Z: '0,0 4,0 0,6 4,6',
  0: '1.4,0 4,0 4,4.6 2.6,6 0,6 0,1.4 1.4,0', 1: '0.4,1 1.6,0 1.6,6', 2: '0,0 4,0 4,3 0,3 0,6 4,6', 3: '0,0 4,0 4,6 0,6;1,3 4,3', 4: '0,0 0,3 4,3;4,0 4,6', 5: '4,0 0,0 0,3 4,3 4,6 0,6', 6: '4,0 0,0 0,6 4,6 4,3 0,3', 7: '0,0 4,0 1.6,6', 8: '0,0 4,0 4,6 0,6 0,0;0,3 4,3', 9: '4,3 0,3 0,0 4,0 4,6 0,6',
  '-': '0.4,3 3,3', '.': '0,5.8 0,6', ':': '0,1.8 0,2;0,4.6 0,4.8', '+': '0,3 4,3;2,1 2,5', '/': '0,6 3,0',
};
const adv = (c: string) => (c === ' ' ? 3 : 'I.:1'.includes(c) ? (c === '1' ? 1.8 : 0) : 'MW'.includes(c) ? 5 : c === '-' || c === '/' ? 3.2 : 4);

export function drawText(g: CanvasRenderingContext2D, t: string, x: number, y: number, h: number, color: string, opt: { w?: number; gap?: number; align?: number; sx?: number } = {}) {
  const k = h / 6, sx = k * (opt.sx ?? 1), w = opt.w ?? h * 0.17, gap = (opt.gap ?? 1.5); let W = -gap; for (const c of t) W += adv(c) + gap;
  let X = x - W * sx * (opt.align ?? 0); g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'square'; g.lineJoin = 'miter'; g.miterLimit = 3;
  for (const c of t) { const d = G[c]; if (d) for (const s of d.split(';')) { g.beginPath(); s.split(' ').forEach((p, i) => { const [a, b] = p.split(',').map(Number); if (i) g.lineTo(X + a * sx, y + b * k); else g.moveTo(X + a * sx, y + b * k); }); g.stroke(); } X += (adv(c) + gap) * sx; }
  return W * sx;
}

export function makeSigns(aniso: number) {
  const S = 2048, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d')!; g.fillStyle = INK; g.fillRect(0, 0, S, S);
  const disc = (x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }, bar = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  // gantry: the ringed star and the name
  bar(0, 0, S, 256, '#0a0806'); bar(0, 236, S, 8, GOLD); bar(0, 12, S, 3, '#7a5426');
  disc(180, 128, 62, GOLD); disc(204, 116, 56, '#0a0806'); g.strokeStyle = EMBER; g.lineWidth = 9; g.beginPath(); g.ellipse(180, 128, 120, 26, -0.35, 0, 7); g.stroke();
  drawText(g, 'PERIHELION', S / 2 + 60, 62, 128, PAPER, { align: 0.5, w: 21, sx: 1.12, gap: 2.1 }); for (let i = 0; i < 9; i++) bar(1880 + i * 14, 70 + i * 6, 6, 116 - i * 12, i % 3 ? '#5f4520' : BLUE);
  const H = (S - 256) / 6, W = S / 2, cell = (k: number, f: () => void) => { g.save(); g.beginPath(); g.rect((k % 2) * W, S - (Math.floor(k / 2) + 1) * H, W, H); g.clip(); g.translate((k % 2) * W, S - (Math.floor(k / 2) + 1) * H); f(); g.restore(); };
  cell(0, () => { bar(0, 0, W, H, GOLD); for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? '#e98f1c' : '#ffc766'; g.beginPath(); g.moveTo(40, 260 - i * 6); g.lineTo(150 + i * 26, 30 + i * 6); g.lineTo(230 + i * 22, 262); g.fill(); } drawText(g, 'SOLWIND', 440, 70, 104, INK, { w: 22 }); drawText(g, 'SAILS THAT HOLD', 442, 212, 30, INK, { w: 6 }); });
  cell(1, () => { bar(0, 0, W, H, '#0a1420'); bar(0, 0, 250, H, BLUE); g.fillStyle = INK; g.beginPath(); g.moveTo(40, 190); g.lineTo(125, 60); g.lineTo(210, 190); g.lineTo(125, 145); g.fill(); drawText(g, 'KESTREL', 320, 74, 104, PAPER, { w: 20 }); drawText(g, 'ORBITAL FREIGHT', 322, 216, 28, BLUE, { w: 6 }); });
  cell(2, () => { bar(0, 0, W, H, '#10150a'); disc(150, 150, 96, '#5d8f2a'); disc(150, 150, 70, '#10150a'); for (let i = 0; i < 8; i++) disc(150 + 66 * Math.cos(i * 0.785), 150 + 66 * Math.sin(i * 0.785), 16, i % 2 ? '#9fce4a' : GOLD); drawText(g, 'AUREA', 320, 66, 116, PAPER, { w: 22, sx: 1.15 }); drawText(g, 'GARDENS IN ORBIT', 322, 218, 28, '#9fce4a', { w: 6 }); });
  cell(3, () => { bar(0, 0, W, H, EMBER); for (let i = 0; i < 12; i++) bar(620 + i * 36, 0, 10 + i * 2, H, '#ff7a3c'); drawText(g, 'IONA', 60, 60, 150, PAPER, { w: 32, sx: 1.2 }); drawText(g, 'DRIVES', 66, 244, 26, INK, { w: 7, gap: 3 }); });
  cell(4, () => { bar(0, 0, W, H, PAPER); g.strokeStyle = INK; g.lineWidth = 12; g.beginPath(); g.moveTo(0, 60); g.bezierCurveTo(200, 280, 260, -30, 420, 250); g.stroke(); disc(420, 250, 26, EMBER); drawText(g, 'TETHER+CO', 470, 78, 92, INK, { w: 16, sx: 0.86 }); drawText(g, 'HOLD ON', 472, 212, 34, EMBER, { w: 8 }); });
  cell(5, () => { bar(0, 0, W, H, '#17181c'); for (let i = 0; i < 6; i++) { g.strokeStyle = i % 2 ? '#3a3d45' : GOLD; g.lineWidth = 10; g.strokeRect(40 + i * 18, 40 + i * 18, 220 - i * 36, 220 - i * 36); } drawText(g, 'PALISADE', 320, 78, 96, PAPER, { w: 18, sx: 0.98 }); drawText(g, 'HULLS SINCE THE FIRST RING', 322, 214, 24, '#a7a294', { w: 5 }); });
  cell(6, () => { bar(0, 0, W, H, INK); for (let i = 9; i > 0; i--) disc(180, 150, i * 14, i % 2 ? '#08223d' : i < 3 ? PAPER : BLUE); drawText(g, 'VESPER', 370, 66, 112, PAPER, { w: 14, sx: 1.1 }); drawText(g, 'OPTICS', 372, 214, 34, BLUE, { w: 7, gap: 3.4 }); });
  cell(7, () => { bar(0, 0, W, H, '#1b0905'); drawText(g, 'THE LAST', 60, 48, 70, GOLD, { w: 9 }); drawText(g, 'AIRLOCK BAR', 60, 158, 88, '#ff6a2a', { w: 11 }); disc(900, 110, 60, '#ffcf8a'); bar(836, 60, 60, 120, '#1b0905'); g.strokeStyle = GOLD; g.lineWidth = 6; g.strokeRect(18, 18, W - 36, H - 36); });
  cell(8, () => { bar(0, 0, W, H, '#c9b48c'); g.fillStyle = '#2a1c12'; g.beginPath(); g.moveTo(40, 250); g.lineTo(80, 90); g.lineTo(170, 40); g.lineTo(250, 110); g.lineTo(270, 250); g.fill(); g.strokeStyle = GOLD; g.lineWidth = 9; g.beginPath(); g.moveTo(80, 220); g.lineTo(140, 130); g.lineTo(190, 170); g.lineTo(240, 100); g.stroke(); drawText(g, 'OREWRIGHT', 320, 80, 92, '#1a120c', { w: 18, sx: 0.88 }); drawText(g, 'ASTEROIDS TAKEN APART WITH CARE', 322, 214, 20, '#5a3a1c', { w: 4 }); });
  cell(9, () => { bar(0, 0, W, H, '#060709'); const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#fff2d0'); gr.addColorStop(0.35, GOLD); gr.addColorStop(0.7, EMBER); gr.addColorStop(1, '#1a0603'); g.fillStyle = gr; g.fillRect(0, 0, W, 90); g.fillRect(0, H - 40, W, 40); drawText(g, 'BRIGHTSIDE', W / 2, 128, 96, PAPER, { w: 18, align: 0.5 }); });
  cell(10, () => { bar(0, 0, W, H, EMBER); for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? EMBER : PAPER; g.beginPath(); g.moveTo(560 + i * 90, 0); g.lineTo(650 + i * 90, 0); g.lineTo(560 + i * 90, H); g.lineTo(470 + i * 90, H); g.fill(); } drawText(g, 'AG-9', 50, 76, 140, INK, { w: 30 }); });
  cell(11, () => { bar(0, 0, W, H, '#04070c'); bar(0, 0, W, 44, '#7a3a08'); drawText(g, 'TIMING', 20, 11, 22, PAPER, { w: 4 }); drawText(g, 'LAP 2/3', W - 20, 11, 22, PAPER, { w: 4, align: 1 }); const n = ['VEGA', 'ORSON', 'MIRA', 'KADE', 'ILSE', 'TAMSIN', 'RHO', 'BRANDT']; n.forEach((s, i) => { const c = i % 2, x = 24 + c * 510, y = 62 + (i >> 1) * 59; bar(x, y, 480, 48, i === 0 ? '#5a3706' : '#0b1626'); bar(x, y, 8, 48, [GOLD, EMBER, BLUE, PAPER][i % 4]); drawText(g, `${i + 1}`, x + 26, y + 12, 24, PAPER, { w: 5 }); drawText(g, s, x + 74, y + 12, 24, PAPER, { w: 5 }); drawText(g, i ? `+${(i * 1.37).toFixed(2)}` : '1:21.0', x + 462, y + 12, 24, i ? '#8fb7de' : GOLD, { w: 4, align: 1 }); }); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
