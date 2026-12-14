// Masa — merenje svakog ponedeljka, grafikon sa trendom i ciljem, BMI, prognoza, struk, pritisak.
import * as S from '../store.js';
import * as C from '../calc.js';
import { icon, sheet, toast, confirmBox, seg, confetti } from '../ui.js';
import { line } from '../charts.js';
import { today, addDays, isoWd, dShort, dYear, fmt1, num, DAYS, cap, esc, uid, nowHM } from '../util.js';

let range = '6m';
const RANGES = [['3m', '3 m'], ['6m', '6 m'], ['1g', '1 god'], ['sve', 'Sve']];
const DAYS_BACK = { '3m': 92, '6m': 183, '1g': 366, sve: 1e5 };

export function bpClass(s, d) {
  const lv = (s >= 180 || d >= 110) ? 5 : (s >= 160 || d >= 100) ? 4 : (s >= 140 || d >= 90) ? 3 : (s >= 130 || d >= 85) ? 2 : (s >= 120 || d >= 80) ? 1 : 0;
  return [
    { t: 'Optimalan', c: 'good', e: '✓' }, { t: 'Normalan', c: 'good', e: '✓' }, { t: 'Visoko normalan', c: 'warn', e: '!' },
    { t: 'Povišen — 1. stepen', c: 'bad', e: '!' }, { t: 'Povišen — 2. stepen', c: 'bad', e: '!!' }, { t: 'Povišen — 3. stepen', c: 'bad', e: '!!' },
  ][lv];
}
export function bpList() {
  const out = [];
  for (const d of S.dayKeys()) for (const [k, v] of Object.entries(S.day(d))) if (k.startsWith('bp:') && v && !v.del) out.push({ key: k, d, ...v });
  return out.sort((a, b) => (a.d + (a.t || '') < b.d + (b.t || '') ? 1 : -1));
}

