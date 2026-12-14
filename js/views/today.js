// Danas — nedeljna traka, prstenovi (koraci, kalorije, voda), misije i XP, post, terapija, voda, masa, nedelja.
import * as S from '../store.js';
import * as C from '../calc.js';
import { icon, rings, bar, toast, confetti, sheet } from '../ui.js';
import { spark } from '../charts.js';
import { today, addDays, isoWd, monday, dLong, dShort, fmt, fmt1, DAYS, DAYS_SHORT, minutesNow, esc, cap, plural, parse } from '../util.js';
import { weightSheet } from './body.js';
import { addFoodSheet } from './food.js';
import { stepsSheet } from './steps.js';
import { toggleMed } from './meds.js';

const GLASS = 250;

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Laku noć' : h < 11 ? 'Dobro jutro' : h < 18 ? 'Dobar dan' : 'Dobro veče';
}
const ringsOf = d => {
  const steps = C.stepsOn(d) ?? 0, ft = C.foodTotals(d), water = C.waterOn(d);
  return { steps, goal: C.goalOn(d), kcal: ft.kcal, budget: C.kcalBudget(d), water, wGoal: C.goals().water || 2000 };
};
export const dur = ms => { const m = Math.max(0, Math.round(ms / 6e4)); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`; };
const clock = ms => new Date(ms).toLocaleTimeString('sr-RS', { hour: '2-digit', minute: '2-digit' });

export function render(app = {}) {
  const d = today();
  const p = C.profile();
  const r = ringsOf(d);
  const st = C.missionStreak(d);
  const bt = C.belt();
  const weighDay = p.weighDay || 1;
  const needWeigh = isoWd(d) === weighDay && !S.rec(d, 'w');
  const anim = app.enter ? ' anim' : '';
  let h = `<header class="hello">
    <div><div class="muted cap">${dLong(d)}</div><h1>${greeting()}${p.name ? ', ' + esc(p.name) : ''}</h1></div>
    <div class="chips">${st.n ? `<span class="chip flame" title="Dana zaredom sa bar 2 od 3 misije">${icon('flame')} ${st.n}</span>` : ''}<span class="chip belt" data-act="xp" title="${esc(bt.name)}"><i style="background:${bt.color}"></i>${bt.n <= 7 ? esc(bt.name.split(' ')[0]) : 'Crni'}</span></div>
  </header>`;

  h += weekStrip(d);

  if (needWeigh) h += `<button class="cta" data-act="weigh"><span class="cta-e">⚖️</span><span><b>${cap(DAYS[weighDay])} je — vreme za vagu!</b><small>Izmeri se posle buđenja, pre doručka, i upiši masu. +${C.XP.weigh} XP</small></span>${icon('right')}</button>`;

  const lu = localStorage.getItem('forma.levelup');
  if (lu) h += `<div class="card levelup"><div class="big-e">🚀</div><div><b>Novi nivo koraka!</b><p>Prošle nedelje si ispunio cilj ${C.LEVEL_UP_DAYS}+ dana. Novi dnevni cilj: <b>${fmt(+lu)} koraka</b>.</p></div><button class="icon-btn" data-act="lu-ok" aria-label="U redu">${icon('check')}</button></div>`;

  // prstenovi
  h += `<section class="card rings-card${anim}">
    ${rings([
      { v: r.steps / r.goal, color: 'var(--c-s)', label: `Koraci ${fmt(r.steps)} od ${fmt(r.goal)}` },
      { v: r.kcal / r.budget, color: 'var(--c-k)', label: `Kalorije ${fmt(r.kcal)} od ${fmt(r.budget)}` },
      { v: r.water / r.wGoal, color: 'var(--c-v)', label: `Voda ${fmt1(r.water / 1000)} od ${fmt1(r.wGoal / 1000)} l` },
    ], 148, 15, 4)}
    <div class="legend">
      <button class="leg" data-go="koraci"><i style="background:var(--c-s)"></i><span><small>Koraci</small><b>${fmt(r.steps)}</b><em>/ ${fmt(r.goal)}</em></span></button>
      <button class="leg" data-go="hrana"><i style="background:var(--c-k)"></i><span><small>Kalorije</small><b>${fmt(r.kcal)}</b><em>/ ${fmt(r.budget)} kcal</em></span></button>
      <div class="leg"><i style="background:var(--c-v)"></i><span><small>Voda</small><b>${fmt1(r.water / 1000)}</b><em>/ ${fmt1(r.wGoal / 1000)} l</em></span></div>
    </div>
  </section>`;

  h += missionsCard(d, st, bt, anim);

  h += `<div class="quick">
    <button data-act="food">${icon('food')}<span>Hrana</span></button>
    <button data-act="water+">${icon('drop')}<span>+ čaša vode</span></button>
    <button data-act="steps">${icon('steps')}<span>Koraci</span></button>
    <button data-act="weigh">${icon('scale')}<span>Masa</span></button>
  </div>`;

  if (C.fastCfg().on) h += fastCard();

  // terapija
  const due = C.dueOn(d);
  const done = due.filter(x => C.takenRec(d, x.med.id, x.slot)).length;
  const now = minutesNow();
  h += `<section class="card"><div class="card-h"><h2>${icon('pill')} Terapija danas</h2>${due.length ? `<span class="pill-count ${done === due.length ? 'ok' : ''}">${done}/${due.length}</span>` : ''}</div>`;
  if (!C.meds().length) h += `<p class="muted">Dodaj lekove i suplemente — podsetnik stiže u zadato vreme.</p><button class="btn soft" data-go="lekovi">${icon('plus')} Napravi plan terapije</button>`;
  else if (!due.length) h += `<p class="muted">Danas nema ništa po planu. 👍</p>`;
  else {
    h += '<ul class="checklist">';
    for (const x of due) {
      const rr = C.takenRec(d, x.med.id, x.slot);
      const late = !rr && now > x.min + 60;
      h += `<li class="${rr ? 'done' : late ? 'late' : ''}"><button class="chk" data-act="med" data-id="${x.med.id}" data-slot="${x.slot}" aria-pressed="${!!rr}" aria-label="${esc(x.med.name)} ${x.slot}">${icon('check')}</button>
        <div class="grow"><b>${esc(x.med.name)}</b><small>${esc(x.med.dose || '')}${x.med.food ? ' · ' + esc(x.med.food) : ''}</small></div>
        <span class="time">${rr ? '✓ ' + rr.at : late ? 'kasni · ' + x.slot : x.slot}</span></li>`;
    }
    h += '</ul>';
  }
  h += '</section>';

  // voda
  const glasses = Math.round(r.water / GLASS), gGoal = Math.ceil(r.wGoal / GLASS);
  h += `<section class="card"><div class="card-h"><h2>${icon('drop')} Voda</h2><span class="muted">${fmt1(r.water / 1000)} / ${fmt1(r.wGoal / 1000)} l</span></div>
    <div class="glasses">${Array.from({ length: Math.max(gGoal, glasses) }, (_, i) => `<i class="${i < glasses ? 'full' : ''}"></i>`).join('')}</div>
    <div class="row gap"><button class="btn ghost" data-act="water-" ${r.water ? '' : 'disabled'}>${icon('minus')} čaša</button><button class="btn soft grow" data-act="water+">${icon('plus')} čaša (250 ml)</button></div></section>`;

  // masa
  const ws = C.weights();
  const lw = ws[ws.length - 1];
  const nextW = (() => { let x = d; for (let i = 0; i < 8; i++) { if (isoWd(x) === weighDay && (x !== d || !S.rec(d, 'w'))) return x; x = addDays(x, 1); } return null; })();
  h += `<section class="card tap" data-go="masa"><div class="card-h"><h2>${icon('scale')} Masa</h2><span class="muted">sledeće merenje: ${nextW === d ? 'danas' : DAYS[isoWd(nextW)] + ' ' + dShort(nextW)}</span></div>`;
  if (lw) {
    const diff = ws.length > 1 ? lw.kg - ws[0].kg : null;
    h += `<div class="row between"><div><div class="num big">${fmt1(lw.kg)} <small>kg</small></div><div class="muted">${dShort(lw.d)}${diff != null ? ` · od početka <b class="${diff <= 0 ? 'good-t' : ''}">${fmt1(diff, true)} kg</b>` : ''}</div></div>${spark(ws.slice(-12).map(w => w.kg))}</div>`;
  } else h += `<p class="muted">Još nema merenja. Upiši prvu masu da počne grafikon.</p>`;
  h += '</section>';

  h += weekCard(d);

  // prošla nedelja (pon–sre)
  if (isoWd(d) <= 3) {
    const rp = C.weekReport(addDays(monday(d), -7));
    if (rp.sdays || rp.fdays || rp.w) {
      h += `<section class="card report"><div class="card-h"><h2>${icon('chart')} Prošla nedelja</h2><span class="muted">${dShort(rp.mon)}–${dShort(addDays(rp.mon, 6))}</span></div><div class="tiles">
        ${tile('👣', rp.avgSteps != null ? fmt(rp.avgSteps) : '–', 'prosek koraka', `cilj ${rp.hits}/7 dana`)}
        ${tile('⚖️', rp.w ? fmt1(rp.w.kg) : '–', 'kg', rp.w && rp.wPrev ? `${fmt1(rp.w.kg - rp.wPrev.kg, true)} kg` : '')}
        ${tile('🍽️', rp.avgKcal != null ? fmt(rp.avgKcal) : '–', 'kcal prosek', rp.fdays ? `${rp.fdays} ${plural(rp.fdays, 'dan', 'dana', 'dana')} upisano` : 'nema upisa')}
        ${tile('💊', rp.meds != null ? rp.meds + ' %' : '–', 'terapija', '')}
      </div></section>`;
    }
  }

  // trofeji
  const got = C.earned();
  const ids = Object.keys(got).sort((a, b) => (got[a] < got[b] ? 1 : -1));
  h += `<section class="card tap" data-go="koraci" data-scroll="trofeji"><div class="card-h"><h2>${icon('trophy')} Trofeji</h2><span class="muted">${ids.length} / ${C.BADGES.length}</span></div>
    <div class="badge-row">${ids.slice(0, 6).map(id => { const b = C.BADGES.find(x => x.id === id); return `<span class="bd" title="${esc(b.t)}">${b.e}</span>`; }).join('') || '<span class="muted">Prvi trofej stiže sa prvim koracima.</span>'}</div></section>`;
  return h;
}
const tile = (e, v, l, s) => `<div class="tile"><span class="te">${e}</span><b>${v}</b><small>${l}</small>${s ? `<em>${s}</em>` : ''}</div>`;

// ---------------------------------------------------------------- nedeljna traka (kao Apple Fitness)
function weekStrip(d) {
  const mon = monday(d);
  let h = '<nav class="weekstrip" aria-label="Ova nedelja">';
  for (let i = 0; i < 7; i++) {
    const x = addDays(mon, i), r = ringsOf(x), fut = x > d;
    const k = fut ? 0 : C.missionsDone(x);
    h += `<button class="wd${x === d ? ' now' : ''}${fut ? ' fut' : ''}" ${fut ? 'disabled' : `data-act="day" data-d="${x}"`} aria-label="${DAYS[isoWd(x)]} ${dShort(x)}">
      <span class="wd-n">${DAYS_SHORT[isoWd(x)].slice(0, 1).toUpperCase()}</span>
      ${rings(fut ? [{ v: 0, color: 'var(--c-s)', label: '' }, { v: 0, color: 'var(--c-k)', label: '' }, { v: 0, color: 'var(--c-v)', label: '' }]
        : [{ v: r.steps / r.goal, color: 'var(--c-s)', label: '' }, { v: r.kcal / r.budget, color: 'var(--c-k)', label: '' }, { v: r.water / r.wGoal, color: 'var(--c-v)', label: '' }], 38, 4.5, 1.5)}
      <span class="wd-d">${parse(x).getDate()}</span>${k === 3 ? '<span class="wd-star">⭐</span>' : ''}</button>`;
  }
  return h + '</nav>';
}

// ---------------------------------------------------------------- misije i XP
function missionsCard(d, st, bt, anim) {
  const ms = C.missions(d), k = ms.filter(x => x.ok).length;
  const xp = C.xpOf(d);
  const val = m => m.id === 'steps' ? `${fmt(m.val)} / ${fmt(m.goal)}` : m.id === 'water' ? `${fmt1(m.val / 1000)} / ${fmt1(m.goal / 1000)} l` : m.id === 'meds' ? `${m.val} / ${m.goal}` : `${m.val} / 3 obroka`;
  let h = `<section class="card missions${anim}"><div class="card-h"><h2>${icon('star')} Dnevne misije</h2><span class="xp-today">+${xp} XP</span></div><ul class="mlist">`;
  for (const m of ms) h += `<li class="${m.ok ? 'ok' : ''}" ${m.go ? `data-go="${m.go}"` : ''}><span class="me">${m.ok ? '✓' : m.e}</span><div class="grow"><div class="row between"><b>${m.t}</b><small>${val(m)}</small></div>${bar(m.v, m.ok ? 'var(--good)' : 'var(--accent)', 6)}</div></li>`;
  h += '</ul>';
  h += `<p class="m-note">${k === 3 ? '🎉 Sve tri misije — +' + C.XP.allThree + ' XP bonus!' : k === 2 ? 'Dan se računa u niz ✓ — još jedna za bonus.' : `Još ${2 - k} ${plural(2 - k, 'misija', 'misije', 'misija')} da se dan računa u niz.`}
    · 🃏 žolja ${st.jokerFree ? 'je slobodna ove nedelje' : 'je iskorišćena ove nedelje'}</p>`;
  h += `<button class="beltbar" data-act="xp"><span class="belt-dot" style="background:${bt.color}"></span><span class="grow"><span class="row between"><b>${esc(bt.name)}</b><small>${fmt(bt.xp)} / ${fmt(bt.hi)} XP</small></span>${bar(bt.v, 'linear-gradient(90deg,var(--c-s),var(--c-v))', 7)}</span></button>`;
  return h + '</section>';
}

function xpSheet() {
  const bt = C.belt(), st = C.missionStreak();
  sheet({
    title: 'XP, pojasevi i niz', cls: 'tall',
    body: `<div class="belt-hero"><span class="belt-big" style="background:${bt.color}"></span><div><b>${esc(bt.name)}</b><small>${fmt(bt.xp)} XP · do pojasa „${esc(bt.next)}" još ${fmt(bt.hi - bt.xp)} XP</small></div></div>
      ${bar(bt.v, 'linear-gradient(90deg,var(--c-s),var(--c-v))', 9)}
      <h3 class="sub">Kako se zarađuje XP</h3>
      <ul class="xp-rules">
        <li><span>Svaka ispunjena dnevna misija</span><b>+${C.XP.mission}</b></li>
        <li><span>Sve tri misije u danu (bonus)</span><b>+${C.XP.allThree}</b></li>
        <li><span>Merenje na dan merenja</span><b>+${C.XP.weigh}</b></li>
        <li><span>Noćni post duži od plana</span><b>+${C.XP.fast}</b></li>
        <li><span>Novi trofej</span><b>+${C.XP.badge}</b></li>
        <li><span>Novi nivo koraka</span><b>+${C.XP.level}</b></li>
      </ul>
      <h3 class="sub">Pojasevi</h3>
      <div class="belts">${C.BELTS.map((b, i) => `<div class="${i + 1 <= bt.n ? 'got' : ''}"><i style="background:${b.c}"></i><span>${b.t}</span><small>${fmt(100 * (i + 1) * i)} XP</small></div>`).join('')}</div>
      <h3 class="sub">Niz 🔥 i žolja 🃏</h3>
      <p class="lead">Niz su dani zaredom u kojima ispuniš <b>bar 2 od 3 misije</b>. Sada: <b>${st.n} ${plural(st.n, 'dan', 'dana', 'dana')}</b>.</p>
      <p class="hint">${icon('info')} Svake nedelje (pon–ned) imaš jednu žolju: jedan propušten dan ne prekida niz. Ove nedelje žolja ${st.jokerFree ? '<b>je još slobodna</b>' : '<b>je iskorišćena</b>'}.</p>`,
  });
}

// ---------------------------------------------------------------- post
function fastCard() {
  const f = C.fastState();
  let h = `<section class="card fast"><div class="card-h"><h2>${icon('clock')} Post ${f.plan}:${24 - f.plan}</h2><button class="btn ghost sm" data-act="fast-start">Počni sada</button></div>`;
  if (!f.start) return h + '<p class="muted">Tajmer kreće od poslednjeg upisanog obroka. Upiši obrok ili dodirni „Počni sada".</p></section>';
  const pct = Math.min(1, f.pct);
  h += `<div class="fast-row"><div class="ring1" style="width:112px;height:112px">${rings([{ v: pct, color: f.done ? 'var(--good)' : 'var(--c-w)', label: 'Post' }], 112, 11)}
    <div class="ring1-in"><b>${Math.floor(f.el / 36e5)}<small> h</small></b><small>${Math.round(f.pct * 100)} %</small></div></div>
    <div class="grow"><div class="num">${dur(f.el)}</div><small class="muted">od ${f.src === 'manual' ? 'početka posta' : 'poslednjeg obroka'} u ${clock(f.start)}${new Date(f.start).getDate() !== new Date().getDate() ? ' (juče)' : ''}</small>
    <p class="fast-end ${f.done ? 'good-t' : ''}">${f.done ? `✓ Post je gotov — možeš da jedeš (od ${clock(f.end)})` : `Sledeći obrok od <b>${clock(f.end)}</b> · još ${dur(f.end - Date.now())}`}</p></div></div>`;
  const hist = C.series(C.overnightFast, 7).filter(x => x.v != null);
  if (hist.length) h += `<div class="fast-hist">${hist.map(x => `<span class="${x.v >= f.plan ? 'ok' : ''}" title="${dShort(x.d)}"><b>${fmt1(x.v)}</b><small>${DAYS_SHORT[isoWd(x.d)]}</small></span>`).join('')}</div><p class="muted small">Noćni post (h) — zeleno kad je duži od plana.</p>`;
  return h + '</section>';
}

// ---------------------------------------------------------------- ova nedelja
function weekCard(d) {
  const mon = monday(d), r = C.weekReport(mon);
  const goalSum = Array.from({ length: 7 }, (_, i) => C.goalOn(addDays(mon, i))).reduce((a, b) => a + b, 0);
  const passed = isoWd(d);
  const pts = Array.from({ length: passed }, (_, i) => C.missionsDone(addDays(mon, i)));
  let h = `<section class="card week"><div class="card-h"><h2>${icon('cal')} Ova nedelja</h2><span class="muted">${dShort(mon)}–${dShort(addDays(mon, 6))}</span></div>
    <div class="row between"><div><div class="num big">${fmt(r.steps)}</div><small class="muted">koraka od ${fmt(goalSum)} za celu nedelju</small></div><div class="num">${Math.round((r.steps / goalSum) * 100)} %</div></div>
    ${bar(r.steps / goalSum, 'var(--c-s)', 8)}
    <div class="tiles four">
      ${tile('🎯', `${r.hits}/${passed}`, 'dana cilj koraka', '')}
      ${tile('⭐', `${pts.filter(x => x === 3).length}`, 'dana sve 3 misije', '')}
      ${tile('🍽️', r.avgKcal != null ? fmt(r.avgKcal) : '–', 'kcal prosek', '')}
      ${tile('💧', r.wdays ? fmt1(r.water / r.wdays / 1000) : '–', 'l vode prosek', '')}
    </div>`;
  const wl = r.w, wp = r.wPrev;
  if (wl && wp) h += `<p class="note">${icon('scale')} Masa ove nedelje: <b>${fmt1(wl.kg)} kg</b> (${fmt1(wl.kg - wp.kg, true)} kg od ${dShort(wp.d)})</p>`;
  return h + '</section>';
}

// ---------------------------------------------------------------- dan iz nedeljne trake
function daySheet(x) {
  const r = ringsOf(x), ms = C.missions(x), w = S.rec(x, 'w'), sl = C.sleepOn(x), hr = C.hrOn(x), m = C.medsDay(x);
  sheet({
    title: cap(dLong(x)),
    body: `<div class="day-top">${rings([{ v: r.steps / r.goal, color: 'var(--c-s)', label: '' }, { v: r.kcal / r.budget, color: 'var(--c-k)', label: '' }, { v: r.water / r.wGoal, color: 'var(--c-v)', label: '' }], 110, 11, 3)}
      <ul class="day-l"><li><i style="background:var(--c-s)"></i>Koraci <b>${fmt(r.steps)}</b> / ${fmt(r.goal)}</li><li><i style="background:var(--c-k)"></i>Kalorije <b>${fmt(r.kcal)}</b> / ${fmt(r.budget)}</li><li><i style="background:var(--c-v)"></i>Voda <b>${fmt1(r.water / 1000)}</b> / ${fmt1(r.wGoal / 1000)} l</li></ul></div>
      <div class="tiles">
        ${tile('⭐', `${ms.filter(y => y.ok).length}/3`, 'misije', `+${C.xpOf(x)} XP`)}
        ${tile('💊', m.due ? `${m.ok}/${m.due}` : '–', 'terapija', '')}
        ${tile('⚖️', w ? fmt1(w.kg) : '–', 'kg', '')}
        ${tile('😴', sl != null ? fmt1(sl) : '–', 'h sna', hr ? `puls ${hr}` : '')}
      </div>`,
  });
}

export function setWater(d, ml) {
  S.put(d, 'water', { ml: Math.max(0, ml) });
}
export const actions = {
  weigh: () => weightSheet(),
  food: () => addFoodSheet(today(), C.mealNow()),
  steps: () => stepsSheet(today()),
  'water+': () => {
    const d = today(), before = C.waterOn(d), goal = C.goals().water || 2000;
    setWater(d, before + GLASS);
    if (before < goal && before + GLASS >= goal) { confetti(); toast('💧 Cilj za vodu ispunjen!'); }
  },
  'water-': () => setWater(today(), C.waterOn(today()) - GLASS),
  med: el => toggleMed(today(), el.dataset.id, el.dataset.slot),
  'lu-ok': () => { localStorage.removeItem('forma.levelup'); S.commit('ui'); },
  day: el => daySheet(el.dataset.d),
  xp: () => xpSheet(),
  'fast-start': () => { S.setCfg('fast', { start: Date.now(), startU: Date.now() }); toast('⏱️ Post je počeo — tajmer teče od sada.'); },
};
