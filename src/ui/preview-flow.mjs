/** Drives every menu by keyboard, then by mouse, against the harness (preview.vite.ts must be running): node src/ui/preview-flow.mjs */
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
let bad = 0, fails = 0;
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { bad++; console.log('console', m.type(), m.text()); } });
p.on('pageerror', (e) => { bad++; console.log('pageerror', e.message); });
const st = () => p.evaluate(() => ({ s: agp.app.screen, f: document.querySelector('.scr.in .f, .scr.in.f')?.className ?? null, log: agp.log.map((l) => Array.isArray(l) ? l[0] : l.type ?? l.name ?? String(l)) }));
let seen = 0;
const step = async (what, keys, want, wait = 420) => {
  await p.evaluate(() => { agp.log.length = 0; }); seen = 0;
  for (const k of [].concat(keys)) { await p.keyboard.press(k); await p.waitForTimeout(190); }
  await p.waitForTimeout(wait);
  const x = await st(), ev = x.log.slice(seen).filter((e) => /^ui/.test(e)); seen = x.log.length;
  const ok = x.s === want; if (!ok) fails++;
  console.log(ok ? 'ok  ' : 'FAIL', what.padEnd(34), x.s.padEnd(9), (x.f ?? '-').slice(0, 26).padEnd(27), ev.join(' '));
};
await p.goto('http://localhost:5321/src/ui/preview.html');
await p.waitForFunction(() => window.agp?.app.screen === 'title', null, { timeout: 15000 });
await p.waitForTimeout(900);
await step('any key on title', 'k', 'menu');
await step('back to title', 'Escape', 'title');
await step('enter', 'Enter', 'menu');
await step('up at the top does nothing', 'ArrowUp', 'menu');
await step('menu > settings', ['ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter'], 'settings');
await step('change two values', ['ArrowRight', 'ArrowDown', 'ArrowLeft'], 'settings');
await step('cycle tabs', ['Tab', 'Tab', 'Tab', 'ArrowDown', 'ArrowDown', 'ArrowRight'], 'settings');
await step('up to tabs and across', ['ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowLeft', 'ArrowDown'], 'settings');
// give drifting another key: only the pressed key counts, Escape while waiting keeps the page open
await p.evaluate(() => { document.querySelectorAll('.se-tabs [data-id=ctl]')[0].click(); });
await step('key rows', Array(8).fill('ArrowDown'), 'settings');
await step('remap', ['Enter', 'KeyK'], 'settings');
await step('remap cancelled', ['Enter', 'Escape'], 'settings');
const bound = await p.evaluate(() => [agp.app.keys.get('drift')[0], document.querySelector('.hud .g-k[data-b=drift]')?.textContent ?? document.querySelector('.settings .rf.f .rf-k').textContent]); if (bound[0] !== 'KeyK') fails++; console.log('     drift is now', bound.join(' '));
await p.evaluate(() => agp.app.keys.reset());
await step('settings back', 'Escape', 'menu');
await step('menu > garage', ['ArrowUp', 'Enter'], 'garage');
await step('garage back', 'Escape', 'menu');
await step('menu > mode', ['ArrowUp', 'Enter'], 'mode');
await step('mode back', 'Escape', 'menu');
await step('mode again', 'Enter', 'mode');
// two players: the garage is walked through twice, and back again
const who = () => p.evaluate(() => document.querySelector('.garage .hd').textContent);
await step('versus > player 1', ['ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter'], 'garage'); console.log('    ', await who());
await step('ok > player 2', 'Enter', 'garage'); console.log('    ', await who());
await step('ok > circuits', 'Enter', 'tracks'); console.log('     p2', JSON.stringify(await p.evaluate(() => agp.app.setup.p2)));
await step('back > player 2', 'Escape', 'garage'); console.log('    ', await who());
await step('back > player 1', 'Escape', 'garage'); console.log('    ', await who());
await step('back > mode', 'Escape', 'mode');
await step('difficulty', ['ArrowDown', 'ArrowRight', 'ArrowLeft'], 'mode');
await step('grand prix > garage', ['ArrowUp', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'Enter'], 'garage');
await step('locked car denied', ['ArrowLeft', 'Enter'], 'garage');
await step('back to first, pick paint', ['ArrowRight', 'ArrowDown', 'ArrowRight', 'Enter'], 'tracks');
await step('tracks back', 'Escape', 'garage');
await step('garage ok', 'Enter', 'tracks');
await step('start (then loads)', 'Enter', 'loading', 100);
await step('back during loading', 'Escape', 'loading', 100);
await p.waitForFunction(() => agp.app.screen === 'race', null, { timeout: 9000 }); console.log('     race reached');
await step('pause', 'Escape', 'pause');
await step('pause back = resume', 'Escape', 'race');
await step('pause > photo', ['Escape', 'ArrowDown', 'ArrowDown', 'Enter'], 'photo');
await step('photo adjust, hide, show', ['ArrowRight', 'ArrowDown', 'ArrowRight', 'Tab', 'Tab'], 'photo');
await step('photo back', 'Escape', 'pause');
await step('pause > settings', ['ArrowDown', 'Enter'], 'settings');
await step('settings back to pause', 'Escape', 'pause');
await step('resume', 'Escape', 'race');
for (let i = 1; i <= 3; i++) {
  if (i === 3) await p.evaluate(() => { agp.app.save.stars = 20; }); // the last round opens a paint
  await p.evaluate(() => agp.speed(60));
  await p.waitForFunction(() => agp.app.screen === 'results', null, { timeout: 60000 }); await p.evaluate(() => agp.speed(1));
  console.log(`     results round ${i}, track`, await p.evaluate(() => agp.app.setup.trackId)); await p.waitForTimeout(1200);
  if (i === 1) await step('results: back offers to leave', ['Escape', 'ArrowLeft', 'ArrowLeft'], 'results');
  await step('results ok = standings', 'Enter', 'results');
  await step('standings ok', 'Enter', i < 3 ? 'loading' : 'podium', 60);
  if (i < 3) await p.waitForFunction(() => agp.app.screen === 'race', null, { timeout: 9000 });
}
await p.waitForTimeout(1200);
await step('podium finish > unveiling', 'Enter', 'garage');
await step('first press opens the curtain', 'Enter', 'garage', 900);
await step('try it > normal garage', 'Enter', 'garage'); console.log('    ', await who(), await p.evaluate(() => agp.app.setup.liveryId));
await step('drive this one', 'Enter', 'menu');
await step('quick race', ['ArrowUp', 'ArrowUp', 'ArrowUp', 'Enter'], 'loading', 60);
await p.waitForFunction(() => agp.app.screen === 'race', null, { timeout: 9000 });
await step('leave race asks', ['Escape', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter'], 'pause');
// mouse
await step('leave race for real', 'Enter', 'menu');
const click = async (sel, want, i = 0) => { await p.evaluate(() => { agp.log.length = 0; }); const n = 0; await p.locator(`.scr.in ${sel}`).nth(i).click({ timeout: 4000 }); await p.waitForTimeout(480); const x = await st(); const ok = x.s === want; if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', `click ${sel}[${i}]`.padEnd(34), x.s.padEnd(9), ''.padEnd(27), x.log.slice(n).filter((e) => /^ui/.test(e)).join(' ')); };
await click('.mi', 'mode', 1); await click('.md', 'garage', 1); await click('.gr-next', 'garage'); await click('.sw', 'garage', 2); await click('.sw', 'garage', 4); await click('.foot [data-act=back]', 'mode'); await click('.seg-b, .seg span', 'mode', 2).catch(() => console.log('no seg')); await click('.md', 'garage', 1); await click('.foot [data-act=ok]', 'tracks');
await click('.poster', 'loading', 2); await p.waitForFunction(() => agp.app.screen === 'race', null, { timeout: 9000 }); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
await click('.mi', 'settings', 3); await click('.se-tabs [data-id]', 'settings', 1); await click('.sr .ruler', 'settings', 1); console.log('music', await p.evaluate(() => agp.app.save.settings.music)); await click('.foot [data-act=back]', 'pause'); await click('.mi', 'photo', 2); await click('.pr-r', 'photo', 1); await click('.foot [data-act=back]', 'pause'); await click('.mi', 'loading', 1);
console.log({ bad, fails });
await b.close();