export function render(app) {
  const p = C.profile();
  const ws = C.weights();
  const lw = ws[ws.length - 1], first = ws[0];
  const wd = p.weighDay || 1;
  const d = today();
  let h = `<header class="page-h"><h1>Masa</h1><button class="btn primary sm" data-act="add">${icon('plus')} Upiši</button></header>`;
  if (!lw) {
    h += `<section class="card empty"><div class="big-e">⚖️</div><h2>Prvo merenje</h2><p class="muted">Meri se svakog dana merenja (${DAYS[wd]}), ujutru posle buđenja i toaleta, pre doručka, u istoj odeći — tako su rezultati uporedivi.</p><button class="btn primary" data-act="add">${icon('plus')} Upiši masu</button></section>`;
    return h + bpSection();
  }
  const bmi = C.bmi(lw.kg, p.height), bc = C.bmiClass(bmi);
  const diff = lw.kg - first.kg;
  const toGoal = p.goal ? lw.kg - p.goal : null;
  const pr = C.projection(ws, p.goal);
  if (isoWd(d) === wd && !S.rec(d, 'w')) h += `<button class="cta" data-act="add"><span class="cta-e">⚖️</span><span><b>${cap(DAYS[wd])} je — vreme za vagu!</b><small>Upiši današnju masu.</small></span>${icon('right')}</button>`;
  h += `<section class="card hero-w">
    <div class="row between top"><div><div class="muted">${cap(DAYS[isoWd(lw.d)])}, ${dShort(lw.d)}</div><div class="num huge">${fmt1(lw.kg)}<small> kg</small></div></div>
    ${bc ? `<div class="bmi ${bc.c}"><b>BMI ${fmt1(bmi)}</b><small>${bc.t}</small></div>` : ''}</div>
    <div class="tiles three">
      <div class="tile"><small>od početka</small><b class="${diff < 0 ? 'good-t' : diff > 0 ? 'bad-t' : ''}">${fmt1(diff, true)} kg</b><em>${dShort(first.d)}: ${fmt1(first.kg)}</em></div>
      <div class="tile"><small>do cilja</small><b>${toGoal == null ? '–' : toGoal <= 0 ? '🎉 0' : fmt1(toGoal) + ' kg'}</b><em>${p.goal ? 'cilj ' + fmt1(p.goal) + ' kg' : 'cilj nije zadat'}</em></div>
      <div class="tile"><small>tempo</small><b>${pr && pr.perWeek != null ? fmt1(pr.perWeek, true) : '–'}</b><em>kg nedeljno</em></div>
    </div>
    ${p.goal ? progressToGoal(first.kg, lw.kg, p.goal) : ''}
    ${pr && pr.date ? `<p class="note">${icon('zap')} Ovim tempom cilj stiže oko <b>${dYear(pr.date)}</b></p>` : pr && pr.reached ? `<p class="note">🎉 Cilj je dostignut!</p>` : ''}
  </section>`;

  const from = addDays(d, -DAYS_BACK[range]);
  const view = ws.filter(w => w.d >= from);
  const tr = C.trend(ws).slice(ws.length - view.length);
  h += `<section class="card"><div class="card-h"><h2>${icon('chart')} Kretanje mase</h2></div>${seg('range', RANGES, range)}
    ${line(view.map(w => ({ d: w.d, v: w.kg })), { trend: tr, goal: p.goal || null, goalLabel: p.goal ? `cilj ${fmt1(p.goal)}` : '', unit: 'kg', color: 'var(--c-w)' })}
    <p class="legend-note"><i class="ln-key"></i> merenja <i class="ln-key trend"></i> trend (prosek) ${p.goal ? '<i class="ln-key goal"></i> cilj' : ''}</p></section>`;

  // istorija
  h += `<section class="card"><div class="card-h"><h2>${icon('cal')} Merenja</h2><span class="muted">${ws.length}</span></div><ul class="list">`;
  const rev = [...ws].reverse().slice(0, 30);
  rev.forEach((w, i) => {
    const prev = rev[i + 1];
    const dd = prev ? w.kg - prev.kg : null;
    const good = dd == null ? '' : (p.goal && p.goal > first.kg ? dd > 0 : dd < 0) ? 'good-t' : dd === 0 ? '' : 'bad-t';
    h += `<li class="tap" data-act="edit" data-d="${w.d}"><div class="grow"><b>${cap(DAYS[isoWd(w.d)])}, ${dShort(w.d)}</b><small>${[w.waist ? `struk ${fmt1(w.waist)} cm` : '', w.fat ? `masti ${fmt1(w.fat)} %` : '', w.src === 'health' ? 'Apple Zdravlje' : '', w.note ? esc(w.note) : ''].filter(Boolean).join(' · ')}</small></div>
      <span class="num">${fmt1(w.kg)} kg</span><span class="delta ${good}">${dd == null ? '' : fmt1(dd, true)}</span></li>`;
  });
  h += '</ul></section>';

  const waist = ws.filter(w => w.waist);
  if (waist.length >= 2) {
    const a = waist[0], b = waist[waist.length - 1];
    h += `<section class="card"><div class="card-h"><h2>${icon('ruler')} Obim struka</h2><span class="muted">${fmt1(b.waist)} cm · ${fmt1(b.waist - a.waist, true)} cm od ${dShort(a.d)}</span></div>
      ${line(waist.map(w => ({ d: w.d, v: w.waist })), { unit: 'cm', color: 'var(--c-w)', h: 160 })}</section>`;
  }
  return h + bpSection();
}

function progressToGoal(start, cur, goal) {
  const total = start - goal;
  if (!total) return '';
  const v = Math.max(0, Math.min(1, (start - cur) / total));
  return `<div class="goalbar"><div class="pbar"><i style="width:${(v * 100).toFixed(1)}%;background:var(--c-w)"></i></div><small>${Math.round(v * 100)} % puta do cilja</small></div>`;
}

