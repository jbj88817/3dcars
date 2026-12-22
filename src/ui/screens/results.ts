/** Race results, the championship between rounds, and the cup podium. */
import type { RaceResults, ResultRow } from '../../core/types';
import { Txt, countTo, esc, fmtDelta, fmtTime, kick, ordinal, tpl } from '../dom';
import { CHEV, STAR, medalName, medalSVG } from '../icons';
import { emblem, mapSVG, trackKm } from '../trackmap';
import { themeOf } from '../theme';
import { posterVars } from './tracks';
import { opened, type Unlock } from '../unlock';
import { rowColours } from '../colours';
import { store } from '../store';
import { DIFF, DIFFS, MODE_NAME, foot, medalTimes, trackName, type Ctx, type View } from '../view';

const finished = (t: number) => isFinite(t) && t > 0;
const RACE_MS = 4600; // the race order stays this long before it turns into the championship

export function resultsView(cx: Ctx): View {
  const { app, nav } = cx;
  const { el, r } = tpl(`<section class="scr results"><i class="scrim left wide"></i><i class="scrim bottom"></i>
<div class="rs-next" data-r="next"></div>
<div class="rs-head"><p class="rs-ev" data-r="ev"></p><h1 data-r="big"></h1></div>
<div class="rs-calls" data-r="calls"></div>
<div class="rs-cup" data-r="cup"></div>
<div class="rs-main" data-r="main"></div>
<div class="rs-act" data-r="act"></div>
${foot([['ok', 'Select', 'ok']])}</section>`);
  let cancel: (() => void)[] = [], timers: number[] = [], toCup: (() => void) | null = null, seen: RaceResults | null = null, news: Unlock[] = [];
  /** Where the player finished in the rounds driven so far, and the score between two friends. Both live as long as the page. */
  let season: number[] = [], score = [0, 0];
  const later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
  const button = (id: string, label: string, primary: boolean, ok: () => void) => {
    const { el: b } = tpl(`<div class="btn${primary ? '' : ' ghost'}" data-id="${id}"><span>${label}</span></div>`);
    return nav.bind(b, { ok });
  };
  const table = (res: RaceResults) => {
    const paint = rowColours(app, res.rows);
    const rows = [...res.rows].sort((a, b) => a.rank - b.rank), gp = !!res.gp, lead = rows[0]?.time ?? 0;
    r.main.innerHTML = `<div class="rt-h"><span></span><span></span><span>Driver</span><span>Time</span><span>Best lap</span>${gp ? '<span>Points</span><span>Total</span>' : ''}</div><div class="rt${gp ? ' gp' : ''}" style="--n:${rows.length}"></div>`;
    const box = r.main.querySelector<HTMLElement>('.rt')!;
    const fastest = Math.min(...rows.map((x) => (finished(x.bestLap) ? x.bestLap : Infinity)));
    const st = standings(rows), top = Math.max(1, st[0]?.total ?? 1), old = [...rows].sort((a, b) => b.total - b.points - (a.total - a.points));
    const made = rows.map((x, i) => {
      const move = res.gp && res.gp.round > 1 ? old.indexOf(x) - st.indexOf(x) : 0;
      const { el: e, r: q } = tpl(`<div class="rr${x.isPlayer ? ' me' : ''}" style="--i:${i};--y:${i}"><b class="num rr-p" data-r="p">${x.rank}</b><i style="background:${paint.get(x)}"></i><span class="rr-n">${esc(x.name)}${move ? `<em class="rr-mv" data-d="${move > 0 ? 'u' : 'd'}">${CHEV(move > 0 ? 'u' : 'd')}<b class="num">${Math.abs(move)}</b></em>` : ''}</span><span class="num rr-t">${!finished(x.time) ? 'Not finished' : i === 0 ? fmtTime(x.time) : fmtDelta(x.time - lead)}</span><span class="num rr-t${x.bestLap === fastest ? ' fast' : ''}">${fmtTime(x.bestLap)}</span>${gp ? `<b class="num" data-r="pt">+0</b><b class="num" data-r="tt">0</b><i class="rr-bar" style="--v:${(x.total / top).toFixed(3)}"></i>` : ''}</div>`);
      box.append(e);
      if (gp) {
        const pt = new Txt(q.pt, '+0'), tt = new Txt(q.tt, String(x.total - x.points));
        cancel.push(countTo(0, x.points, 420, 900 + i * 50, (v) => pt.set('+' + Math.round(v))));
        cancel.push(countTo(x.total - x.points, x.total, 520, 1500 + i * 50, (v) => tt.set(String(Math.round(v)))));
      }
      return { e, q, x };
    });
    if (gp) toCup = () => {
      // Race order becomes championship order.
      toCup = null;
      cancel.forEach((f) => f()); cancel = [];
      el.classList.add('stand');
      made.forEach((m) => { const at = st.indexOf(m.x); m.e.style.setProperty('--y', String(at)); m.q.p.textContent = String(at + 1); });
      const h = r.main.querySelector('.rt-h span:nth-child(3)'); if (h) h.textContent = 'Championship';
      cup(res, st);
    };
  };
  /** The state of the championship in one line. */
  const gapLine = (st: ResultRow[], me: ResultRow, over: boolean) => {
    const at = st.indexOf(me), other = st[at === 0 ? 1 : at - 1], d = other ? Math.abs(me.total - other.total) : 0, pts = `<b class="num">${d}</b> ${d === 1 ? 'point' : 'points'}`;
    if (!other) return '';
    if (at === 0) return over ? `Champion by ${pts}` : d ? `You lead ${esc(other.name)} by ${pts}` : `Level with ${esc(other.name)} at the top`;
    return d ? `${pts} behind ${at === 1 && !over ? 'the leader, ' : ''}${esc(other.name)}` : `Level on points with ${esc(other.name)}`;
  };
  const cup = (res: RaceResults, st: ResultRow[]) => {
    const g = res.gp!, me = st.find((x) => x.isPlayer) ?? st[0], at = st.indexOf(me), next = g.finished ? null : app.tracks[g.round];
    r.ev.textContent = g.finished ? `Final standings, ${DIFF[app.setup.difficulty].name} class` : `Standings after round ${g.round} of ${g.rounds}`;
    r.big.innerHTML = `<span class="rs-n">${at + 1}</span><sup>${ordinal(at + 1)}</sup>`; kick(r.big, 'swap');
    r.cup.innerHTML = `<p>${gapLine(st, me, g.finished)}</p><ol>${app.tracks.slice(0, g.rounds).map((t, i) => { const p = season[i]; return `<li class="${i < g.round ? 'done' : i === g.round ? 'next' : ''}" style="--i:${i}"><span>${trackName(t)}</span><b class="num">${p ? p + `<sup>${ordinal(p)}</sup>` : i < g.round ? '–' : ''}</b></li>`; }).join('')}</ol>`;
    const go = r.act.querySelector<HTMLElement>('[data-id=next] > span'); if (go) go.textContent = g.finished ? 'To the podium' : 'Next round';
    if (next) {
      r.next.setAttribute('style', posterVars(next));
      r.next.innerHTML = `${emblem(next.id)}<div class="nx-t"><p>Next, round ${g.round + 1} of ${g.rounds}</p><h2>${trackName(next).split(' ').join('<br>')}</h2><p>${next.subtitle}</p><p class="nx-f"><span><b class="num">${trackKm(next)}</b></span><span><b class="num">${next.laps}</b> laps</span></p></div><div class="nx-m">${mapSVG(next, 640, 560, 30)}</div>`;
      el.style.setProperty('--on-next', themeOf(next).onAccent); el.classList.add('ahead');
    }
  };
  const trial = (res: RaceResults, me: ResultRow) => {
    const def = cx.track(res.trackId), m = def && medalTimes(def, app.setup.difficulty);
    r.main.innerHTML = `<div class="tt-md">${medalSVG(res.medal)}<div><h2>${res.medal ? medalName(res.medal) + ' medal' : 'No medal this time'}</h2><p>${m && res.medal < 4 ? `${medalName(res.medal + 1)} needs <b class="num">${fmtTime(m[3 - res.medal])}</b>` : 'You beat the time set by the people who built it.'}</p></div></div>
<div class="tt-ls">${m ? [4, 3, 2, 1].map((l, i) => `<div class="tl${me.time <= m[4 - l] ? ' got' : ''}" style="--i:${i}">${medalSVG(l)}<span>${medalName(l)}</span><b class="num">${fmtTime(m[4 - l])}</b></div>`).join('') : ''}<div class="tl lap" style="--i:4"><span></span><span>Best lap this run</span><b class="num">${fmtTime(me.bestLap)}</b></div></div>`;
  };
  return {
    el,
    enter() {
      cancel.forEach((f) => f()); timers.forEach(clearTimeout); cancel = []; timers = []; toCup = null;
      el.classList.remove('stand', 'ahead'); r.cup.replaceChildren(); r.big.classList.remove('swap');
      const res = app.results;
      if (!res) { r.act.replaceChildren(button('menu', 'Main menu', true, () => { cx.select(); app.quit(); })); return r.act.firstElementChild as HTMLElement; }
      const def = cx.track(res.trackId), me = res.rows.find((x) => x.isPlayer) ?? res.rows[0], isTrial = res.mode === 'trial', versus = res.mode === 'versus';
      const first = [...res.rows].sort((a, b) => a.rank - b.rank).find((x) => x.isPlayer), fresh = res !== seen;
      if (fresh) {
        seen = res;
        if (res.gp) { if (res.gp.round === 1) season = []; season[res.gp.round - 1] = me?.rank ?? 0; }
        if (versus && first) score[/2$/.test(first.name) ? 1 : 0]++;
        // Named here by the race that earned it, unveiled once on the way out, and never brought up again.
        news = opened(app, app.save.stars - res.starsEarned, app.save.stars).filter((u) => store.news(`${u.kind}:${u.item.id}`));
        cx.unlocks.push(...news);
      }
      cx.theme(def);
      r.ev.textContent = `${trackName(def)}, ${res.gp ? `round ${res.gp.round} of ${res.gp.rounds}` : MODE_NAME[res.mode]}, ${DIFF[app.setup.difficulty].name} class`;
      if (isTrial) r.big.innerHTML = `<span class="num rs-time">${fmtTime(me?.time)}</span>`;
      else if (versus && first) r.big.innerHTML = `<span class="rs-dnf">${esc(first.name)} wins</span>`;
      else r.big.innerHTML = me && finished(me.time) ? `<span class="rs-n">${me.rank}</span><sup>${ordinal(me.rank)}</sup>` : '<span class="rs-dnf">Not finished</span>';
      el.classList.toggle('is-trial', isTrial); el.classList.toggle('is-vs', versus);
      const calls: string[] = [];
      if (versus && score[0] + score[1] > 1) calls.push(`<div class="cl"><span>Player 1</span><b class="num">${score[0]} : ${score[1]}</b><span>Player 2</span></div>`);
      if (res.newBestTotal && me) calls.push(`<div class="cl"><span>${cx.before.total ? 'New record' : 'First time set'}</span><b class="num">${fmtTime(me.time)}</b></div>`);
      if (res.newBestLap && me) calls.push(`<div class="cl"><span>${cx.before.lap ? 'Your fastest lap' : 'Best lap'}</span><b class="num">${fmtTime(me.bestLap)}</b></div>`);
      if (res.starsEarned > 0) calls.push(`<div class="cl st"><span>${res.starsEarned === 1 ? 'Star earned' : 'Stars earned'}</span><b>${STAR.repeat(Math.min(5, res.starsEarned))}</b></div>`);
      if (news.length) { const u = news.find((x) => x.kind === 'car') ?? news[news.length - 1], more = news.length - 1; calls.push(`<div class="cl new"><span>${u.kind === 'car' ? 'New car' : 'New paint'}</span><b>${esc(u.item.name)}${more ? ` and ${more} more` : ''}</b></div>`); }
      r.calls.innerHTML = calls.slice(-4).map((c, i) => c.replace('class="cl', `style="--i:${i}" class="cl`)).join('');
      if (isTrial && me) trial(res, me); else table(res);
      const bs: HTMLElement[] = [];
      const quit = () => { cx.select(); app.quit(); }, again = () => { cx.select(); app.restart(); };
      if (res.gp) {
        const over = res.gp.finished;
        bs.push(button('next', 'Standings', true, () => { if (toCup) { cx.select(); toCup(); } else if (over) cx.go('podium'); else { cx.select(); app.nextRound(); } }));
        if (!over) bs.push(button('restart', 'Restart Grand Prix', false, () => cx.leaveVia('Restart Grand Prix', false, again)), button('menu', 'Leave', false, () => cx.leaveVia('Main menu', false, quit)));
        later(RACE_MS, () => toCup?.());
      } else bs.push(button('restart', isTrial ? 'Another run' : versus ? 'Rematch' : 'Race again', true, () => cx.leaveVia(isTrial ? 'Another run' : 'Race again', true, again)), button('tracks', 'Change circuit', false, () => cx.leaveVia('Change circuit', true, () => { cx.toRace = true; cx.go('tracks'); })), button('menu', 'Main menu', false, () => cx.leaveVia('Main menu', true, quit)));
      r.act.replaceChildren(...bs);
      return bs[0];
    },
    leave() { cancel.forEach((f) => f()); timers.forEach(clearTimeout); cancel = []; timers = []; toCup = null; },
    back() { const b = r.act.lastElementChild as HTMLElement | null; if (b) nav.focus(b, true); },
  };
}

