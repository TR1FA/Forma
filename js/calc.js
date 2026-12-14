// Proračuni: kalorije (Mifflin-St Jeor), BMI, trend mase, koraci i nivoi, lekovi, trofeji.
import * as S from './store.js';
import { today, addDays, isoWd, monday, diffDays, hm } from './util.js';

// ---------------------------------------------------------------- podrazumevano
export const ACTIVITY = [
  { v: 1.2, t: 'Sedeći posao, bez vežbanja' },
  { v: 1.375, t: 'Malo kretanja (1–3 puta nedeljno)' },
  { v: 1.55, t: 'Umereno aktivan (3–5 puta nedeljno)' },
  { v: 1.725, t: 'Veoma aktivan (6–7 puta nedeljno)' },
];
export const RATES = [
  { v: 0, t: 'Održavanje mase' },
  { v: 0.25, t: '0,25 kg nedeljno (lagano)' },
  { v: 0.5, t: '0,5 kg nedeljno (preporučeno)' },
  { v: 0.75, t: '0,75 kg nedeljno (brže)' },
  { v: 1, t: '1 kg nedeljno (najbrže)' },
];
export const LEVELS = [5000, 6000, 7000, 8000, 9000, 10000, 11000, 12000, 13500, 15000];
export const LEVEL_NAMES = ['Početnik', 'Šetač', 'Istraživač', 'Putnik', 'Planinar', '10K šampion', 'Maratonac', 'Čelični', 'Legenda', 'TR1FA'];
export const REM = { meds: true, medsLate: true, weigh: true, weighAt: '07:30', steps: true, stepsAt: '19:00', weekly: true, weeklyAt: '09:00' };
const PDEF = { name: '', sex: 'm', born: null, height: null, goal: null, rate: 0.5, activity: 1.375, weighDay: 1 };
const GDEF = { hist: [], auto: true, water: 2000, kcal: null, evalTo: null };
const SDEF = { theme: 'auto', stepKcal: false };

export const profile = () => ({ ...PDEF, ...S.cfg('profile') });
export const goals = () => ({ ...GDEF, ...S.cfg('goals') });
export const settings = () => { const s = S.cfg('settings'); return { ...SDEF, ...s, rem: { ...REM, ...(s.rem || {}) } }; };
export const isSetUp = () => !!(S.cfg('profile').height && S.cfg('goals').hist?.length);

// ---------------------------------------------------------------- masa
export function weights() {
  const out = [];
  for (const d of S.dayKeys()) { const w = S.rec(d, 'w'); if (w && w.kg) out.push({ d, ...w }); }
  return out;
}
export const lastWeight = () => { const w = weights(); return w[w.length - 1] || null; };
export const currentKg = () => lastWeight()?.kg ?? null;
export const startWeight = () => weights()[0] || null;
export const bmi = (kg, cm) => (kg && cm ? kg / (cm / 100) ** 2 : null);
export function bmiClass(b) {
  if (b == null) return null;
  if (b < 18.5) return { t: 'Ispod normale', c: 'warn' };
  if (b < 25) return { t: 'Normalna masa', c: 'good' };
  if (b < 30) return { t: 'Prekomerna masa', c: 'warn' };
  if (b < 35) return { t: 'Gojaznost I stepena', c: 'bad' };
  if (b < 40) return { t: 'Gojaznost II stepena', c: 'bad' };
  return { t: 'Gojaznost III stepena', c: 'bad' };
}
export const age = (p = profile()) => (p.born ? new Date().getFullYear() - p.born : 40);
export function bmr(p = profile(), kg = currentKg()) {
  if (!kg || !p.height) return null;
  return 10 * kg + 6.25 * p.height - 5 * age(p) + (p.sex === 'z' ? -161 : 5);
}
export function tdee() { const b = bmr(); return b ? b * (profile().activity || 1.375) : null; }
export function kcalGoal() {
  const g = goals();
  if (g.kcal) return g.kcal;
  const t = tdee();
  if (!t) return 2000;
  const p = profile(), kg = currentKg();
  const dir = p.goal && kg && p.goal > kg ? 1 : -1;
  const floor = p.sex === 'z' ? 1200 : 1500;
  return Math.round(Math.max(floor, t + dir * ((p.rate || 0) * 7700) / 7) / 10) * 10;
}
export const macroGoals = (k = kcalGoal()) => ({ p: Math.round((k * 0.25) / 4), c: Math.round((k * 0.45) / 4), f: Math.round((k * 0.3) / 9) });

