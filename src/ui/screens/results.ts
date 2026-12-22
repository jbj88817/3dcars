/** Race results and the cup podium. */
import type { RaceResults, ResultRow } from '../../core/types';
import { Txt, countTo, esc, fmtDelta, fmtTime, kick, ordinal, tpl } from '../dom';
import { STAR, medalName, medalSVG } from '../icons';
import { DIFF, DIFFS, MODE_NAME, foot, medalTimes, trackName, type Ctx, type View } from '../view';

const finished = (t: number) => isFinite(t) && t > 0;

export function resultsView(cx: Ctx): View {
  const { app, nav } = cx;
  const { el, r } = tpl(`<section class="scr results"><i class="scrim left wide"></i><i class="scrim bottom"></i>
<div class="rs-head"><p class="rs-ev" data-r="ev"></p><h1 data-r="big"></h1></div>
<div class="rs-calls" data-r="calls"></div>
<div class="rs-main" data-r="main"></div>
<div class="rs-act" data-r="act"></div>
${foot([['ok', 'Select', 'ok']])}</section>`);
  let cancel: (() => void)[] = [], timers: number[] = [];
  const later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
  const button = (id: string, label: string, primary: boolean, ok: () => void) => {
    const { el: b } = tpl(`<div class="btn${primary ? '' : ' ghost'}" data-id="${id}"><span>${label}</span></div>`);
    return nav.bind(b, { ok });
  };
  const table = (res: RaceResults) => {
    const rows = [...res.rows].sort((a, b) => a.rank - b.rank), gp = !!res.gp, lead = rows[0]?.time ?? 0;
    r.main.innerHTML = `<div class="rt-h"><span></span><span></span><span>Driver</span><span>Time</span><span>Best lap</span>${gp ? '<span>Points</span><span>Total</span>' : ''}</div><div class="rt${gp ? ' gp' : ''}" style="--n:${rows.length}"></div>`;
    const box = r.main.querySelector<HTMLElement>('.rt')!;
    const fastest = Math.min(...rows.map((x) => (finished(x.bestLap) ? x.bestLap : Infinity)));
    const made = rows.map((x, i) => {
      const { el: e, r: q } = tpl(`<div class="rr${x.isPlayer ? ' me' : ''}" style="--i:${i};--y:${i}"><b class="num rr-p" data-r="p">${x.rank}</b><i style="background:${x.color}"></i><span class="rr-n">${esc(x.name)}</span><span class="num">${!finished(x.time) ? 'Not finished' : i === 0 ? fmtTime(x.time) : fmtDelta(x.time - lead)}</span><span class="num${x.bestLap === fastest ? ' fast' : ''}">${fmtTime(x.bestLap)}</span>${gp ? `<b class="num" data-r="pt">+0</b><b class="num" data-r="tt">0</b>` : ''}</div>`);
      box.append(e);
      if (gp) {
        const pt = new Txt(q.pt, '+0'), tt = new Txt(q.tt, String(x.total - x.points));
        cancel.push(countTo(0, x.points, 420, 900 + i * 50, (v) => pt.set('+' + Math.round(v))));
        cancel.push(countTo(x.total - x.points, x.total, 520, 1500 + i * 50, (v) => tt.set(String(Math.round(v)))));
      }
      return { e, q, x };
    });
    if (gp) later(3000, () => {
      // Race order becomes championship order.
      const st = standings(rows);
      el.classList.add('stand');
      r.big.dataset.sub = '';
      made.forEach((m) => { const at = st.indexOf(m.x); m.e.style.setProperty('--y', String(at)); m.q.p.textContent = String(at + 1); });
      const h = r.main.querySelector('.rt-h span:nth-child(3)'); if (h) h.textContent = `Standings after round ${res.gp!.round}`;
    });
  };
  const trial = (res: RaceResults, me: ResultRow) => {
    const def = cx.track(res.trackId), m = def && medalTimes(def, app.setup.difficulty);
    r.main.innerHTML = `<div class="tt-md">${medalSVG(res.medal)}<div><h2>${res.medal ? medalName(res.medal) + ' medal' : 'No medal this time'}</h2><p>${m && res.medal < 4 ? `${medalName(res.medal + 1)} needs <b class="num">${fmtTime(m[3 - res.medal])}</b>` : 'You beat the time set by the people who built it.'}</p></div></div>
<div class="tt-ls">${m ? [4, 3, 2, 1].map((l, i) => `<div class="tl${me.time <= m[4 - l] ? ' got' : ''}" style="--i:${i}">${medalSVG(l)}<span>${medalName(l)}</span><b class="num">${fmtTime(m[4 - l])}</b></div>`).join('') : ''}<div class="tl lap" style="--i:4"><span></span><span>Best lap this run</span><b class="num">${fmtTime(me.bestLap)}</b></div></div>`;
  };
  return {
    el,
    enter() {
      cancel.forEach((f) => f()); timers.forEach(clearTimeout); cancel = []; timers = [];
      el.classList.remove('stand');
      const res = app.results;
      if (!res) { r.act.replaceChildren(button('menu', 'Main menu', true, () => { cx.select(); app.quit(); })); return r.act.firstElementChild as HTMLElement; }
      const def = cx.track(res.trackId), me = res.rows.find((x) => x.isPlayer) ?? res.rows[0], isTrial = res.mode === 'trial';
      cx.theme(def);
      r.ev.textContent = `${trackName(def)}, ${res.gp ? `round ${res.gp.round} of ${res.gp.rounds}` : MODE_NAME[res.mode]}, ${DIFF[app.setup.difficulty].name} class`;
      if (isTrial) r.big.innerHTML = `<span class="num rs-time">${fmtTime(me?.time)}</span>`;
      else if (res.mode === 'versus' && me) r.big.innerHTML = `<span class="rs-dnf">${esc([...res.rows].sort((a, b) => a.rank - b.rank).find((x) => x.isPlayer)!.name)} wins</span>`;
      else r.big.innerHTML = me && finished(me.time) ? `<span class="rs-n">${me.rank}</span><sup>${ordinal(me.rank)}</sup>` : '<span class="rs-dnf">Not finished</span>';
      el.classList.toggle('is-trial', isTrial);
      const calls: string[] = [];
      if (res.newBestTotal && me) calls.push(`<div class="cl"><span>New record</span><b class="num">${fmtTime(me.time)}</b></div>`);
      if (res.newBestLap && me) calls.push(`<div class="cl"><span>Your fastest lap</span><b class="num">${fmtTime(me.bestLap)}</b></div>`);
      if (res.starsEarned > 0) calls.push(`<div class="cl st"><span>${res.starsEarned === 1 ? 'Star earned' : 'Stars earned'}</span><b>${STAR.repeat(Math.min(5, res.starsEarned))}</b></div>`);
      r.calls.innerHTML = calls.map((c, i) => c.replace('class="cl', `style="--i:${i}" class="cl`)).join('');
      if (isTrial && me) trial(res, me); else table(res);
      const bs: HTMLElement[] = [];
      const quit = () => { cx.select(); app.quit(); }, again = () => { cx.select(); app.restart(); };
      if (res.gp) {
        bs.push(res.gp.finished ? button('next', 'To the podium', true, () => cx.go('podium')) : button('next', 'Next round', true, () => { cx.select(); app.nextRound(); }));
        bs.push(button('restart', 'Race again', false, again), button('menu', 'Leave Grand Prix', false, quit));
      } else bs.push(button('restart', isTrial ? 'Another run' : 'Race again', true, again), button('tracks', 'Change circuit', false, () => { cx.toRace = true; cx.go('tracks'); }), button('menu', 'Main menu', false, quit));
      r.act.replaceChildren(...bs);
      return bs[0];
    },
    leave() { cancel.forEach((f) => f()); timers.forEach(clearTimeout); cancel = []; timers = []; },
    back() { const b = r.act.lastElementChild as HTMLElement | null; if (b) nav.focus(b, true); },
  };
}

