// Hrana — dnevni budžet kalorija, obroci, pretraga (ugrađena baza + Open Food Facts), barkod, brzi unos, moja jela.
import * as S from '../store.js';
import * as C from '../calc.js';
import * as OFF from '../off.js';
import { BUILTIN, BY_ID, GROUPS } from '../foods.js';
import { icon, sheet, toast, confirmBox, seg, bar } from '../ui.js';
import { today, addDays, dRel, fmt, fmt1, num, esc, uid, nowHM, fold, cap } from '../util.js';

let curDate = null;
const unitOf = f => f.unit || 'g';
const fmtQ = q => fmt1(q).replace(/,0$/, '');

// ---------------------------------------------------------------- baza
export function foodById(id) {
  const base = BY_ID[id], r = S.drec('foods', id);
  if (!base && !(r && r.name)) return null;
  return { ...(base || {}), ...(r || {}), id };
}
const customFoods = () => Object.entries(S.doc('foods')).filter(([id, r]) => r && !r.del && !id.startsWith('b:') && r.name).map(([id]) => foodById(id));
const allFoods = () => [...customFoods(), ...BUILTIN.map(b => foodById(b.id))];
function usage(sortKey, n) {
  return Object.entries(S.doc('foods')).filter(([, r]) => r && !r.del && r[sortKey]).sort((a, b) => b[1][sortKey] - a[1][sortKey]).slice(0, n).map(([id]) => foodById(id)).filter(Boolean);
}
const recents = () => usage('last', 12);
const favs = () => Object.entries(S.doc('foods')).filter(([, r]) => r && !r.del && r.fav).map(([id]) => foodById(id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'sr'));
function search(q) {
  const t = fold(q).split(/\s+/).filter(Boolean);
  if (!t.length) return [];
  const docs = S.doc('foods');
  return allFoods().map(f => {
    const hay = fold(f.name + ' ' + (f.brand || ''));
    if (!t.every(w => hay.includes(w))) return null;
    let s = (docs[f.id]?.uses || 0) * 2;
    if (hay.startsWith(t[0])) s += 10;
    if (hay.split(/[\s,(]+/).some(w => w.startsWith(t[0]))) s += 5;
    if (!f.id.startsWith('b:')) s += 3;
    return { f, s };
  }).filter(Boolean).sort((a, b) => b.s - a.s || a.f.name.length - b.f.name.length).map(x => x.f);
}
function saveFood(f) {
  const { id, g, ...rest } = f;
  const r = S.drec('foods', id) || {};
  S.dput('foods', id, { ...rest, fav: r.fav, uses: r.uses, last: r.last, lastG: r.lastG }, { silent: true });
}
function touchFood(f, grams) {
  const r = S.drec('foods', f.id) || {};
  const base = f.id.startsWith('b:') ? { ref: 1 } : (({ id, g, ...rest }) => rest)(f);
  S.dput('foods', f.id, { ...base, ...r, uses: (r.uses || 0) + 1, last: Date.now(), lastG: grams }, { silent: true });
}
const per = (f, g) => { const k = g / 100; return { kcal: Math.round(f.kcal * k), p: +(f.p * k).toFixed(1), c: +(f.c * k).toFixed(1), f: +(f.f * k).toFixed(1) }; };
const porLabel = x => (x.pq && x.pn ? `${fmtQ(x.pq)} × ${x.pn} (${fmt(x.g)} ${x.unit || 'g'})` : x.g ? `${fmt(x.g)} ${x.unit || 'g'}` : 'brzi unos');

// ---------------------------------------------------------------- ekran
export function render() {
  const d = curDate || today();
  const items = C.foodItems(d), t = C.foodTotals(d);
  const goal = C.kcalGoal(), budget = C.kcalBudget(d), bonus = budget - goal;
  const left = budget - t.kcal;
  const mg = C.macroGoals(budget);
  let h = `<header class="page-h"><h1>Hrana</h1>
    <div class="datenav"><button class="icon-btn" data-act="prev" aria-label="Prethodni dan">${icon('left')}</button><span class="cap">${dRel(d)}</span><button class="icon-btn" data-act="next" ${d >= today() ? 'disabled' : ''} aria-label="Sledeći dan">${icon('right')}</button></div></header>`;
  h += `<section class="card budget">
    <div class="eq">
      <div><b>${fmt(goal)}</b><small>cilj</small></div><span>−</span>
      <div><b>${fmt(t.kcal)}</b><small>hrana</small></div>
      ${bonus ? `<span>+</span><div><b>${fmt(bonus)}</b><small>koraci</small></div>` : ''}<span>=</span>
      <div class="res ${left < 0 ? 'over' : ''}"><b>${fmt(Math.abs(left))}</b><small>${left < 0 ? 'preko' : 'preostalo'}</small></div>
    </div>
    ${bar(t.kcal / budget, left < 0 ? 'var(--bad)' : 'var(--c-k)', 10)}
    <div class="macros">
      ${macro('Proteini', t.p, mg.p)}${macro('Ugljeni hidrati', t.c, mg.c)}${macro('Masti', t.f, mg.f)}
    </div>
  </section>`;
  const y = addDays(d, -1);
  for (const m of C.MEALS) {
    const list = items.filter(x => (x.meal || 'uz') === m.id);
    const sum = list.reduce((a, x) => a + (x.kcal || 0), 0);
    h += `<section class="card meal"><div class="card-h"><h2><span class="me">${m.e}</span> ${m.t}</h2><span class="muted">${sum ? fmt(sum) + ' kcal' : ''}</span>
      <button class="icon-btn add" data-act="add" data-meal="${m.id}" aria-label="Dodaj u ${m.t}">${icon('plus')}</button></div>`;
    if (list.length) {
      h += '<ul class="list">' + list.map(x => `<li class="tap" data-act="item" data-k="${x.key}"><div class="grow"><b>${esc(x.name)}</b><small>${esc(porLabel(x))}</small></div><span class="num">${fmt(x.kcal)}</span></li>`).join('') + '</ul>';
    } else {
      const yl = C.foodItems(y).filter(x => (x.meal || 'uz') === m.id);
      if (yl.length) h += `<button class="link" data-act="repeat" data-meal="${m.id}">${icon('refresh')} Ponovi od juče: ${yl.length} ${yl.length === 1 ? 'stavka' : yl.length < 5 ? 'stavke' : 'stavki'}, ${fmt(yl.reduce((a, x) => a + (x.kcal || 0), 0))} kcal</button>`;
    }
    h += '</section>';
  }
  h += `<p class="foot-note">${icon('info')} Kalorije su procena: ugrađena baza ima približne vrednosti, a proizvodi iz prodavnice dolaze sa etikete (Open Food Facts). Dnevni cilj računa aplikacija iz tvoje mase, visine, godina i tempa (Podešavanja).</p>`;
  return h;
}
const macro = (n, v, g) => `<div class="mac"><small>${n}</small><b>${fmt(v)}<em> / ${fmt(g)} g</em></b>${bar(v / g, 'var(--c-k)', 6)}</div>`;

export const actions = {
  prev: () => { curDate = addDays(curDate || today(), -1); S.commit('ui'); },
  next: () => { const n = addDays(curDate || today(), 1); curDate = n >= today() ? null : n; S.commit('ui'); },
  add: el => addFoodSheet(curDate || today(), el.dataset.meal),
  item: el => editItem(curDate || today(), el.dataset.k),
  repeat: el => {
    const d = curDate || today();
    const list = C.foodItems(addDays(d, -1)).filter(x => (x.meal || 'uz') === el.dataset.meal);
    for (const x of list) { const { key, u, ...rest } = x; S.put(d, 'f:' + uid(), { ...rest, t: nowHM() }, { silent: true }); }
    S.commit();
    toast(`Dodato ${list.length} iz jučerašnjeg obroka`);
  },
};
export const resetDate = () => { curDate = null; };

// ---------------------------------------------------------------- dodavanje
export function addFoodSheet(date, meal = C.mealNow()) {
  let q = '', group = null, online = null, onlineQ = '', loading = false, added = [];
  const onlineMap = {};
  const row = f => {
    const p0 = f.por && f.por[0];
    const kc = p0 ? Math.round((f.kcal * p0[1]) / 100) : f.kcal;
    return `<li class="tap" data-act="pick" data-id="${esc(f.id)}"><div class="grow"><b>${esc(f.name)}</b><small>${f.brand ? esc(f.brand) + ' · ' : ''}${fmt(f.kcal)} kcal / 100 ${unitOf(f)}${p0 ? ` · ${esc(p0[0])} ${p0[1]} ${unitOf(f)}` : ''}</small></div><span class="kc">${fmt(kc)}<small>${p0 ? esc(p0[0]) : '100 ' + unitOf(f)}</small></span></li>`;
  };
  const results = () => {
    if (q.trim()) {
      const loc = search(q).slice(0, 40);
      let h = loc.length ? `<ul class="list">${loc.map(row).join('')}</ul>` : `<p class="muted center">Nema u ugrađenoj bazi i tvojim jelima.</p>`;
      if (online && onlineQ === q) h += `<h3 class="sub">🌐 Proizvodi (Open Food Facts)</h3>` + (online.length ? `<ul class="list">${online.map(row).join('')}</ul>` : '<p class="muted center">Nema rezultata u bazi proizvoda.</p>');
      else h += `<button class="btn soft block" data-act="online" ${loading ? 'disabled' : ''}>${loading ? 'Tražim…' : `${icon('search')} Traži „${esc(q.trim())}" u bazi proizvoda`}</button>`;
      return h;
    }
    if (group) {
      return `<button class="link" data-act="groups">${icon('left')} Sve grupe</button><h3 class="sub">${GROUPS[group]}</h3><ul class="list">${BUILTIN.filter(f => f.g === group).map(f => row(foodById(f.id))).join('')}</ul>`;
    }
    let h = '';
    const fv = favs(), rc = recents(), my = customFoods().filter(f => f.src !== 'off');
    if (fv.length) h += `<h3 class="sub">${icon('star')} Omiljeno</h3><ul class="list">${fv.map(row).join('')}</ul>`;
    if (rc.length) h += `<h3 class="sub">${icon('clock')} Nedavno</h3><ul class="list">${rc.map(row).join('')}</ul>`;
    if (my.length) h += `<h3 class="sub">${icon('food')} Moja jela</h3><ul class="list">${my.map(row).join('')}</ul>`;
    h += `<h3 class="sub">Grupe namirnica</h3><div class="groups">${Object.entries(GROUPS).map(([k, t]) => `<button data-act="group" data-g="${k}">${t}</button>`).join('')}</div>`;
    return h;
  };
  const addedBar = () => added.length ? `<div class="added"><span>${icon('check')} Dodato: ${added.length} · ${fmt(added.reduce((a, x) => a + x, 0))} kcal</span><button class="btn primary sm" data-close>Gotovo</button></div>` : '';
  const s = sheet({
    title: 'Dodaj hranu', cls: 'tall',
    body: `<div class="addbar">${addedBar()}</div>
      <div class="search">${icon('search')}<input type="search" name="q" placeholder="Traži: hleb, jogurt, ćevapi…" autocomplete="off" enterkeyhint="search"></div>
      <div class="tools"><button data-act="scan">${icon('barcode')} Barkod</button><button data-act="quick">${icon('zap')} Brzi unos</button><button data-act="new">${icon('plus')} Novo jelo</button></div>
      ${seg('meal', C.MEALS.map(m => [m.id, m.t]), meal)}
      <div class="results">${results()}</div>`,
    onInput(t, e, api) {
      if (t.name === 'q' && e.type === 'input' && t.value !== q) { q = t.value; group = null; api.$('.results').innerHTML = results(); }
    },
    onAction(a, el, e, api) {
      const refresh = () => { api.$('.results').innerHTML = results(); };
      if (a === 'seg') { meal = el.dataset.v; api.$$('.seg button').forEach(b => { b.classList.toggle('on', b.dataset.v === meal); b.setAttribute('aria-checked', b.dataset.v === meal); }); return; }
      if (a === 'group') { group = el.dataset.g; refresh(); return; }
      if (a === 'groups') { group = null; refresh(); return; }
      if (a === 'online') {
        if (!navigator.onLine) return toast('Nema interneta.');
        loading = true; refresh();
        const qq = q;
        OFF.search(qq.trim()).then(list => { list.forEach(f => (onlineMap[f.id] = f)); online = list; onlineQ = qq; }).catch(err => toast(err.message)).finally(() => { loading = false; refresh(); });
        return;
      }
      const done = (kcal) => { added.push(kcal); api.$('.addbar').innerHTML = addedBar(); };
      if (a === 'pick') {
        const f = foodById(el.dataset.id) || onlineMap[el.dataset.id];
        if (!f) return;
        if (f.src === 'off' && !S.drec('foods', f.id)) saveFood(f);
        portionSheet({ food: foodById(f.id) || f, date, meal, onSaved: done });
        return;
      }
      if (a === 'quick') return quickSheet({ date, meal, onSaved: done });
      if (a === 'new') return foodFormSheet({ q, onSaved: f => portionSheet({ food: f, date, meal, onSaved: done }) });
      if (a === 'scan') return scanSheet(f => portionSheet({ food: f, date, meal, onSaved: done }));
    },
  });
  return s;
}

// ---------------------------------------------------------------- porcija
function portionSheet({ food, date, meal, entry = null, onSaved = null }) {
  const f = food, u = unitOf(f);
  const docR = S.drec('foods', f.id) || {};
  let pi = -1, qty = 1, g = 100;
  if (entry) {
    g = entry.g || 100;
    const i = (f.por || []).findIndex(p => p[0] === entry.pn);
    if (i >= 0 && entry.pq) { pi = i; qty = entry.pq; }
    meal = entry.meal || meal;
  } else if (f.por && f.por.length) {
    const lg = docR.lastG;
    const i = lg ? f.por.findIndex(p => lg % p[1] === 0 && lg / p[1] <= 6) : 0;
    pi = i >= 0 ? i : 0;
    qty = lg && i >= 0 ? lg / f.por[pi][1] : 1;
  } else if (docR.lastG) g = docR.lastG;
  const grams = () => (pi >= 0 ? qty * f.por[pi][1] : g);
  const amount = () => pi >= 0
    ? `<div class="stepper"><button type="button" class="icon-btn" data-act="q-">${icon('minus')}</button><div class="stepper-v"><b class="qty">${fmtQ(qty)}</b><span>× ${esc(f.por[pi][0])} <small>(${fmt(grams())} ${u})</small></span></div><button type="button" class="icon-btn" data-act="q+">${icon('plus')}</button></div>`
    : `<label class="fld"><span>Količina (${u})</span><input name="g" inputmode="decimal" value="${fmt1(g).replace(/,0$/, '')}" class="big-input"></label>`;
  const nums = () => { const v = per(f, grams()); return `<div class="kcal-big"><span class="num huge">${fmt(v.kcal)}</span> kcal</div><div class="macros3"><span>P <b>${fmt1(v.p)}</b> g</span><span>UH <b>${fmt1(v.c)}</b> g</span><span>M <b>${fmt1(v.f)}</b> g</span></div>`; };
  const chips = () => `<div class="chips-row">${(f.por || []).map((p, i) => `<button class="chip-b ${i === pi ? 'on' : ''}" data-act="por" data-i="${i}">${esc(p[0])} · ${p[1]} ${u}</button>`).join('')}<button class="chip-b ${pi < 0 ? 'on' : ''}" data-act="por" data-i="-1">${u === 'ml' ? 'mililitri' : 'grami'}</button></div>`;
  const isFav = () => !!(S.drec('foods', f.id) || {}).fav;
  const s = sheet({
    title: entry ? 'Izmeni' : 'Koliko?',
    body: `<div class="food-h"><div class="grow"><b>${esc(f.name)}</b><small>${f.brand ? esc(f.brand) + ' · ' : ''}${fmt(f.kcal)} kcal / 100 ${u}${f.src === 'off' ? ' · sa etikete' : f.src === 'baza' ? ' · približno' : ''}</small></div>
        <button class="icon-btn star ${isFav() ? 'on' : ''}" data-act="fav" aria-label="Omiljeno">${icon('star')}</button></div>
      <div class="nums">${nums()}</div>
      <div class="chipsw">${chips()}</div>
      <div class="amount">${amount()}</div>
      ${seg('meal', C.MEALS.map(m => [m.id, m.t]), meal)}
      ${!f.id.startsWith('b:') && f.src !== 'off' ? `<button class="link" data-act="editfood">${icon('edit')} Izmeni podatke jela</button>` : ''}
      <div class="row gap">${entry ? `<button class="btn ghost danger-t" data-act="del">${icon('trash')}</button>` : ''}<button class="btn primary grow" data-act="save">${entry ? 'Sačuvaj' : 'Dodaj'}</button></div>`,
    onInput(t, e, api) { if (t.name === 'g') { g = num(t.value) || 0; api.$('.nums').innerHTML = nums(); } },
    onAction(a, el, e, api) {
      const upd = () => { api.$('.nums').innerHTML = nums(); api.$('.amount').innerHTML = amount(); api.$('.chipsw').innerHTML = chips(); };
      if (a === 'q-' || a === 'q+') { qty = Math.max(0.5, Math.round((qty + (a === 'q+' ? 0.5 : -0.5)) * 2) / 2); upd(); return; }
      if (a === 'por') { const i = +el.dataset.i; if (i < 0) { g = grams(); pi = -1; } else { pi = i; qty = 1; } upd(); return; }
      if (a === 'seg') { meal = el.dataset.v; api.$$('.seg button').forEach(b => b.classList.toggle('on', b.dataset.v === meal)); return; }
      if (a === 'fav') { const r = S.drec('foods', f.id) || (f.id.startsWith('b:') ? { ref: 1 } : (({ id, ...x }) => x)(f)); S.dput('foods', f.id, { ...r, fav: !r.fav }); el.classList.toggle('on', !r.fav); toast(!r.fav ? 'Dodato u omiljeno' : 'Uklonjeno iz omiljenog', 1400); return; }
      if (a === 'editfood') { api.close(); foodFormSheet({ food: f }); return; }
      if (a === 'del') { S.remove(date, entry.key); api.close(); toast('Obrisano'); return; }
      if (a === 'save') {
        const gr = grams();
        if (!gr || gr <= 0 || gr > 5000) return toast('Upiši količinu');
        const v = per(f, gr);
        const rec = { meal, name: f.name + (f.brand ? ` (${f.brand})` : ''), fid: f.id, g: Math.round(gr * 10) / 10, unit: u, ...v, t: entry?.t || nowHM() };
        if (pi >= 0) { rec.pq = qty; rec.pn = f.por[pi][0]; }
        touchFood(f, gr);
        S.put(date, entry ? entry.key : 'f:' + uid(), rec);
        api.close();
        toast(`${entry ? 'Sačuvano' : 'Dodato'}: ${esc(f.name)} · ${fmt(v.kcal)} kcal`, 1800);
        onSaved && onSaved(v.kcal);
      }
    },
  });
  return s;
}

function editItem(date, key) {
  const x = S.rec(date, key);
  if (!x) return;
  if (!x.g || !x.fid) return quickSheet({ date, meal: x.meal, entry: { key, ...x } });
  const f = foodById(x.fid) || { id: x.fid, name: x.name, kcal: (x.kcal * 100) / x.g, p: (x.p * 100) / x.g, c: (x.c * 100) / x.g, f: (x.f * 100) / x.g, unit: x.unit, por: x.pn ? [[x.pn, x.g / (x.pq || 1)]] : [] };
  portionSheet({ food: f, date, meal: x.meal, entry: { key, ...x } });
}

// ---------------------------------------------------------------- brzi unos
function quickSheet({ date, meal, entry = null, onSaved = null }) {
  sheet({
    title: entry ? 'Izmeni brzi unos' : 'Brzi unos kalorija',
    body: `<label class="fld"><span>Šta</span><input name="name" placeholder="npr. Ručak u restoranu" value="${esc(entry?.name || '')}"></label>
      <label class="fld"><span>Kalorije (kcal)</span><input name="kcal" inputmode="numeric" class="big-input" value="${entry?.kcal || ''}"></label>
      <div class="grid3"><label class="fld"><span>Proteini g</span><input name="p" inputmode="decimal" placeholder="opciono" value="${entry?.p || ''}"></label>
      <label class="fld"><span>UH g</span><input name="c" inputmode="decimal" placeholder="opciono" value="${entry?.c || ''}"></label>
      <label class="fld"><span>Masti g</span><input name="f" inputmode="decimal" placeholder="opciono" value="${entry?.f || ''}"></label></div>
      ${seg('meal', C.MEALS.map(m => [m.id, m.t]), meal)}
      <div class="row gap">${entry ? `<button class="btn ghost danger-t" data-act="del">${icon('trash')}</button>` : ''}<button class="btn primary grow" data-act="save">Sačuvaj</button></div>`,
    onAction(a, el, e, api) {
      if (a === 'seg') { meal = el.dataset.v; api.$$('.seg button').forEach(b => b.classList.toggle('on', b.dataset.v === meal)); return; }
      if (a === 'del') { S.remove(date, entry.key); api.close(); return; }
      if (a !== 'save') return;
      const kcal = num(api.$('[name=kcal]').value);
      if (!kcal || kcal < 0 || kcal > 10000) return toast('Upiši kalorije');
      const v = k => num(api.$(`[name=${k}]`).value) || 0;
      S.put(date, entry ? entry.key : 'f:' + uid(), { meal, name: api.$('[name=name]').value.trim() || 'Brzi unos', kcal: Math.round(kcal), p: v('p'), c: v('c'), f: v('f'), t: entry?.t || nowHM() });
      api.close();
      onSaved && onSaved(Math.round(kcal));
    },
  });
}

// ---------------------------------------------------------------- moje jelo
function foodFormSheet({ food = null, q = '', code = '', onSaved = null }) {
  const f = food || { name: cap(q.trim()), unit: 'g', por: [], code };
  let unit = f.unit || 'g';
  sheet({
    title: food ? 'Izmeni jelo' : 'Novo jelo ili proizvod',
    body: `<label class="fld"><span>Naziv</span><input name="name" value="${esc(f.name || '')}" placeholder="npr. Mamin musaka"></label>
      <label class="fld"><span>Proizvođač</span><input name="brand" value="${esc(f.brand || '')}" placeholder="opciono"></label>
      ${seg('unit', [['g', 'na 100 g'], ['ml', 'na 100 ml']], unit)}
      <div class="grid2"><label class="fld"><span>Kalorije (kcal)</span><input name="kcal" inputmode="decimal" value="${f.kcal ?? ''}"></label>
      <label class="fld"><span>Proteini (g)</span><input name="p" inputmode="decimal" value="${f.p ?? ''}"></label>
      <label class="fld"><span>Ugljeni hidrati (g)</span><input name="c" inputmode="decimal" value="${f.c ?? ''}"></label>
      <label class="fld"><span>Masti (g)</span><input name="f" inputmode="decimal" value="${f.f ?? ''}"></label></div>
      <div class="grid2"><label class="fld"><span>Porcija — naziv</span><input name="pn" value="${esc(f.por?.[0]?.[0] || '')}" placeholder="npr. tanjir"></label>
      <label class="fld"><span>Porcija — grama</span><input name="pg" inputmode="numeric" value="${f.por?.[0]?.[1] || ''}" placeholder="npr. 300"></label></div>
      <label class="fld"><span>Barkod</span><input name="code" inputmode="numeric" value="${esc(f.code || '')}" placeholder="opciono"></label>
      <p class="hint">${icon('info')} Vrednosti prepiši sa etikete („Hranljiva vrednost na 100 g").</p>
      <div class="row gap">${food ? `<button class="btn ghost danger-t" data-act="del">${icon('trash')}</button>` : ''}<button class="btn primary grow" data-act="save">Sačuvaj</button></div>`,
    onAction(a, el, e, api) {
      if (a === 'seg') { unit = el.dataset.v; api.$$('.seg button').forEach(b => b.classList.toggle('on', b.dataset.v === unit)); return; }
      if (a === 'del') return confirmBox('Obrisati jelo iz tvoje liste? (Već upisani obroci ostaju.)').then(ok => { if (ok) { S.dremove('foods', food.id); api.close(); } });
      if (a !== 'save') return;
      const v = k => num(api.$(`[name=${k}]`).value);
      const name = api.$('[name=name]').value.trim();
      if (!name) return toast('Upiši naziv');
      if (v('kcal') == null) return toast('Upiši kalorije na 100 ' + unit);
      const pn = api.$('[name=pn]').value.trim(), pg = v('pg');
      const id = food && !food.id.startsWith('b:') ? food.id : 'c:' + uid();
      const r = S.drec('foods', id) || {};
      const rec = { ...r, name, brand: api.$('[name=brand]').value.trim() || null, unit, kcal: v('kcal'), p: v('p') || 0, c: v('c') || 0, f: v('f') || 0, por: pn && pg ? [[pn, pg]] : [], code: api.$('[name=code]').value.trim() || null, src: 'moje' };
      S.dput('foods', id, rec);
      api.close();
      toast('Jelo sačuvano');
      onSaved && onSaved(foodById(id));
    },
  });
}

// ---------------------------------------------------------------- barkod
function scanSheet(onFood) {
  let stop = null, busy = false;
  const lookup = async (code, api) => {
    if (busy) return;
    busy = true;
    code = String(code).replace(/\D/g, '');
    if (stop) { stop(); stop = null; }
    api.$('.scan-msg').textContent = `Tražim ${code}…`;
    try {
      const mine = Object.entries(S.doc('foods')).find(([, r]) => r && !r.del && r.code === code);
      let f = mine ? foodById(mine[0]) : null;
      if (!f) {
        if (!navigator.onLine) throw new Error('Nema interneta za pretragu proizvoda.');
        f = await OFF.byCode(code);
        if (f) saveFood(f);
      }
      api.close();
      if (f) onFood(foodById(f.id) || f);
      else { toast('Proizvod nije u bazi — prepiši podatke sa etikete', 3500); foodFormSheet({ code, onSaved: onFood }); }
    } catch (e) { busy = false; api.$('.scan-msg').textContent = e.message; }
  };
  const s = sheet({
    title: 'Skeniraj barkod', cls: 'tall',
    body: `<div class="scan"><video playsinline muted autoplay></video><div class="scan-frame"></div></div>
      <p class="scan-msg muted center">Usmeri kameru na barkod proizvoda.</p>
      <div class="row gap"><input name="code" inputmode="numeric" placeholder="ili upiši broj barkoda" class="grow"><button class="btn primary" data-act="go">Traži</button></div>`,
    onAction(a, el, e, api) { if (a === 'go') { const c = api.$('[name=code]').value.trim(); if (c.length >= 6) lookup(c, api); } },
    onClose: () => { if (stop) stop(); },
  });
  OFF.startScan(s.$('video'), code => lookup(code, s)).then(fn => { if (s.closed) fn(); else stop = fn; }).catch(e => { s.$('.scan-msg').textContent = e.message + ' Upiši broj ručno.'; });
}
