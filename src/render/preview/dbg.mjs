import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } }); p.on('pageerror', (e) => console.log('PAGEERROR', e.message)); p.on('console', (m) => { if (m.type() !== 'log') console.log(m.text().slice(0, 500)); });
await p.goto(`http://localhost:5341/src/render/preview.html?${process.argv[2]}`); await p.waitForFunction('window.__ready', null, { timeout: 60000 });
console.log(JSON.stringify(await p.evaluate(process.argv[3]))); await b.close();