// Trend: eksponencijalni prosek (kao „Happy Scale"), da jedno merenje ne zbuni
export function trend(ws) { let e = null; return ws.map(w => (e = e == null ? w.kg : e + 0.35 * (w.kg - e))); }
// Kada stižeš do cilja: linearna regresija poslednjih 8 nedelja
export function projection(ws = weights(), goal = profile().goal) {
  if (!ws.length) return null;
  const last = ws[ws.length - 1];
  const rec = ws.filter(w => diffDays(w.d, last.d) <= 56);
  if (rec.length < 3) return { perWeek: null };
  const xs = rec.map(w => diffDays(rec[0].d, w.d)), ys = rec.map(w => w.kg);
  const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
  let sxy = 0, sxx = 0;
  xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; });
  const slope = sxx ? sxy / sxx : 0;
  const out = { perWeek: slope * 7 };
  if (!goal) return out;
  const need = goal - last.kg;
  if (Math.abs(need) < 0.1) return { ...out, reached: true };
  if (!slope || Math.sign(slope) !== Math.sign(need)) return out;
  const days = need / slope;
  if (days > 3 * 365) return { ...out, far: true };
  return { ...out, date: addDays(last.d, Math.round(days)) };
}

// ---------------------------------------------------------------- koraci
export const stepsOn = d => S.rec(d, 'steps')?.n ?? null;
export function goalFrom(hist, d) {
  let g = 5000;
  for (const h of [...(hist || [])].sort((a, b) => (a.from < b.from ? -1 : 1))) if (h.from <= d) g = h.steps;
  return g;
}
export const goalOn = d => goalFrom(goals().hist, d);
export const goalNow = () => goalOn(today());
export const hit = d => (stepsOn(d) ?? 0) >= goalOn(d);
export function levelOf(g) { let i = 0; LEVELS.forEach((v, j) => { if (g >= v) i = j; }); return i; }
export const nextLevel = g => LEVELS.find(v => v > g) || null;
export function stride(p = profile()) { return (p.height ? p.height * (p.sex === 'z' ? 0.413 : 0.415) : 75) / 100; }
export const kmOf = (n, rec) => (rec && rec.km) || (n * stride()) / 1000;
export const stepKcal = n => n * (currentKg() || 80) * 0.0005;

export function streak(upTo = today()) {
  let d = upTo, n = 0;
  if (!hit(d)) d = addDays(d, -1);
  while (hit(d) && n < 3650) { n++; d = addDays(d, -1); }
  return n;
}
export function weekHits(mon, hist = goals().hist) {
  let h = 0;
  for (let i = 0; i < 7; i++) { const d = addDays(mon, i); if ((stepsOn(d) ?? 0) >= goalFrom(hist, d)) h++; }
  return h;
}
// Nedeljna igra: 5 od 7 dana ispunjen cilj → sledeće nedelje viši nivo
export const LEVEL_UP_DAYS = 5;
export function evaluateLevels() {
  const g = goals();
  const hist = [...(g.hist || [])];
  if (!hist.length) return null;
  const start = hist[0].from;
  let wk = g.evalTo ? addDays(g.evalTo, 7) : (isoWd(start) === 1 ? start : addDays(monday(start), 7));
  const thisMon = monday(today());
  let up = null, evalTo = g.evalTo;
  while (wk < thisMon) {
    if (g.auto !== false && weekHits(wk, hist) >= LEVEL_UP_DAYS) {
      const next = nextLevel(goalFrom(hist, addDays(wk, 6)));
      if (next) { hist.push({ from: addDays(wk, 7), steps: next }); up = next; }
    }
    evalTo = wk;
    wk = addDays(wk, 7);
  }
  if (evalTo !== g.evalTo) S.setCfg('goals', { hist, evalTo }, { silent: true });
  return up;
}
export function setStepGoal(steps, from = today()) {
  const hist = (goals().hist || []).filter(h => h.from < from);
  hist.push({ from, steps });
  S.setCfg('goals', { hist });
}

