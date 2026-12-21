import { App, fatal } from './app/app';
import { loadModules } from './app/modules';
import { readParams } from './app/params';

const canvas = document.getElementById('gl') as HTMLCanvasElement, root = document.getElementById('ui') as HTMLElement, params = readParams();

async function start() {
  const probe = document.createElement('canvas').getContext('webgl2');
  if (!probe) { fatal('AFTERGLOW GP needs WebGL 2.', 'Turn on hardware acceleration in your browser settings, or try a current version of Chrome, Edge, Firefox or Safari.'); return; }
  probe.getExtension('WEBGL_lose_context')?.loseContext();
  const app = new App(canvas, root, params, await loadModules(params.plain));
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fatal('The graphics driver restarted.', 'Reload to continue. Your progress is saved.'); });
  const ag = {
    get ready() { return app.ready; }, app, get race() { return app.race; }, get engine() { return app.engine; },
    advance: (s: number) => app.advance(s), freeze: (on: boolean) => { app.frozen = on; }, at: (s: number, v?: number) => app.at(s, v),
    stats: () => { const c = app.race?.cars[app.race.playerIndex]; return { ...app.stats(), cpuMs: +app.cpuMs.toFixed(2), screen: app.screen, s: c ? +c.s.toFixed(1) : 0, x: c ? +c.x.toFixed(2) : 0, kmh: c ? Math.round(c.speed * 3.6) : 0, lap: c?.lap ?? 0, rank: c?.rank ?? 0, time: app.race ? +app.race.time.toFixed(2) : 0 }; },
  };
  (window as unknown as { __ag: typeof ag }).__ag = ag;
  app.frozen = params.freeze;
  app.boot().catch((e) => { console.error(e); fatal('AFTERGLOW GP could not start.', e); });
}
start().catch((e) => { console.error(e); fatal('AFTERGLOW GP could not start.', e); });