export const standings = (rows: ResultRow[]) => [...rows].sort((a, b) => b.total - a.total || a.rank - b.rank);

export function podiumView(cx: Ctx): View {
  const { app, nav } = cx;
  const { el, r } = tpl(`<section class="scr podium"><i class="scrim corner"></i><i class="scrim right"></i>
<p class="pd-ev" data-r="ev"></p>
<div class="pd-win" data-r="win"><i class="pd-m" data-r="cup"></i><div><p data-r="line"></p><h1 data-r="name"></h1></div></div>
<ol class="pd-list" data-r="list"></ol>
<div class="rs-act"><div class="btn" data-r="go"><span data-r="goT">Finish</span></div><div class="btn ghost" data-r="again"><span>New Grand Prix</span></div></div>
${foot([['ok', 'Select', 'ok']])}</section>`);
  const leave = () => cx.leaveVia('Main menu', false, () => { cx.select(); app.quit(); });
  nav.bind(r.go, { ok: leave });
  nav.bind(r.again, { ok: () => cx.leaveVia('New Grand Prix', true, () => { cx.toRace = true; app.setup = { ...app.setup, mode: 'gp' }; cx.go('mode'); }) });
  let cancel: (() => void)[] = [];
  return {
    el,
    enter() {
      const res = app.results;
      if (!res) return r.go;
      r.goT.textContent = cx.unlocks.length ? 'Collect your reward' : 'Finish';
      const paint = rowColours(app, res.rows), st = standings(res.rows), win = st[0], at = st.findIndex((x) => x.isPlayer), d = app.setup.difficulty;
      const faster = DIFFS[DIFFS.indexOf(d) + 1];
      r.ev.textContent = `Grand Prix, ${DIFF[d].name} class. ${at === 0 ? (faster ? `${DIFF[faster].name} is waiting.` : 'There is no faster one.') : at < 3 ? 'Gold goes to the winner.' : 'The top three take a cup.'}`;
      const mine = at === 0, big = win ? (/^(you)?$/i.test(win.name) ? 'Champion' : win.name) : '';
      const cup = at >= 0 && at < 3 ? 3 - at : 0, place = `You finished ${at + 1}${ordinal(at + 1)}`;
      r.cup.innerHTML = cup ? medalSVG(cup) : '';
      r.line.textContent = mine ? 'The Grand Prix is yours' : `Champion. ${cup ? `You take the ${cup === 2 ? 'silver' : 'bronze'} cup.` : at >= 0 ? `${place}.` : ''}`;
      r.name.textContent = big; r.name.classList.toggle('long', big.length > 12);
      cancel.forEach((f) => f()); cancel = [];
      r.list.replaceChildren(...st.map((x, i) => {
        const { el: e, r: q } = tpl(`<li class="${x.isPlayer ? 'me' : ''}" style="--i:${st.length - i}"><b class="num">${i + 1}</b><i style="background:${paint.get(x)}"></i><span>${esc(x.name)}</span><b class="num" data-r="t">0</b></li>`);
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