export const standings = (rows: ResultRow[]) => [...rows].sort((a, b) => b.total - a.total || a.rank - b.rank);

export function podiumView(cx: Ctx): View {
  const { app, nav } = cx;
  const { el, r } = tpl(`<section class="scr podium"><i class="scrim corner"></i><i class="scrim right"></i>
<p class="pd-ev" data-r="ev"></p>
<div class="pd-win" data-r="win"></div>
<div class="pd-cup" data-r="cup"></div>
<ol class="pd-list" data-r="list"></ol>
<div class="rs-act"><div class="btn" data-r="go"><span>Finish</span></div><div class="btn ghost" data-r="again"><span>New Grand Prix</span></div></div>
${foot([['ok', 'Select', 'ok']])}</section>`);
  const leave = () => { cx.select(); app.quit(); };
  nav.bind(r.go, { ok: leave });
  nav.bind(r.again, { ok: () => { cx.toRace = true; app.setup = { ...app.setup, mode: 'gp' }; cx.go('mode'); } });
  let cancel: (() => void)[] = [];
  return {
    el,
    enter() {
      const res = app.results;
      if (!res) return r.go;
      const st = standings(res.rows), win = st[0], at = st.findIndex((x) => x.isPlayer), d = app.setup.difficulty;
      r.ev.textContent = `Grand Prix, ${DIFF[d].name} class`;
      const named = !!win && !(win.isPlayer && /^(you)?$/i.test(win.name)), big = named ? win.name : 'Champion';
      r.win.innerHTML = win ? `<span>${win.isPlayer ? 'The Grand Prix is yours' : 'Champion'}</span><h1 class="${big.length > 9 ? 'long' : ''}">${esc(big)}</h1>` : '';
      const cup = at >= 0 && at < 3 ? 3 - at : 0, nextD = DIFFS[DIFFS.indexOf(d) + 1];
      r.cup.innerHTML = `${medalSVG(cup)}<div><b>${cup ? ['', 'Bronze', 'Silver', 'Gold'][cup] + ' cup' : at >= 0 ? `You finished ${at + 1}${ordinal(at + 1)}` : ''}</b><span>${cup === 3 ? (nextD ? `${DIFF[nextD].name} class is waiting` : 'There is no faster class') : cup ? 'Gold goes to the winner' : 'The podium takes a top three finish'}</span></div>`;
      cancel.forEach((f) => f()); cancel = [];
      r.list.replaceChildren(...st.map((x, i) => {
        const { el: e, r: q } = tpl(`<li class="${x.isPlayer ? 'me' : ''}" style="--i:${st.length - i}"><b class="num">${i + 1}</b><i style="background:${x.color}"></i><span>${esc(x.name)}</span><b class="num" data-r="t">0</b></li>`);
        const t = new Txt(q.t, '0'); cancel.push(countTo(0, x.total, 700, 500 + (st.length - i) * 90, (v) => t.set(String(Math.round(v)))));
        return e;
      }));
      kick(r.win, 'on');
      return r.go;
    },
    leave() { cancel.forEach((f) => f()); cancel = []; },
    back() { leave(); },
  };
}
