// Koraci — dnevni cilj, nivoi (5.000 → 15.000), nedeljna igra, grafikon, statistika, trofeji.
import * as S from '../store.js';
import * as C from '../calc.js';
import * as cloud from '../cloud.js';
import { icon, sheet, toast, ring, seg, confetti } from '../ui.js';
import { bars } from '../charts.js';
import { today, addDays, isoWd, monday, dShort, fmt, fmtKm, num, DAYS_SHORT, DAYS, esc, range as dRange, plural, dRel } from '../util.js';
import { healthSheet } from './settings.js';

let span = '7';
const SPANS = [['7', '7 dana'], ['30', '30 dana'], ['12n', '12 nedelja']];

export function render() {
  const d = today();
  const rec = S.rec(d, 'steps');
  const n = rec?.n ?? 0, goal = C.goalOn(d);
  const pct = n / goal;
  const lvl = C.levelOf(goal), next = C.nextLevel(goal);
  const km = C.kmOf(n, rec), kcal = C.stepKcal(n);
  let h = `<header class="page-h"><h1>Koraci</h1><button class="btn soft sm" data-act="manual">${icon('edit')} Upiši</button></header>`;

  h += `<section class="card hero-s">
    ${ring(pct, 'var(--c-s)', 172, 16, `<div class="num huge">${fmt(n)}</div><small>od ${fmt(goal)}</small><b class="pct">${Math.round(pct * 100)} %</b>`)}
    <div class="tiles three">
      <div class="tile"><small>razdaljina</small><b>${fmtKm(km)}</b><em>km</em></div>
      <div class="tile"><small>potrošeno</small><b>${fmt(kcal)}</b><em>kcal (procena)</em></div>
      <div class="tile"><small>${n >= goal ? 'cilj' : 'do cilja'}</small><b>${n >= goal ? '✓' : fmt(goal - n)}</b><em>${n >= goal ? 'ispunjen!' : `~${Math.max(1, Math.round((goal - n) / 100))} min hoda`}</em></div>
    </div>
    <p class="src">${rec ? (rec.src === 'health' ? `${icon('phone')} iz Apple Zdravlja · ažurirano ${new Date(rec.u).toLocaleTimeString('sr-RS', { hour: '2-digit', minute: '2-digit' })}` : `${icon('edit')} upisano ručno`) : 'Još nema koraka za danas.'}
      ${cloud.member() ? `<button class="link" data-act="refresh">${icon('refresh')} osveži</button>` : ''}</p>
  </section>`;

  const hasHealth = S.dayKeys().some(x => S.rec(x, 'steps')?.src === 'health');
  if (!hasHealth) h += `<button class="cta health" data-act="health"><span class="cta-e">❤️</span><span><b>Poveži Apple Zdravlje</b><small>Koraci stižu sami, preko prečice na iPhone-u (5 minuta podešavanja).</small></span>${icon('right')}</button>`;

  // nivo i nedeljna igra
  const mon = monday(d);
  const hits = C.weekHits(mon);
  const left = Math.max(0, C.LEVEL_UP_DAYS - hits);
  const daysLeft = 7 - isoWd(d) + (C.hit(d) ? 0 : 1);
  h += `<section class="card level"><div class="card-h"><h2>${icon('trophy')} Nivo ${lvl + 1} · ${C.LEVEL_NAMES[lvl]}</h2><span class="muted">cilj ${fmt(goal)}</span></div>
    <div class="ladder">${C.LEVELS.map((v, i) => `<div class="rung ${i < lvl ? 'past' : i === lvl ? 'now' : ''}" title="Nivo ${i + 1}: ${fmt(v)}"><i></i><small>${String(v / 1000).replace('.', ',')}k</small></div>`).join('')}</div>
    <div class="week-dots">${[1, 2, 3, 4, 5, 6, 7].map(i => {
      const x = addDays(mon, i - 1), ok = C.hit(x), fut = x > d;
      return `<div class="wd ${ok ? 'ok' : fut ? 'fut' : x === d ? 'now' : 'miss'}"><i>${ok ? icon('check') : x === d ? '•' : fut ? '' : '–'}</i><small>${DAYS_SHORT[i]}</small></div>`;
    }).join('')}</div>
    <p class="game">${C.goals().auto === false ? 'Automatsko napredovanje je isključeno (Podešavanja → Ciljevi).'
      : !next ? 'Najviši nivo! Ti si TR1FA legenda. 👑'
      : left === 0 ? `🔥 Ispunio si cilj ${hits} ${plural(hits, 'dan', 'dana', 'dana')} ove nedelje — od ponedeljka prelaziš na <b>${fmt(next)}</b> koraka!`
      : left > daysLeft ? `Ove nedelje: ${hits}/${C.LEVEL_UP_DAYS} — za novi nivo više nema dovoljno dana. Sledeće nedelje nova šansa! 💪`
      : `Ove nedelje: <b>${hits}/${C.LEVEL_UP_DAYS}</b> dana sa ispunjenim ciljem. Još <b>${left}</b> ${plural(left, 'dan', 'dana', 'dana')} → od ponedeljka nivo ${lvl + 2} (${fmt(next)}).`}</p>
  </section>`;

  // grafikon
  let data;
  if (span === '12n') {
    data = Array.from({ length: 12 }, (_, i) => {
      const m = addDays(mon, -7 * (11 - i));
      const vals = dRange(m, addDays(m, 6)).filter(x => x <= d).map(C.stepsOn).filter(v => v != null);
      return { d: m, v: vals.length ? vals.reduce((a, b) => a + b) / vals.length : null, goal: C.goalOn(addDays(m, 6) > d ? d : addDays(m, 6)), title: `nedelja od ${dShort(m)} (prosek)` };
    });
  } else {
    const nd = +span;
    data = dRange(addDays(d, -(nd - 1)), d).map(x => ({ d: x, v: C.stepsOn(x), goal: C.goalOn(x), today: x === d, title: `${DAYS[isoWd(x)]} ${dShort(x)}` }));
  }
  h += `<section class="card"><div class="card-h"><h2>${icon('chart')} Istorija</h2></div>${seg('span', SPANS, span)}
    ${bars(data, { labels: span === '7' ? 'wd' : 'auto', unit: 'koraka' })}
    <p class="legend-note"><i class="bar-key ok"></i> cilj ispunjen <i class="bar-key"></i> nije <i class="ln-key goal"></i> dnevni cilj</p></section>`;

  // statistika
  const all = S.dayKeys().filter(x => x <= d && C.stepsOn(x) != null);
  let total = 0, dist = 0, best = null, bestStreak = 0, run = 0, prev = null;
  for (const x of all) {
    const v = C.stepsOn(x), r = S.rec(x, 'steps');
    total += v; dist += C.kmOf(v, r);
    if (!best || v > best.v) best = { d: x, v };
    if (v >= C.goalOn(x)) { run = prev && addDays(prev, 1) === x ? run + 1 : 1; prev = x; bestStreak = Math.max(bestStreak, run); }
  }
  const wk = dRange(mon, d).reduce((a, x) => a + (C.stepsOn(x) || 0), 0);
  const m1 = d.slice(0, 8) + '01';
  const mo = dRange(m1, d).reduce((a, x) => a + (C.stepsOn(x) || 0), 0);
  h += `<section class="card"><div class="card-h"><h2>${icon('flame')} Statistika</h2></div><div class="tiles">
    <div class="tile"><small>niz dana</small><b>${C.streak(d)} 🔥</b><em>najduži: ${bestStreak}</em></div>
    <div class="tile"><small>ova nedelja</small><b>${fmt(wk)}</b><em>koraka</em></div>
    <div class="tile"><small>ovaj mesec</small><b>${fmt(mo)}</b><em>koraka</em></div>
    <div class="tile"><small>ukupno</small><b>${fmtKm(dist)} km</b><em>${fmt(total)} koraka</em></div>
    <div class="tile"><small>rekord</small><b>${best ? fmt(best.v) : '–'}</b><em>${best ? dRel(best.d) : ''}</em></div>
    <div class="tile"><small>prosek (30 d)</small><b>${fmt(avg(dRange(addDays(d, -29), d)))}</b><em>koraka dnevno</em></div>
  </div></section>`;

  // trofeji
  const got = C.earned();
  h += `<section class="card" id="trofeji"><div class="card-h"><h2>${icon('trophy')} Trofeji</h2><span class="muted">${Object.keys(got).length} / ${C.BADGES.length}</span></div><div class="badges">
    ${C.BADGES.map(b => `<div class="badge ${got[b.id] ? 'got' : ''}" title="${esc(b.d)}"><span class="be">${b.e}</span><b>${esc(b.t)}</b><small>${got[b.id] ? dShort(got[b.id]) : esc(b.d)}</small></div>`).join('')}
  </div></section>`;
  return h;
}
function avg(days) {
  const v = days.map(C.stepsOn).filter(x => x != null);
  return v.length ? v.reduce((a, b) => a + b) / v.length : null;
}

