// NaN / Inf / black-frame check of every tier and look: node nan.mjs
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }); let bad = 0, runs = 0;
for (const q of ['low', 'medium', 'high', 'ultra']) for (const look of ['day', 'sunset', 'night', 'space']) for (const extra of ['&s=640&fx=explode,boost', '&s=3240&fx=shield,wall', '&s=3900&fx=emp,drift3']) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const err = []; p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => { if (/Shader Error|INVALID/.test(m.text())) err.push(m.text().slice(0, 200)); });
  await p.goto(`http://localhost:5341/src/render/preview.html?look=${look}&q=${q}${extra}`); await p.waitForFunction('window.__ready', null, { timeout: 60000 });
  const r = await p.evaluate(() => { const e = window.__engine, r = e.renderer, w = e.rtHdr.width, h = e.rtHdr.height, a = new Uint16Array(w * h * 4), l = new Uint8Array(w * h * 4); let nan = 0, peak = 0, luma = 1e9;
    for (let k = 0; k < 6; k++) { window.__step(7); r.readRenderTargetPixels(e.rtHdr, 0, 0, w, h, a); for (let i = 0; i < a.length; i++) if (i % 4 < 3) { if ((a[i] & 0x7c00) === 0x7c00) nan++; else if (a[i] > peak && a[i] < 0x7c00) peak = a[i]; } r.readRenderTargetPixels(e.rtLdr, 0, 0, w, h, l); let s = 0; for (let i = 0; i < l.length; i += 4) s += l[i] + l[i + 1] + l[i + 2]; luma = Math.min(luma, s / (w * h * 3)); }
    return { nan, peak: window.THREE.DataUtils.fromHalfFloat(peak), luma: +luma.toFixed(1), gl: r.getContext().getError() }; });
  runs++; const fail = r.nan || r.gl || err.length || r.luma < 8; if (fail) bad++; if (fail || process.argv[2]) console.log(q, look, extra, JSON.stringify(r), err.slice(0, 2).join(' | ')); await p.close();
}
console.log(`${runs - bad}/${runs} clean`); await b.close();