// ---------------------------------------------------------------- voda i hrana
export const waterOn = d => S.rec(d, 'water')?.ml || 0;
export const MEALS = [
  { id: 'dor', t: 'Doručak', e: '🌅' },
  { id: 'ruc', t: 'Ručak', e: '🍲' },
  { id: 'vec', t: 'Večera', e: '🌙' },
  { id: 'uz', t: 'Užine', e: '🍎' },
];
export function mealNow() {
  const h = new Date().getHours() + new Date().getMinutes() / 60;
  return h < 11 ? 'dor' : h < 16 ? 'ruc' : h < 18.5 ? 'uz' : 'vec';
}
export function foodItems(d) {
  return Object.entries(S.day(d))
    .filter(([k, v]) => k.startsWith('f:') && v && !v.del)
    .map(([k, v]) => ({ key: k, ...v }))
    .sort((a, b) => ((a.t || '') < (b.t || '') ? -1 : 1));
}
export function foodTotals(d) {
  const t = { kcal: 0, p: 0, c: 0, f: 0, n: 0 };
  for (const x of foodItems(d)) { t.kcal += x.kcal || 0; t.p += x.p || 0; t.c += x.c || 0; t.f += x.f || 0; t.n++; }
  return t;
}
export function kcalBudget(d) {
  const base = kcalGoal();
  if (!settings().stepKcal) return base;
  const n = stepsOn(d) || 0;
  return base + Math.round(Math.max(0, n - 4000) * (currentKg() || 80) * 0.0005);
}

// ---------------------------------------------------------------- lekovi i suplementi
export function meds() {
  return Object.entries(S.doc('meds'))
    .filter(([, m]) => m && !m.del && m.name)
    .map(([id, m]) => ({ id, ...m }))
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'lek' ? -1 : 1) || a.name.localeCompare(b.name, 'sr'));
}
export const slotsOf = m => (m.times && m.times.length ? [...m.times].sort() : ['08:00']);
export function dueOn(d) {
  const wd = isoWd(d), out = [];
  for (const m of meds()) {
    if (m.active === false || m.freq === 'prn') continue;
    if (m.freq === 'days' && !(m.days || []).includes(wd)) continue;
    if (m.start && d < m.start) continue;
    if (m.end && d > m.end) continue;
    for (const slot of slotsOf(m)) out.push({ med: m, slot, min: hm(slot) ?? 480 });
  }
  return out.sort((a, b) => a.min - b.min || a.med.name.localeCompare(b.med.name, 'sr'));
}
export const takenKey = (id, slot) => `m:${id}:${slot}`;
export const takenRec = (d, id, slot) => S.rec(d, takenKey(id, slot));
export function medsDay(d) { const due = dueOn(d); return { due: due.length, ok: due.filter(x => takenRec(d, x.med.id, x.slot)).length }; }
export const prnList = d => Object.entries(S.day(d)).filter(([k, v]) => /^m:[^:]+:p/.test(k) && v && !v.del).map(([k, v]) => ({ key: k, id: k.split(':')[1], ...v }));
export function adherence(n = 7, end = today()) {
  let due = 0, ok = 0;
  for (let i = 0; i < n; i++) { const r = medsDay(addDays(end, -i)); due += r.due; ok += r.ok; }
  return due ? { pct: Math.round((ok / due) * 100), due, ok } : null;
}
export function dosesPerDay(m) {
  const per = m.per || 1;
  if (m.freq === 'prn' || m.active === false) return null;
  const n = slotsOf(m).length * per;
  return m.freq === 'days' ? (n * (m.days || []).length) / 7 : n;
}
export function stockLeft(m) {
  if (!m.stock || m.stock.n == null) return null;
  let used = 0;
  for (const d of S.dayKeys()) {
    if (d < m.stock.d) continue;
    for (const [k, v] of Object.entries(S.day(d))) if (v && !v.del && k.startsWith(`m:${m.id}:`) && (v.u || 0) > (m.stock.at || 0)) used += m.per || 1;
  }
  return Math.max(0, m.stock.n - used);
}
export function daysLeft(m) {
  const left = stockLeft(m), per = dosesPerDay(m);
  return left == null || !per ? null : Math.floor(left / per);
}

