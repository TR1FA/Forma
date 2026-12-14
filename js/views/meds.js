// Lekovi i suplementi — plan (svaki dan / određeni dani / po potrebi), štikliranje, zalihe, istorija.
import * as S from '../store.js';
import * as C from '../calc.js';
import { icon, sheet, toast, confirmBox, seg, ring, confetti } from '../ui.js';
import { today, addDays, isoWd, dShort, DAYS_SHORT, DAYS, nowHM, minutesNow, esc, uid, num, plural, range, cap } from '../util.js';

const FOOD = ['', 'pre jela', 'uz obrok', 'posle jela', 'na prazan stomak', 'pre spavanja'];
const PRESETS = [['08:00', 'jutro'], ['14:00', 'podne'], ['20:00', 'veče'], ['22:00', 'pred spavanje']];

export function toggleMed(d, id, slot) {
  const k = C.takenKey(id, slot);
  if (S.rec(d, k)) { S.remove(d, k); return; }
  const before = C.medsDay(d);
  S.put(d, k, { at: d === today() ? nowHM() : slot });
  const after = C.medsDay(d);
  if (after.due && after.ok === after.due && before.ok < before.due) { confetti(); toast('💊 Sva terapija za danas je uzeta!'); }
}

function schedule(m) {
  const t = C.slotsOf(m).join(', ');
  if (m.freq === 'prn') return 'po potrebi';
  if (m.freq === 'days') {
    const ds = (m.days || []).slice().sort();
    const w = ds.length === 1 ? `svaki ${DAYS[ds[0]]}` : ds.map(x => DAYS_SHORT[x]).join(', ');
    return `${w} · ${t}`;
  }
  return `svaki dan · ${t}`;
}

