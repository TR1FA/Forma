// Danas — prstenovi (koraci, kalorije, voda), terapija, voda, masa, nedeljni izveštaj.
import * as S from '../store.js';
import * as C from '../calc.js';
import { icon, rings, bar, toast, confetti } from '../ui.js';
import { spark } from '../charts.js';
import { today, addDays, isoWd, monday, dLong, dShort, fmt, fmt1, DAYS, minutesNow, esc, cap, plural } from '../util.js';
import { weightSheet } from './body.js';
import { addFoodSheet } from './food.js';
import { stepsSheet } from './steps.js';
import { toggleMed } from './meds.js';

const GLASS = 250;

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Laku noć' : h < 11 ? 'Dobro jutro' : h < 18 ? 'Dobar dan' : 'Dobro veče';
}

export function render() {
  const d = today();
  const p = C.profile();
  const steps = C.stepsOn(d) ?? 0, goal = C.goalOn(d);
  const ft = C.foodTotals(d), budget = C.kcalBudget(d);
  const water = C.waterOn(d), wGoal = C.goals().water || 2000;
  const streak = C.streak(d);
  const lvl = C.levelOf(goal);
  const weighDay = p.weighDay || 1;
  const needWeigh = isoWd(d) === weighDay && !S.rec(d, 'w');
  let h = `<header class="hello">
    <div><div class="muted cap">${dLong(d)}</div><h1>${greeting()}${p.name ? ', ' + esc(p.name) : ''}</h1></div>
    <div class="chips">${streak ? `<span class="chip flame" title="Dana zaredom sa ispunjenim ciljem">${icon('flame')} ${streak}</span>` : ''}<span class="chip lvl" data-go="koraci">Nivo ${lvl + 1}</span></div>
  </header>`;

  if (needWeigh) h += `<button class="cta" data-act="weigh"><span class="cta-e">⚖️</span><span><b>${cap(DAYS[weighDay])} je — vreme za vagu!</b><small>Izmeri se posle buđenja, pre doručka, i upiši masu.</small></span>${icon('right')}</button>`;

  const lu = localStorage.getItem('forma.levelup');
  if (lu) h += `<div class="card levelup"><div class="big-e">🚀</div><div><b>Novi nivo!</b><p>Prošle nedelje si ispunio cilj ${C.LEVEL_UP_DAYS}+ dana. Novi dnevni cilj: <b>${fmt(+lu)} koraka</b>.</p></div><button class="icon-btn" data-act="lu-ok" aria-label="U redu">${icon('check')}</button></div>`;

  // prstenovi
  h += `<section class="card rings-card">
    ${rings([
      { v: steps / goal, color: 'var(--c-s)', label: `Koraci ${fmt(steps)} od ${fmt(goal)}` },
      { v: ft.kcal / budget, color: 'var(--c-k)', label: `Kalorije ${fmt(ft.kcal)} od ${fmt(budget)}` },
      { v: water / wGoal, color: 'var(--c-v)', label: `Voda ${fmt1(water / 1000)} od ${fmt1(wGoal / 1000)} l` },
    ], 148, 15, 4)}
    <div class="legend">
      <button class="leg" data-go="koraci"><i style="background:var(--c-s)"></i><span><small>Koraci</small><b>${fmt(steps)}</b><em>/ ${fmt(goal)}</em></span></button>
      <button class="leg" data-go="hrana"><i style="background:var(--c-k)"></i><span><small>Kalorije</small><b>${fmt(ft.kcal)}</b><em>/ ${fmt(budget)} kcal</em></span></button>
      <div class="leg"><i style="background:var(--c-v)"></i><span><small>Voda</small><b>${fmt1(water / 1000)}</b><em>/ ${fmt1(wGoal / 1000)} l</em></span></div>
    </div>
  </section>`;

  h += `<div class="quick">
    <button data-act="food">${icon('food')}<span>Hrana</span></button>
    <button data-act="water+">${icon('drop')}<span>+ čaša vode</span></button>
    <button data-act="steps">${icon('steps')}<span>Koraci</span></button>
    <button data-act="weigh">${icon('scale')}<span>Masa</span></button>
  </div>`;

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
      const r = C.takenRec(d, x.med.id, x.slot);
      const late = !r && now > x.min + 60;
      h += `<li class="${r ? 'done' : late ? 'late' : ''}"><button class="chk" data-act="med" data-id="${x.med.id}" data-slot="${x.slot}" aria-pressed="${!!r}" aria-label="${esc(x.med.name)} ${x.slot}">${icon('check')}</button>
        <div class="grow"><b>${esc(x.med.name)}</b><small>${esc(x.med.dose || '')}${x.med.food ? ' · ' + esc(x.med.food) : ''}</small></div>
        <span class="time">${r ? '✓ ' + r.at : late ? 'kasni · ' + x.slot : x.slot}</span></li>`;
    }
    h += '</ul>';
  }
  h += '</section>';

  // voda
  const glasses = Math.round(water / GLASS), gGoal = Math.ceil(wGoal / GLASS);
  h += `<section class="card"><div class="card-h"><h2>${icon('drop')} Voda</h2><span class="muted">${fmt1(water / 1000)} / ${fmt1(wGoal / 1000)} l</span></div>
    <div class="glasses">${Array.from({ length: Math.max(gGoal, glasses) }, (_, i) => `<i class="${i < glasses ? 'full' : ''}"></i>`).join('')}</div>
    <div class="row gap"><button class="btn ghost" data-act="water-" ${water ? '' : 'disabled'}>${icon('minus')} čaša</button><button class="btn soft grow" data-act="water+">${icon('plus')} čaša (250 ml)</button></div></section>`;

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

  // nedeljni izveštaj (pon–sre)
  if (isoWd(d) <= 3) {
    const r = C.weekReport(addDays(monday(d), -7));
    if (r.sdays || r.fdays || r.w) {
      h += `<section class="card report"><div class="card-h"><h2>${icon('chart')} Prošla nedelja</h2><span class="muted">${dShort(r.mon)}–${dShort(addDays(r.mon, 6))}</span></div><div class="tiles">
        ${tile('👣', r.avgSteps != null ? fmt(r.avgSteps) : '–', 'prosek koraka', `cilj ${r.hits}/7 dana`)}
        ${tile('⚖️', r.w ? fmt1(r.w.kg) : '–', 'kg', r.w && r.wPrev ? `${fmt1(r.w.kg - r.wPrev.kg, true)} kg` : '')}
        ${tile('🍽️', r.avgKcal != null ? fmt(r.avgKcal) : '–', 'kcal prosek', r.fdays ? `${r.fdays} ${plural(r.fdays, 'dan', 'dana', 'dana')} upisano` : 'nema upisa')}
        ${tile('💊', r.meds != null ? r.meds + ' %' : '–', 'terapija', '')}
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
};