// ---------------------------------------------------------------- nedeljni izveštaj
export function weekReport(mon) {
  const r = { mon, steps: 0, sdays: 0, hits: 0, kcal: 0, fdays: 0, water: 0, wdays: 0, meds: null, w: null, wPrev: null };
  let due = 0, ok = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(mon, i), n = stepsOn(d);
    if (n != null) { r.steps += n; r.sdays++; if (n >= goalOn(d)) r.hits++; }
    const t = foodTotals(d);
    if (t.n) { r.kcal += t.kcal; r.fdays++; }
    const w = waterOn(d);
    if (w) { r.water += w; r.wdays++; }
    const m = medsDay(d); due += m.due; ok += m.ok;
  }
  if (due) r.meds = Math.round((ok / due) * 100);
  const ws = weights();
  const end = addDays(mon, 7);
  r.w = [...ws].reverse().find(w => w.d <= end && w.d >= mon) || null;
  r.wPrev = [...ws].reverse().find(w => w.d < mon) || null;
  r.avgSteps = r.sdays ? r.steps / r.sdays : null;
  r.avgKcal = r.fdays ? r.kcal / r.fdays : null;
  return r;
}

// ---------------------------------------------------------------- trofeji
export const BADGES = [
  { id: 'start', e: '👣', t: 'Prvi koraci', d: 'Prvi dan sa upisanim koracima' },
  { id: 'goal', e: '🎯', t: 'Pogodak', d: 'Prvi put ispunjen dnevni cilj' },
  { id: 's3', e: '🔥', t: 'Na talasu', d: '3 dana zaredom ispunjen cilj' },
  { id: 's7', e: '🔥', t: 'Nedelja vatre', d: '7 dana zaredom ispunjen cilj' },
  { id: 's14', e: '⚡', t: 'Neumoljiv', d: '14 dana zaredom ispunjen cilj' },
  { id: 's30', e: '👑', t: 'Mesec šampiona', d: '30 dana zaredom ispunjen cilj' },
  { id: 'week', e: '🗓️', t: 'Savršena nedelja', d: 'Cilj ispunjen svih 7 dana, od ponedeljka do nedelje' },
  { id: 'k10', e: '🔟', t: '10K klub', d: '10.000 koraka u jednom danu' },
  { id: 'k15', e: '🚀', t: '15K', d: '15.000 koraka u jednom danu' },
  { id: 'k20', e: '🦄', t: '20K legenda', d: '20.000 koraka u jednom danu' },
  { id: 'km42', e: '🏃', t: 'Maraton', d: 'Ukupno 42,2 km pešaka' },
  { id: 'km100', e: '🛣️', t: '100 km', d: 'Ukupno 100 km pešaka' },
  { id: 'km500', e: '🌊', t: 'Do mora', d: 'Ukupno 500 km — kao od Beograda do Bara' },
  { id: 'm1', e: '💯', t: 'Milioner', d: 'Ukupno 1.000.000 koraka' },
  { id: 'lvl3', e: '🥉', t: 'Nivo 3', d: 'Dnevni cilj podignut na 7.000' },
  { id: 'lvl6', e: '🥇', t: 'Nivo 10K', d: 'Dnevni cilj podignut na 10.000' },
  { id: 'kg1', e: '📉', t: 'Prvi kilogram', d: '1 kg manje od početne mase' },
  { id: 'kg5', e: '💪', t: 'Minus pet', d: '5 kg manje od početne mase' },
  { id: 'kg10', e: '🏆', t: 'Minus deset', d: '10 kg manje od početne mase' },
  { id: 'goalkg', e: '🎉', t: 'Cilj na vagi', d: 'Dostignuta ciljna masa' },
  { id: 'weigh4', e: '⚖️', t: 'Redovan na vagi', d: '4 nedelje zaredom izmeren na dan merenja' },
  { id: 'meds7', e: '💊', t: 'Disciplina', d: '7 dana zaredom uzeta sva terapija' },
  { id: 'food7', e: '🥗', t: 'Dnevnik ishrane', d: '7 dana zaredom upisana hrana' },
  { id: 'water7', e: '💧', t: 'Hidriran', d: '7 dana zaredom ispunjen cilj za vodu' },
];
export function earned() {
  const got = {};
  const mark = (id, d) => { if (!got[id]) got[id] = d; };
  const days = S.dayKeys();
  const t = today();
  let run = 0, prev = null, total = 0, dist = 0;
  const runs = { meds: [0, null], food: [0, null], water: [0, null] };
  const bump = (k, ok, d) => {
    const r = runs[k];
    r[0] = ok && r[1] && diffDays(r[1], d) === 1 ? r[0] + 1 : ok ? 1 : 0;
    r[1] = ok ? d : null;
    return r[0];
  };
  const wg = goals().water || 2000;
  for (const d of days) {
    if (d > t) continue;
    const s = S.rec(d, 'steps');
    if (s && s.n != null) {
      mark('start', d);
      total += s.n; dist += kmOf(s.n, s);
      if (total >= 1e6) mark('m1', d);
      if (dist >= 42.195) mark('km42', d);
      if (dist >= 100) mark('km100', d);
      if (dist >= 500) mark('km500', d);
      if (s.n >= 10000) mark('k10', d);
      if (s.n >= 15000) mark('k15', d);
      if (s.n >= 20000) mark('k20', d);
      if (s.n >= goalOn(d)) {
        mark('goal', d);
        run = prev && diffDays(prev, d) === 1 ? run + 1 : 1;
        prev = d;
        if (run >= 3) mark('s3', d);
        if (run >= 7) mark('s7', d);
        if (run >= 14) mark('s14', d);
        if (run >= 30) mark('s30', d);
        if (isoWd(d) === 7 && weekHits(monday(d)) === 7) mark('week', d);
      }
    }
    const m = medsDay(d);
    if (m.due && bump('meds', m.ok === m.due, d) >= 7) mark('meds7', d);
    if (bump('food', foodItems(d).length > 0, d) >= 7) mark('food7', d);
    if (bump('water', waterOn(d) >= wg, d) >= 7) mark('water7', d);
  }
  for (const h of goals().hist || []) { if (h.steps >= 7000) mark('lvl3', h.from); if (h.steps >= 10000) mark('lvl6', h.from); }
  const ws = weights();
  if (ws.length) {
    const s0 = ws[0].kg, goal = profile().goal;
    for (const w of ws) {
      if (s0 - w.kg >= 1) mark('kg1', w.d);
      if (s0 - w.kg >= 5) mark('kg5', w.d);
      if (s0 - w.kg >= 10) mark('kg10', w.d);
      if (goal && goal < s0 && w.kg <= goal) mark('goalkg', w.d);
    }
    const wd = profile().weighDay || 1;
    const set = new Set(ws.filter(w => isoWd(w.d) === wd).map(w => w.d));
    for (const d of set) if ([1, 2, 3].every(i => set.has(addDays(d, -7 * i)))) mark('weigh4', d);
  }
  return got;
}