export function render() {
  const d = today();
  const list = C.meds();
  const due = C.dueOn(d);
  const ok = due.filter(x => C.takenRec(d, x.med.id, x.slot)).length;
  const a7 = C.adherence(7), a30 = C.adherence(30);
  let h = `<header class="page-h"><h1>Lekovi</h1><button class="btn primary sm" data-act="new">${icon('plus')} Dodaj</button></header>`;
  if (!list.length) {
    return h + `<section class="card empty"><div class="big-e">💊</div><h2>Plan terapije</h2>
      <p class="muted">Dodaj lekove i suplemente: koliko, kada (svaki dan, određeni dani u nedelji ili po potrebi), uz obrok. Aplikacija te podseti u zadato vreme, a ti samo štikliraš.</p>
      <button class="btn primary" data-act="new">${icon('plus')} Dodaj prvi lek ili suplement</button></section>`;
  }
  h += `<section class="card meds-hero">${ring(due.length ? ok / due.length : 0, 'var(--c-m)', 96, 10, `<b>${ok}/${due.length}</b><small>danas</small>`)}
    <div class="tiles"><div class="tile"><small>7 dana</small><b>${a7 ? a7.pct + ' %' : '–'}</b><em>${a7 ? `${a7.ok} od ${a7.due} doza` : 'nema plana'}</em></div>
    <div class="tile"><small>30 dana</small><b>${a30 ? a30.pct + ' %' : '–'}</b><em>redovnost</em></div></div></section>`;

  // zalihe
  const low = list.map(m => ({ m, n: C.daysLeft(m) })).filter(x => x.n != null && x.n <= 7 && x.m.active !== false);
  if (low.length) h += `<section class="card warn-card">${low.map(x => `<p>${icon('info')} <b>${esc(x.m.name)}</b>: zaliha još ${x.n} ${plural(x.n, 'dan', 'dana', 'dana')} — vreme za novo pakovanje.</p>`).join('')}</section>`;

  // danas po vremenu
  const now = minutesNow();
  h += `<section class="card"><div class="card-h"><h2>${icon('clock')} Danas</h2><span class="muted">${cap(DAYS[isoWd(d)])}</span></div>`;
  if (!due.length) h += '<p class="muted">Danas nema terapije po planu.</p>';
  let lastSlot = null;
  for (const x of due) {
    if (x.slot !== lastSlot) { if (lastSlot) h += '</ul>'; h += `<h3 class="slot">${x.slot}</h3><ul class="checklist">`; lastSlot = x.slot; }
    const r = C.takenRec(d, x.med.id, x.slot);
    const late = !r && now > x.min + 60;
    h += `<li class="${r ? 'done' : late ? 'late' : ''}"><button class="chk" data-act="take" data-id="${x.med.id}" data-slot="${x.slot}" aria-pressed="${!!r}" aria-label="${esc(x.med.name)}">${icon('check')}</button>
      <div class="grow"><b>${esc(x.med.name)}</b><small>${[x.med.dose, x.med.food].filter(Boolean).map(esc).join(' · ')}</small></div>
      <span class="kind ${x.med.kind === 'supl' ? 'supl' : ''}">${x.med.kind === 'supl' ? 'suplement' : 'lek'}</span><span class="time">${r ? '✓ ' + r.at : late ? 'kasni' : ''}</span></li>`;
  }
  if (lastSlot) h += '</ul>';
  h += '</section>';

  // po potrebi
  const prn = list.filter(m => m.freq === 'prn' && m.active !== false);
  if (prn.length) {
    const taken = C.prnList(d);
    h += `<section class="card"><div class="card-h"><h2>${icon('pill')} Po potrebi</h2></div><ul class="list">`;
    for (const m of prn) {
      const t = taken.filter(x => x.id === m.id);
      h += `<li><div class="grow"><b>${esc(m.name)}</b><small>${esc(m.dose || '')}${t.length ? ` · danas ${t.length}× (${t.map(x => x.at).join(', ')})` : ''}</small></div>
        ${t.length ? `<button class="icon-btn" data-act="prn-undo" data-k="${t[t.length - 1].key}" aria-label="Poništi">${icon('minus')}</button>` : ''}<button class="btn soft sm" data-act="prn" data-id="${m.id}">${icon('plus')} uzeo sam</button></li>`;
    }
    h += '</ul></section>';
  }

  // istorija 14 dana
  const days = range(addDays(d, -13), d);
  const sched = list.filter(m => m.freq !== 'prn' && m.active !== false);
  if (sched.length) {
    h += `<section class="card"><div class="card-h"><h2>${icon('cal')} Poslednje 2 nedelje</h2></div><div class="hist-wrap"><table class="hist"><thead><tr><th></th>${days.map(x => `<th class="${x === d ? 'now' : ''}">${DAYS_SHORT[isoWd(x)][0].toUpperCase()}<small>${+x.slice(8)}</small></th>`).join('')}</tr></thead><tbody>`;
    for (const m of sched) {
      h += `<tr><th>${esc(m.name)}</th>${days.map(x => {
        const slots = C.dueOn(x).filter(s => s.med.id === m.id);
        if (!slots.length) return '<td class="na">·</td>';
        const okN = slots.filter(s => C.takenRec(x, m.id, s.slot)).length;
        const cls = okN === slots.length ? 'ok' : okN ? 'part' : x === d ? 'open' : 'miss';
        return `<td class="${cls}" title="${dShort(x)}: ${okN}/${slots.length}">${okN === slots.length ? '✓' : okN ? '½' : x === d ? '○' : '✗'}</td>`;
      }).join('')}</tr>`;
    }
    h += `</tbody></table></div><p class="legend-note">✓ uzeto · ½ delimično · ✗ propušteno · ○ danas još nije</p></section>`;
  }

  // plan
  h += `<section class="card"><div class="card-h"><h2>${icon('edit')} Plan terapije</h2><span class="muted">${list.length}</span></div><ul class="list">`;
  for (const m of list) {
    const dl = C.daysLeft(m), left = C.stockLeft(m);
    h += `<li class="tap ${m.active === false ? 'off' : ''}" data-act="edit" data-id="${m.id}"><span class="kind-dot ${m.kind === 'supl' ? 'supl' : ''}"></span><div class="grow"><b>${esc(m.name)}${m.dose ? ` <span class="muted">${esc(m.dose)}</span>` : ''}</b>
      <small>${m.active === false ? 'pauzirano · ' : ''}${schedule(m)}${m.food ? ' · ' + esc(m.food) : ''}${left != null ? ` · zaliha ${left} kom${dl != null ? ` (~${dl} ${plural(dl, 'dan', 'dana', 'dana')})` : ''}` : ''}${m.end ? ` · do ${dShort(m.end)}` : ''}</small></div>${icon('right')}</li>`;
  }
  h += `</ul><button class="btn soft block" data-act="new">${icon('plus')} Dodaj lek ili suplement</button></section>`;
  return h;
}