export function stepsSheet(date = today()) {
  const cur = S.rec(date, 'steps');
  sheet({
    title: 'Upiši korake',
    body: `<label class="fld"><span>Datum</span><input type="date" name="d" value="${date}" max="${today()}"></label>
      <label class="fld"><span>Broj koraka</span><input name="n" inputmode="numeric" placeholder="npr. 6500" value="${cur ? cur.n : ''}" class="big-input"></label>
      <p class="hint">${icon('info')} Najlakše je da koraci stižu sami iz Apple Zdravlja (Podešavanja → Apple Zdravlje). Ručni unos ima smisla kad prečica nije radila.</p>
      <button class="btn primary block" data-act="save">Sačuvaj</button>`,
    onAction(a, el, e, api) {
      if (a !== 'save') return;
      const n = num(api.$('[name=n]').value), d = api.$('[name=d]').value || date;
      if (n == null || n < 0 || n > 200000) return toast('Upiši broj koraka');
      const goal = C.goalOn(d), was = C.stepsOn(d) ?? 0;
      S.put(d, 'steps', { n: Math.round(n), src: 'ruka' });
      api.close();
      if (was < goal && n >= goal) { confetti(); toast(`🎉 Cilj ispunjen: ${fmt(n)} koraka!`); } else toast('Sačuvano');
    },
  });
}

export const actions = {
  manual: () => stepsSheet(),
  health: () => healthSheet(),
  refresh: async () => { toast('Osvežavam…', 1200); await cloud.sync(); },
  seg: el => { span = el.dataset.v; S.commit('ui'); },
};
export function after(root, app) {
  if (app.params.scroll === 'trofeji') { app.params.scroll = null; root.querySelector('#trofeji')?.scrollIntoView({ behavior: 'smooth' }); }
}