function bpSection() {
  const list = bpList();
  let h = `<section class="card"><div class="card-h"><h2>${icon('heart')} Pritisak i puls</h2><button class="btn soft sm" data-act="bp">${icon('plus')} Upiši</button></div>`;
  if (!list.length) return h + '<p class="muted">Opciono: upiši pritisak kad ga meriš — vidiš kategoriju i istoriju.</p></section>';
  const l = list[0], c = bpClass(l.sys, l.dia);
  h += `<div class="row between"><div><div class="num big">${l.sys}/${l.dia}<small> mmHg</small></div><div class="muted">${dShort(l.d)} ${l.t || ''}${l.pulse ? ` · puls ${l.pulse}` : ''}</div></div><span class="status ${c.c}">${c.e} ${c.t}</span></div><ul class="list">`;
  for (const x of list.slice(1, 6)) { const cc = bpClass(x.sys, x.dia); h += `<li class="tap" data-act="bp-edit" data-d="${x.d}" data-k="${x.key}"><div class="grow"><b>${x.sys}/${x.dia}</b><small>${dShort(x.d)} ${x.t || ''}${x.pulse ? ' · puls ' + x.pulse : ''}</small></div><span class="status ${cc.c} sm">${cc.e} ${cc.t}</span></li>`; }
  return h + '</ul></section>';
}

// ---------------------------------------------------------------- unos mase
export function weightSheet(date = today()) {
  const orig = date;
  const cur = S.rec(date, 'w');
  const last = C.lastWeight();
  const wd = C.profile().weighDay || 1;
  let kg = cur?.kg ?? last?.kg ?? 80;
  const body = () => `
    <label class="fld"><span>Datum</span><input type="date" name="d" value="${date}" max="${today()}"></label>
    ${isoWd(date) !== wd ? `<p class="hint">${icon('info')} Dan merenja je ${DAYS[wd]} — možeš upisati i danas, grafikon prikazuje sva merenja.</p>` : ''}
    <div class="stepper big">
      <button type="button" class="icon-btn" data-act="kg-" aria-label="Manje">${icon('minus')}</button>
      <label class="stepper-v"><input name="kg" inputmode="decimal" value="${fmt1(kg)}" aria-label="Masa u kg"><span>kg</span></label>
      <button type="button" class="icon-btn" data-act="kg+" aria-label="Više">${icon('plus')}</button>
    </div>
    ${last && !cur ? `<p class="muted center">Prošli put: ${fmt1(last.kg)} kg (${dShort(last.d)})</p>` : ''}
    <div class="grid2">
      <label class="fld"><span>Obim struka (cm)</span><input name="waist" inputmode="decimal" placeholder="opciono" value="${cur?.waist ? fmt1(cur.waist) : ''}"></label>
      <label class="fld"><span>Masti (%)</span><input name="fat" inputmode="decimal" placeholder="opciono" value="${cur?.fat ? fmt1(cur.fat) : ''}"></label>
    </div>
    <label class="fld"><span>Napomena</span><input name="note" placeholder="opciono" value="${esc(cur?.note || '')}"></label>
    <div class="row gap">${cur ? `<button class="btn ghost danger-t" data-act="del">${icon('trash')}</button>` : ''}<button class="btn primary grow" data-act="save">Sačuvaj</button></div>`;
  const s = sheet({
    title: cur ? 'Izmeni merenje' : 'Upiši masu', body: body(),
    onAction(a, el, e, api) {
      const inp = api.$('[name=kg]');
      if (a === 'kg-' || a === 'kg+') { kg = Math.round(((num(inp.value) ?? kg) + (a === 'kg+' ? 0.1 : -0.1)) * 10) / 10; inp.value = fmt1(kg); return; }
      if (a === 'del') return confirmBox('Obrisati ovo merenje?').then(ok => { if (ok) { S.remove(orig, 'w'); api.close(); toast('Merenje obrisano'); } });
      if (a === 'save') {
        const v = num(inp.value), d = api.$('[name=d]').value || date;
        if (!v || v < 25 || v > 400) return toast('Upiši masu u kilogramima, npr. 92,4');
        const before = C.earned();
        if (cur && d !== orig) S.remove(orig, 'w', { silent: true });
        S.put(d, 'w', { kg: Math.round(v * 10) / 10, waist: num(api.$('[name=waist]').value) || null, fat: num(api.$('[name=fat]').value) || null, note: api.$('[name=note]').value.trim() || null, src: 'ruka' });
        api.close();
        const prev = C.weights().filter(w => w.d < d).pop();
        const after = C.earned();
        const fresh = Object.keys(after).filter(k => !before[k]);
        if (fresh.length) confetti();
        toast(prev ? `Sačuvano: ${fmt1(v)} kg (${fmt1(v - prev.kg, true)} kg od ${dShort(prev.d)})` : `Sačuvano: ${fmt1(v)} kg`);
      }
    },
    onInput(t, e, api) {
      if (t.name === 'd' && t.value && t.value !== date) { const v = api.$('[name=kg]').value; date = t.value; api.set(body()); api.$('[name=kg]').value = v; }
    },
  });
  return s;
}