// ---------------------------------------------------------------- forma
export function medSheet(id = null) {
  const cur = id ? S.drec('meds', id) : null;
  const m = { kind: 'lek', freq: 'daily', days: [1], times: ['08:00'], per: 1, active: true, food: '', start: today(), ...(cur || {}) };
  const body = () => `
    <label class="fld"><span>Naziv</span><input name="name" value="${esc(m.name || '')}" placeholder="npr. Vitamin D3"></label>
    ${seg('kind', [['lek', 'Lek'], ['supl', 'Suplement']], m.kind)}
    <label class="fld"><span>Doza</span><input name="dose" value="${esc(m.dose || '')}" placeholder="npr. 1 tableta, 2000 IU, 500 mg"></label>
    <h3 class="sub">Koliko često</h3>
    ${seg('freq', [['daily', 'Svaki dan'], ['days', 'Određeni dani'], ['prn', 'Po potrebi']], m.freq)}
    ${m.freq === 'days' ? `<div class="daypick">${[1, 2, 3, 4, 5, 6, 7].map(i => `<button type="button" class="${(m.days || []).includes(i) ? 'on' : ''}" data-act="day" data-i="${i}">${DAYS_SHORT[i]}</button>`).join('')}</div><p class="hint">Jednom nedeljno = izaberi samo jedan dan (npr. ponedeljak).</p>` : ''}
    ${m.freq !== 'prn' ? `<h3 class="sub">Vreme</h3><div class="times">${(m.times || []).map((t, i) => `<div class="time-in"><input type="time" name="t${i}" value="${t}" data-i="${i}"><button type="button" class="icon-btn" data-act="rm-time" data-i="${i}" aria-label="Ukloni">${icon('x')}</button></div>`).join('')}</div>
      <div class="chips-row">${PRESETS.map(([t, l]) => `<button type="button" class="chip-b" data-act="add-time" data-t="${t}">+ ${l} ${t}</button>`).join('')}</div>` : ''}
    <label class="fld"><span>Kako se uzima</span><select name="food">${FOOD.map(f => `<option value="${f}" ${f === (m.food || '') ? 'selected' : ''}>${f || '—'}</option>`).join('')}</select></label>
    <h3 class="sub">Zaliha (opciono)</h3>
    <div class="grid2"><label class="fld"><span>Imam komada</span><input name="stock" inputmode="numeric" placeholder="npr. 60" value="${cur && C.stockLeft({ ...m, id }) != null ? C.stockLeft({ ...m, id }) : ''}"></label>
      <label class="fld"><span>Komada po dozi</span><input name="per" inputmode="decimal" value="${m.per || 1}"></label></div>
    <div class="grid2"><label class="fld"><span>Počinje</span><input type="date" name="start" value="${m.start || ''}"></label><label class="fld"><span>Traje do</span><input type="date" name="end" value="${m.end || ''}"></label></div>
    <label class="fld"><span>Napomena</span><input name="note" value="${esc(m.note || '')}" placeholder="opciono"></label>
    ${cur ? `<label class="switch"><input type="checkbox" name="active" ${m.active !== false ? 'checked' : ''}><span>Aktivno (isključi za pauzu)</span></label>` : ''}
    <div class="row gap">${cur ? `<button class="btn ghost danger-t" data-act="del">${icon('trash')}</button>` : ''}<button class="btn primary grow" data-act="save">Sačuvaj</button></div>`;
  const read = api => {
    m.name = api.$('[name=name]').value.trim();
    m.dose = api.$('[name=dose]').value.trim();
    m.food = api.$('[name=food]').value;
    m.note = api.$('[name=note]').value.trim();
    m.start = api.$('[name=start]').value || null;
    m.end = api.$('[name=end]').value || null;
    if (m.freq !== 'prn') m.times = api.$$('.times input[type=time]').map(i => i.value).filter(Boolean);
    const a = api.$('[name=active]'); if (a) m.active = a.checked;
    m.per = num(api.$('[name=per]').value) || 1;
    m._stock = api.$('[name=stock]').value.trim();
  };
  sheet({
    title: cur ? 'Izmeni' : 'Novi lek ili suplement', cls: 'tall', body: body(),
    onAction(a, el, e, api) {
      if (a === 'seg') { read(api); m[el.dataset.name] = el.dataset.v; if (m.freq === 'days' && !(m.days || []).length) m.days = [1]; api.set(body()); return; }
      if (a === 'day') { read(api); const i = +el.dataset.i; m.days = (m.days || []).includes(i) ? m.days.filter(x => x !== i) : [...(m.days || []), i]; api.set(body()); return; }
      if (a === 'add-time') { read(api); if (!m.times.includes(el.dataset.t)) m.times = [...m.times, el.dataset.t].sort(); api.set(body()); return; }
      if (a === 'rm-time') { read(api); m.times.splice(+el.dataset.i, 1); api.set(body()); return; }
      if (a === 'del') return confirmBox(`Obrisati „${esc(m.name)}" iz plana? Istorija uzimanja ostaje.`).then(ok => { if (ok) { S.dremove('meds', id); api.close(); } });
      if (a !== 'save') return;
      read(api);
      if (!m.name) return toast('Upiši naziv');
      if (m.freq === 'days' && !(m.days || []).length) return toast('Izaberi bar jedan dan');
      if (m.freq !== 'prn' && !m.times.length) m.times = ['08:00'];
      const key = id || 'x' + uid();
      const { _stock, u, ...rec } = m;
      rec.times = [...new Set(rec.times)].sort();
      const sn = num(_stock);
      const oldLeft = cur ? C.stockLeft({ ...cur, id: key }) : null;
      if (_stock === '') rec.stock = null;
      else if (sn != null && sn !== oldLeft) rec.stock = { n: Math.round(sn), d: today(), at: Date.now() };
      S.dput('meds', key, rec);
      api.close();
      toast(cur ? 'Sačuvano' : `Dodato u plan: ${esc(m.name)}`);
    },
  });
}

export const actions = {
  new: () => medSheet(),
  edit: el => medSheet(el.dataset.id),
  take: el => toggleMed(today(), el.dataset.id, el.dataset.slot),
  prn: el => S.put(today(), `m:${el.dataset.id}:p${uid()}`, { at: nowHM() }),
  'prn-undo': el => S.remove(today(), el.dataset.k),
};
