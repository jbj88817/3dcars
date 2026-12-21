/** Painted stand-ins for the 3D view, good enough to judge contrast and composition over bright, dark and busy pictures. */
import type { Livery } from '../core/types';

type Kind = 'day' | 'night' | 'space' | 'studio' | 'podium';
export function paint(c: HTMLCanvasElement, kind: Kind, liv: Livery): void {
  const W = (c.width = innerWidth), H = (c.height = innerHeight), x = c.getContext('2d')!;
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const g = (stops: [number, string][], y0 = 0, y1 = H) => { const q = x.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, s]) => q.addColorStop(o, s)); return q; };
  const glow = (gx: number, gy: number, r: number, col: string, a = 1) => { const q = x.createRadialGradient(gx, gy, 0, gx, gy, r); q.addColorStop(0, col); q.addColorStop(1, 'transparent'); x.globalAlpha = a; x.globalCompositeOperation = 'lighter'; x.fillStyle = q; x.fillRect(gx - r, gy - r, r * 2, r * 2); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; };
  const hz = H * 0.44;
  const road = (a: string, b: string, edge: string) => {
    x.fillStyle = g([[0, a], [1, b]], hz, H); x.beginPath(); x.moveTo(W * 0.485, hz); x.lineTo(W * 0.525, hz); x.lineTo(W * 1.02, H); x.lineTo(W * -0.02, H); x.fill();
    x.strokeStyle = edge; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(W * (0.505 + s * 0.02), hz); x.lineTo(W * (0.5 + s * 0.52), H); x.lineWidth = W * 0.008; x.stroke(); }
    for (let i = 0; i < 9; i++) { const t = (i + 0.4) / 9, y = hz + (H - hz) * t ** 2.4, h = (H - hz) * 0.05 * t ** 1.6; x.fillStyle = edge; x.globalAlpha = 0.7; x.fillRect(W * 0.503 - W * 0.006 * t, y, W * 0.012 * t, h + 1); x.globalAlpha = 1; }
  };
  const rear = (cy: number, s: number) => {
    const cx = W * 0.5, w = W * 0.085 * s, h = w * 0.52;
    x.fillStyle = 'rgba(0,0,0,.5)'; x.beginPath(); x.ellipse(cx, cy + h * 0.62, w * 1.2, h * 0.2, 0, 0, 7); x.fill();
    x.fillStyle = '#0c0d10'; x.fillRect(cx - w, cy - h * 0.05, w * 0.42, h * 0.66); x.fillRect(cx + w * 0.58, cy - h * 0.05, w * 0.42, h * 0.66);
    x.fillStyle = g([[0, '#fff'], [0.08, liv.base], [0.7, liv.base], [1, '#111']], cy - h * 0.8, cy + h * 0.5);
    x.beginPath(); x.moveTo(cx - w * 0.92, cy + h * 0.4); x.bezierCurveTo(cx - w, cy - h * 0.2, cx - w * 0.6, cy - h * 0.34, cx - w * 0.45, cy - h * 0.8); x.lineTo(cx + w * 0.45, cy - h * 0.8); x.bezierCurveTo(cx + w * 0.6, cy - h * 0.34, cx + w, cy - h * 0.2, cx + w * 0.92, cy + h * 0.4); x.fill();
    x.fillStyle = '#11151b'; x.beginPath(); x.moveTo(cx - w * 0.44, cy - h * 0.28); x.lineTo(cx - w * 0.36, cy - h * 0.7); x.lineTo(cx + w * 0.36, cy - h * 0.7); x.lineTo(cx + w * 0.44, cy - h * 0.28); x.fill();
    x.fillStyle = liv.glow; x.fillRect(cx - w * 0.86, cy + h * 0.02, w * 1.72, h * 0.07); glow(cx, cy + h * 0.05, w * 1.5, liv.glow, 0.5);
  };
  if (kind === 'day') {
    x.fillStyle = g([[0, '#5b8fae'], [0.2, '#c9c4b4'], [0.34, '#ffd9a0'], [0.44, '#ffc07a']]); x.fillRect(0, 0, W, H);
    glow(W * 0.62, H * 0.33, W * 0.3, '#fff2d0', 0.95); x.fillStyle = '#fff8e6'; x.beginPath(); x.arc(W * 0.62, H * 0.33, W * 0.028, 0, 7); x.fill();
    x.fillStyle = g([[0, '#e8b98a'], [0.3, '#3f9c9b'], [1, '#0f5a66']], hz, H); x.fillRect(0, hz, W, H - hz);
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(255,235,190,${rnd() * 0.7})`; const y = hz + rnd() ** 2 * (H - hz); x.fillRect(rnd() * W, y, 4 + rnd() * 40, 1.5); }
    for (let i = 0; i < 26; i++) { const bx = rnd() * W, bw = W * (0.012 + rnd() * 0.03), bh = H * (0.08 + rnd() * 0.32) * (Math.abs(bx / W - 0.5) + 0.35); x.fillStyle = g([[0, '#fff4e2'], [1, '#d9a57c']], hz - bh, hz); x.beginPath(); x.moveTo(bx, hz); x.quadraticCurveTo(bx - bw * 0.2, hz - bh * 0.7, bx + bw * 0.8, hz - bh); x.lineTo(bx + bw, hz); x.fill(); }
    road('#f3dfc4', '#cfc0ab', '#ff7a3c');
  } else if (kind === 'night') {
    x.fillStyle = '#060a16'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 60; i++) { const s = i % 2 ? 1 : -1, d = rnd(), bx = W * 0.5 + s * W * (0.05 + d * 0.5), bw = W * (0.03 + d * 0.07); x.fillStyle = `rgb(${8 + d * 14},${13 + d * 16},${28 + d * 24})`; x.fillRect(bx - bw / 2, 0, bw, H * (0.5 + d * 0.35)); for (let k = 0; k < 26; k++) { x.fillStyle = ['#ffb35a', '#ffd9a0', '#49e0b0', '#7fb8ff'][Math.floor(rnd() * 4)]; x.globalAlpha = rnd() * 0.65; x.fillRect(bx - bw / 2 + rnd() * bw, rnd() * H * 0.6, 2 + d * 6, 2 + d * 3); } x.globalAlpha = 1; }
    for (const [a, b, r, col] of [[0.2, 0.25, 0.16, '#ff7a2c'], [0.79, 0.2, 0.18, '#18c890'], [0.88, 0.5, 0.12, '#ff2f4e'], [0.36, 0.4, 0.09, '#5aa0ff'], [0.08, 0.6, 0.14, '#ff9a3c']] as const) glow(W * a, H * b, W * r, col, 0.6);
    road('#1a2338', '#070a12', '#ff8a3c'); glow(W * 0.3, H * 0.86, W * 0.16, '#ff7a2c', 0.35); glow(W * 0.74, H * 0.9, W * 0.2, '#18c890', 0.32);
    x.strokeStyle = 'rgba(190,215,255,.16)'; x.lineWidth = 1; for (let i = 0; i < 500; i++) { const a = rnd() * W, b = rnd() * H; x.beginPath(); x.moveTo(a, b); x.lineTo(a - 5, b + 28); x.stroke(); }
  } else if (kind === 'space') {
    x.fillStyle = '#040306'; x.fillRect(0, 0, W, H); for (let i = 0; i < 600; i++) { x.fillStyle = `rgba(255,250,235,${rnd()})`; x.fillRect(rnd() * W, rnd() * H, 1.4, 1.4); }
    x.save(); x.beginPath(); x.arc(W * 0.2, H * 0.3, W * 0.27, 0, 7); x.clip(); for (let i = 0; i < 30; i++) { x.fillStyle = ['#8c1d12', '#b8381d', '#d9633a', '#6d120d', '#e88d5c'][i % 5]; x.fillRect(0, H * -0.2 + i * H * 0.034, W * 0.5, H * 0.036); } x.fillStyle = 'rgba(0,0,0,.0)'; x.restore();
    const sh = x.createRadialGradient(W * 0.32, H * 0.24, W * 0.05, W * 0.2, H * 0.3, W * 0.28); sh.addColorStop(0, 'transparent'); sh.addColorStop(1, 'rgba(4,3,6,.92)'); x.fillStyle = sh; x.beginPath(); x.arc(W * 0.2, H * 0.3, W * 0.272, 0, 7); x.fill();
    glow(W * 0.76, H * 0.24, W * 0.4, '#ffe7b0', 1); glow(W * 0.76, H * 0.24, W * 0.12, '#ffffff', 1);
    road('#3a3226', '#0d0b0d', '#ffdf9a');
  } else {
    x.fillStyle = g([[0, '#1c2127'], [0.55, '#2b323a'], [0.66, '#14181c'], [1, '#0a0c0e']]); x.fillRect(0, 0, W, H);
    glow(W * 0.5, H * 0.1, W * 0.5, '#7c8fa3', 0.7); glow(W * 0.5, H * 0.72, W * 0.36, liv.glow, 0.16);
    for (let i = 0; i < 5; i++) { x.fillStyle = 'rgba(235,244,255,.86)'; x.fillRect(W * (0.24 + i * 0.105), H * 0.06, W * 0.085, H * 0.008); }
    if (kind === 'podium') { for (const [a, h, w] of [[0.36, 0.14, 0.12], [0.5, 0.22, 0.13], [0.64, 0.1, 0.12]]) { x.fillStyle = g([[0, '#4b545e'], [1, '#14181c']], H * (0.74 - h), H * 0.8); x.fillRect(W * (a - w / 2), H * (0.74 - h), W * w, H * h); } for (let i = 0; i < 120; i++) { x.fillStyle = ['#ffb35c', '#f6f1e7', '#e4633a'][i % 3]; x.save(); x.translate(rnd() * W, rnd() * H * 0.8); x.rotate(rnd() * 6); x.fillRect(0, 0, 10, 4); x.restore(); } }
  }
  if (kind === 'day' || kind === 'night' || kind === 'space') rear(H * 0.7, 1);
  if (kind === 'studio') {
    const cx = W * 0.5, cy = H * 0.52, s = W * 0.21;
    x.fillStyle = 'rgba(0,0,0,.55)'; x.beginPath(); x.ellipse(cx, cy + s * 0.32, s * 1.15, s * 0.1, 0, 0, 7); x.fill();
    x.fillStyle = g([[0, '#ffffff'], [0.14, liv.base], [0.72, liv.base], [1, '#0b0c0e']], cy - s * 0.32, cy + s * 0.3);
    x.beginPath(); x.moveTo(cx - s, cy + s * 0.18); x.bezierCurveTo(cx - s * 1.05, cy - s * 0.02, cx - s * 0.7, cy - s * 0.08, cx - s * 0.45, cy - s * 0.12); x.bezierCurveTo(cx - s * 0.2, cy - s * 0.36, cx + s * 0.3, cy - s * 0.38, cx + s * 0.6, cy - s * 0.1); x.bezierCurveTo(cx + s * 0.95, cy - s * 0.08, cx + s * 1.05, cy, cx + s, cy + s * 0.18); x.fill();
    x.fillStyle = '#0e1318'; x.beginPath(); x.moveTo(cx - s * 0.36, cy - s * 0.11); x.bezierCurveTo(cx - s * 0.16, cy - s * 0.31, cx + s * 0.26, cy - s * 0.32, cx + s * 0.5, cy - s * 0.09); x.fill();
    for (const k of [-0.6, 0.62]) { x.fillStyle = '#0b0c0e'; x.beginPath(); x.arc(cx + s * k, cy + s * 0.17, s * 0.165, 0, 7); x.fill(); x.strokeStyle = liv.glow; x.lineWidth = s * 0.016; x.beginPath(); x.arc(cx + s * k, cy + s * 0.17, s * 0.115, 0, 7); x.stroke(); }
    x.fillStyle = liv.accent; x.fillRect(cx - s * 0.9, cy + s * 0.05, s * 1.75, s * 0.018);
  }
}