export function bpSheet(date = today(), key = null) {
  const cur = key ? S.rec(date, key) : null;
  sheet({
    title: cur ? 'Izmeni pritisak' : 'Pritisak i puls',
    body: `<div class="grid3">
      <label class="fld"><span>Gornji</span><input name="sys" inputmode="numeric" placeholder="120" value="${cur?.sys || ''}"></label>
      <label class="fld"><span>Donji</span><input name="dia" inputmode="numeric" placeholder="80" value="${cur?.dia || ''}"></label>
      <label class="fld"><span>Puls</span><input name="pulse" inputmode="numeric" placeholder="opciono" value="${cur?.pulse || ''}"></label></div>
      <div class="grid2"><label class="fld"><span>Datum</span><input type="date" name="d" value="${date}" max="${today()}"></label><label class="fld"><span>Vreme</span><input type="time" name="t" value="${cur?.t || nowHM()}"></label></div>
      <p class="hint">${icon('info')} Meri sedeći, posle 5 minuta mirovanja. Kategorije po evropskim smernicama (ESH) — informativno, ne zamenjuje lekara.</p>
      <div class="row gap">${cur ? `<button class="btn ghost danger-t" data-act="del">${icon('trash')}</button>` : ''}<button class="btn primary grow" data-act="save">Sačuvaj</button></div>`,
    onAction(a, el, e, api) {
      if (a === 'del') { S.remove(date, key); api.close(); return; }
      if (a !== 'save') return;
      const sys = num(api.$('[name=sys]').value), dia = num(api.$('[name=dia]').value), pulse = num(api.$('[name=pulse]').value);
      if (!sys || !dia || sys < 60 || sys > 260 || dia < 30 || dia > 160) return toast('Upiši gornji i donji pritisak, npr. 125 i 82');
      const d = api.$('[name=d]').value || date;
      if (key && d !== date) S.remove(date, key, { silent: true });
      S.put(d, key && d === date ? key : 'bp:' + uid(), { sys: Math.round(sys), dia: Math.round(dia), pulse: pulse ? Math.round(pulse) : null, t: api.$('[name=t]').value || null });
      api.close();
      const c = bpClass(sys, dia);
      toast(`${Math.round(sys)}/${Math.round(dia)} — ${c.t}`);
    },
  });
}

export const actions = {
  add: () => weightSheet(),
  edit: el => weightSheet(el.dataset.d),
  bp: () => bpSheet(),
  'bp-edit': el => bpSheet(el.dataset.d, el.dataset.k),
  seg: el => { range = el.dataset.v; S.commit('ui'); },
};
export function after(root, app) {
  if (app.params.unos === '1') { app.params.unos = null; history.replaceState(null, '', '#/masa'); weightSheet(); }
}
