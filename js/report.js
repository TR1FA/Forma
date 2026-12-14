// Mesečni izveštaj za lekara (PDF): masa, pritisak, terapija, koraci, san i puls, ishrana.
// PDF pravi telefon (jsPDF + Noto Sans za č ć š ž đ); ništa se ne šalje na server.
import * as S from './store.js';
import * as C from './calc.js';
import { sheet, toast, icon } from './ui.js';
import { today, isoWd, dShort, MONTHS, DAYS_SHORT, cap, range, parse, pad } from './util.js';
import { bpClass, bpList } from './views/body.js';

const load = src => new Promise((res, rej) => {
  if (document.querySelector(`script[src="${src}"]`)) return res();
  const s = document.createElement('script');
  s.src = src; s.onload = res; s.onerror = () => rej(new Error('PDF alat nije učitan (nema interneta?).'));
  document.head.appendChild(s);
});

// ---------------------------------------------------------------- izbor meseca
export function reportSheet() {
  const t = today(), [y, m] = t.split('-').map(Number);
  const opts = [];
  for (let i = 0; i < 12; i++) { const dt = new Date(y, m - 1 - i, 1); opts.push(`${dt.getFullYear()}-${pad(dt.getMonth() + 1)}`); }
  const first = S.dayKeys()[0] || t;
  const list = opts.filter(o => o >= first.slice(0, 7));
  sheet({
    title: 'Izveštaj za lekara',
    body: `<p class="lead">PDF sa pregledom za jedan mesec — možeš ga poslati porukom ili mejlom, ili odštampati.</p>
      <label class="fld"><span>Mesec</span><select name="mo">${(list.length ? list : [opts[0]]).map(o => `<option value="${o}">${cap(MONTHS[+o.slice(5) - 1])} ${o.slice(0, 4)}.</option>`).join('')}</select></label>
      <p class="hint">${icon('info')} Sadrži masu, pritisak, terapiju (koliko je uzeto od plana), korake, san i puls, ishranu i vodu. Pravi se na telefonu, ništa se ne šalje na server.</p>
      <button class="btn primary block" data-act="make">${icon('down')} Napravi PDF</button>`,
    async onAction(a, el, e, api) {
      if (a !== 'make') return;
      el.disabled = true; el.textContent = 'Pravim PDF…';
      try { await makePdf(api.$('[name=mo]').value); api.close(); }
      catch (err) { console.error(err); toast(err.message || 'PDF nije napravljen', 4500); el.disabled = false; el.textContent = 'Napravi PDF'; }
    },
  });
}

// ---------------------------------------------------------------- PDF
const f1 = (n, d = 1) => (n == null || !isFinite(n) ? '–' : (Math.round(n * 10 ** d) / 10 ** d).toFixed(d).replace('.', ','));
const f0 = n => (n == null || !isFinite(n) ? '–' : Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'));
const sgn = (n, d = 1) => (n > 0 ? '+' : n < 0 ? '−' : '') + f1(Math.abs(n), d);
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
const INK = [15, 23, 42], MUTED = [100, 116, 139], LINE = [226, 232, 240], SOFT = [244, 246, 249];
const COL = { w: hex('#8b5cf6'), s: hex('#16a34a'), m: hex('#db2777'), z: hex('#4f46e5'), k: hex('#ea580c'), v: hex('#0284c7'), good: hex('#15803d'), warn: hex('#b45309'), bad: hex('#dc2626') };

export async function makePdf(mo) {
  await Promise.all([load('lib/jspdf.umd.min.js'), load('lib/font-noto.js')]);
  const { jsPDF } = window.jspdf;
  const F = window.DJOK_FONTS;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.addFileToVFS('NS-R.ttf', F.r); doc.addFont('NS-R.ttf', 'NS', 'normal');
  doc.addFileToVFS('NS-B.ttf', F.b); doc.addFont('NS-B.ttf', 'NS', 'bold');
  const W = 210, M = 16, CW = W - 2 * M, BOTTOM = 280;
  let y = 0;

  const [Y, Mo] = mo.split('-').map(Number);
  const from = `${mo}-01`, last = `${mo}-${pad(new Date(Y, Mo, 0).getDate())}`;
  const to = last < today() ? last : today();
  const days = from <= to ? range(from, to) : [];
  const monthName = `${MONTHS[Mo - 1]} ${Y}.`;
  const p = C.profile();

  const T = (s, x, yy, o = {}) => {
    doc.setFont('NS', o.bold ? 'bold' : 'normal'); doc.setFontSize(o.size || 10); doc.setTextColor(...(o.color || INK));
    doc.text(String(s), x, yy, { align: o.align || 'left', maxWidth: o.max });
  };
  const ensure = h => { if (y + h > BOTTOM) { doc.addPage(); y = 18; } };
  const section = (title, color) => {
    ensure(22);
    y += 4;
    doc.setFillColor(...color); doc.roundedRect(M, y - 4.2, 2.2, 6, 1, 1, 'F');
    T(title, M + 5, y + 0.6, { size: 13.5, bold: true });
    y += 7;
  };
  const tiles = list => {
    ensure(20);
    const n = list.length, gap = 3, w = (CW - gap * (n - 1)) / n;
    list.forEach((t, i) => {
      const x = M + i * (w + gap);
      doc.setFillColor(...SOFT); doc.roundedRect(x, y, w, 17, 2.5, 2.5, 'F');
      T(t[0], x + 3.5, y + 7.2, { size: 13, bold: true, color: t[3] || INK });
      T(t[1], x + 3.5, y + 12.2, { size: 7.8, color: MUTED, max: w - 6 });
      if (t[2]) T(t[2], x + 3.5, y + 15.6, { size: 7, color: MUTED, max: w - 6 });
    });
    y += 21;
  };
  const table = (head, rows, widths, opts = {}) => {
    const rh = 6.2;
    const drawHead = () => {
      doc.setFillColor(...SOFT); doc.rect(M, y, CW, rh, 'F');
      let x = M;
      head.forEach((hd, i) => { T(hd, x + 2, y + 4.2, { size: 8, bold: true, color: MUTED, align: 'left' }); x += widths[i]; });
      y += rh;
    };
    ensure(rh * 3); drawHead();
    rows.forEach((r, ri) => {
      if (y + rh > BOTTOM) { doc.addPage(); y = 18; drawHead(); }
      let x = M;
      r.forEach((c, i) => {
        const cell = typeof c === 'object' && c ? c : { t: c };
        T(cell.t ?? '', x + 2, y + 4.3, { size: 8.8, bold: cell.b, color: cell.c || INK, max: widths[i] - 3 });
        x += widths[i];
      });
      doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.line(M, y + rh, M + CW, y + rh);
      y += rh;
      void ri;
    });
    y += opts.after ?? 4;
  };
  const note = s => { ensure(8); T(s, M, y + 3, { size: 8.5, color: MUTED, max: CW }); y += 7; };

  // vremenska osa: datumi u mesecu
  const xOf = (d, x0, w) => x0 + (days.length > 1 ? (days.indexOf(d) / (days.length - 1)) * w : w / 2);
  const lineChart = (pts, color, { h = 38, goal = null, dec = 1 } = {}) => {
    ensure(h + 8);
    const x0 = M + 12, w = CW - 14, top = y + 2;
    let lo = Math.min(...pts.map(q => q.v)), hi = Math.max(...pts.map(q => q.v));
    if (goal != null) { lo = Math.min(lo, goal); hi = Math.max(hi, goal); }
    const padv = Math.max(0.5, (hi - lo) * 0.15); lo -= padv; hi += padv;
    const yv = v => top + (1 - (v - lo) / (hi - lo)) * h;
    doc.setDrawColor(...LINE); doc.setLineWidth(0.2);
    for (let i = 0; i <= 3; i++) { const v = lo + ((hi - lo) * i) / 3; doc.line(x0, yv(v), x0 + w, yv(v)); T(f1(v, dec), x0 - 2, yv(v) + 1.2, { size: 6.5, color: MUTED, align: 'right' }); }
    if (goal != null) { doc.setDrawColor(...MUTED); doc.setLineDashPattern([1.2, 1.2], 0); doc.line(x0, yv(goal), x0 + w, yv(goal)); doc.setLineDashPattern([], 0); T(`cilj ${f1(goal, dec)}`, x0 + w, yv(goal) - 1.2, { size: 6.5, color: MUTED, align: 'right' }); }
    doc.setDrawColor(...color); doc.setLineWidth(0.7);
    for (let i = 1; i < pts.length; i++) doc.line(xOf(pts[i - 1].d, x0, w), yv(pts[i - 1].v), xOf(pts[i].d, x0, w), yv(pts[i].v));
    doc.setFillColor(...color);
    for (const q of pts) doc.circle(xOf(q.d, x0, w), yv(q.v), 0.9, 'F');
    for (const d of [days[0], days[Math.floor(days.length / 2)], days[days.length - 1]]) T(dShort(d), xOf(d, x0, w), top + h + 4.5, { size: 6.5, color: MUTED, align: 'center' });
    y = top + h + 8;
  };
  const barChart = (vals, color, { h = 34, goalOf = null, dec = 0 } = {}) => {
    ensure(h + 8);
    const x0 = M + 12, w = CW - 14, top = y + 2, n = days.length;
    const max = Math.max(1, ...vals.map(v => v || 0), ...(goalOf ? days.map(goalOf) : [0])) * 1.08;
    const yv = v => top + (1 - v / max) * h;
    doc.setDrawColor(...LINE); doc.setLineWidth(0.2);
    for (let i = 0; i <= 2; i++) { const v = (max * i) / 2; doc.line(x0, yv(v), x0 + w, yv(v)); T(v >= 1000 ? f1(v / 1000, 0) + 'k' : f1(v, dec), x0 - 2, yv(v) + 1.2, { size: 6.5, color: MUTED, align: 'right' }); }
    const slot = w / n, bw = Math.max(0.8, slot * 0.7);
    vals.forEach((v, i) => {
      if (!v) return;
      const ok = goalOf && v >= goalOf(days[i]);
      doc.setFillColor(...(goalOf && !ok ? mix(color, [255, 255, 255], 0.55) : color));
      doc.rect(x0 + slot * i + (slot - bw) / 2, yv(v), bw, yv(0) - yv(v), 'F');
    });
    if (goalOf) { doc.setDrawColor(...MUTED); doc.setLineDashPattern([1.2, 1.2], 0); days.forEach((d, i) => doc.line(x0 + slot * i, yv(goalOf(d)), x0 + slot * (i + 1), yv(goalOf(d)))); doc.setLineDashPattern([], 0); }
    days.forEach((d, i) => { if (i % 5 === 0 || i === n - 1) T(String(parse(d).getDate()), x0 + slot * i + slot / 2, top + h + 4.5, { size: 6.5, color: MUTED, align: 'center' }); });
    y = top + h + 8;
  };

  // ---------------- zaglavlje (preliv kao ikonica aplikacije)
  const g = [hex('#10b981'), hex('#0ea5e9'), hex('#6366f1')];
  for (let i = 0; i < 70; i++) {
    const t = i / 69, c = t < 0.55 ? mix(g[0], g[1], t / 0.55) : mix(g[1], g[2], (t - 0.55) / 0.45);
    doc.setFillColor(...c); doc.rect((W / 70) * i, 0, W / 70 + 0.3, 34, 'F');
  }
  T('ĐokApp · lični dnevnik zdravlja', M, 10, { size: 9, color: [255, 255, 255] });
  T('Mesečni izveštaj za lekara', M, 20, { size: 18, bold: true, color: [255, 255, 255] });
  T(cap(monthName), M, 28, { size: 11, color: [255, 255, 255] });
  const who = [p.name, p.born ? `${C.age(p)} god.` : '', p.sex === 'z' ? 'žensko' : 'muško', p.height ? `${p.height} cm` : ''].filter(Boolean);
  T(who.join(' · '), W - M, 20, { size: 10, bold: true, color: [255, 255, 255], align: 'right' });
  T(`period: ${dShort(from)}–${dShort(to)} ${Y}.`, W - M, 28, { size: 9, color: [255, 255, 255], align: 'right' });
  y = 44;

  if (!days.length) { T('Za ovaj mesec još nema podataka.', M, y); return save(doc, mo); }

  // ---------------- podaci
  const ws = C.weights();
  const wIn = ws.filter(w => w.d >= from && w.d <= to), wBefore = [...ws].reverse().find(w => w.d < from);
  const bps = bpList().filter(b => b.d >= from && b.d <= to).sort((a, b) => (a.d + (a.t || '') < b.d + (b.t || '') ? -1 : 1));
  const avg = a => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
  const steps = days.map(d => C.stepsOn(d));
  const sDays = steps.filter(v => v != null);
  const hits = days.filter((d, i) => steps[i] != null && steps[i] >= C.goalOn(d)).length;
  let due = 0, ok = 0;
  const perMed = new Map();
  for (const d of days) for (const x of C.dueOn(d)) {
    const r = perMed.get(x.med.id) || { med: x.med, due: 0, ok: 0, miss: [] };
    r.due++; due++;
    if (C.takenRec(d, x.med.id, x.slot)) { r.ok++; ok++; } else if (d < today()) r.miss.push(`${dShort(d)} ${x.slot}`);
    perMed.set(x.med.id, r);
  }
  const prn = new Map();
  for (const d of days) for (const x of C.prnList(d)) prn.set(x.id, (prn.get(x.id) || 0) + 1);
  const sleeps = days.map(C.sleepOn), hrs = days.map(C.hrOn).filter(v => v != null);
  const food = days.map(d => C.foodTotals(d)).filter(t => t.n);
  const water = days.map(C.waterOn).filter(Boolean);
  const wLast = wIn[wIn.length - 1], wRef = wIn.length > 1 ? wIn[0] : wBefore;

  // ---------------- sažetak
  section('Sažetak', hex('#0ea5e9'));
  tiles([
    [wLast ? `${f1(wLast.kg)} kg` : '–', 'masa (poslednje merenje)', wLast && wRef ? `${sgn(wLast.kg - wRef.kg)} kg od ${dShort(wRef.d)}` : '', COL.w],
    [bps.length ? `${f0(avg(bps.map(b => b.sys)))}/${f0(avg(bps.map(b => b.dia)))}` : '–', 'prosečan pritisak (mmHg)', bps.length ? `${bps.length} merenja` : 'nema merenja', COL.m],
    [due ? `${Math.round((ok / due) * 100)} %` : '–', 'terapija uzeta po planu', due ? `${ok} od ${due} doza` : 'nema terapije po planu', COL.good],
    [sDays.length ? f0(avg(sDays)) : '–', 'koraka dnevno (prosek)', sDays.length ? `cilj ispunjen ${hits}/${sDays.length} dana` : '', COL.s],
  ]);

  // ---------------- masa
  section('Telesna masa', COL.w);
  if (!wIn.length) note('U ovom mesecu nema merenja mase.');
  else {
    const bmi = C.bmi(wLast.kg, p.height), bc = C.bmiClass(bmi);
    note(`Merenja: ${wIn.length} · početak meseca ${wRef ? f1(wRef.kg) + ' kg (' + dShort(wRef.d) + ')' : '–'} · kraj ${f1(wLast.kg)} kg${bmi ? ` · BMI ${f1(bmi)} (${bc.t.toLowerCase()})` : ''}${p.goal ? ` · ciljna masa ${f1(p.goal)} kg` : ''}`);
    const pts = wIn.map(w => ({ d: w.d, v: w.kg }));
    if (pts.length >= 2) lineChart(pts, COL.w, { goal: p.goal && Math.abs(p.goal - wLast.kg) < 15 ? p.goal : null });
    let prev = wBefore;
    table(['Datum', 'Masa (kg)', 'Promena', 'Struk (cm)', 'Masti (%)', 'BMI'],
      wIn.map(w => { const r = [`${DAYS_SHORT[isoWd(w.d)]} ${dShort(w.d)}`, { t: f1(w.kg), b: true }, prev ? sgn(w.kg - prev.kg) : '', w.waist ? f1(w.waist) : '', w.fat ? f1(w.fat) : '', p.height ? f1(C.bmi(w.kg, p.height)) : '']; prev = w; return r; }),
      [32, 28, 26, 30, 28, 34]);
  }

  // ---------------- pritisak
  section('Krvni pritisak i puls', COL.m);
  if (!bps.length) note('U ovom mesecu nema merenja pritiska.');
  else {
    const sys = bps.map(b => b.sys), dia = bps.map(b => b.dia), pul = bps.map(b => b.pulse).filter(Boolean);
    note(`Merenja: ${bps.length} · prosek ${f0(avg(sys))}/${f0(avg(dia))} mmHg · najviši ${Math.max(...sys)}/${Math.max(...dia)} · najniži ${Math.min(...sys)}/${Math.min(...dia)}${pul.length ? ` · puls prosek ${f0(avg(pul))}` : ''} · kategorije po ESH smernicama`);
    table(['Datum', 'Vreme', 'Sistolni', 'Dijastolni', 'Puls', 'Kategorija (ESH)'],
      bps.map(b => { const c = bpClass(b.sys, b.dia); return [`${DAYS_SHORT[isoWd(b.d)]} ${dShort(b.d)}`, b.t || '', { t: String(b.sys), b: true }, { t: String(b.dia), b: true }, b.pulse ? String(b.pulse) : '', { t: c.t, c: COL[c.c] }]; }),
      [30, 18, 22, 24, 18, 66]);
  }

  // ---------------- terapija
  section('Terapija i suplementi', COL.good);
  const all = C.meds();
  if (!all.length) note('Plan terapije nije unet.');
  else {
    const sched = m => m.freq === 'prn' ? 'po potrebi' : `${m.freq === 'days' ? (m.days || []).map(i => DAYS_SHORT[i]).join(', ') : 'svaki dan'} · ${C.slotsOf(m).join(', ')}`;
    table(['Naziv', 'Vrsta', 'Doza', 'Raspored', 'Uzeto', '%'],
      all.map(m => {
        const r = perMed.get(m.id);
        const pct = r && r.due ? Math.round((r.ok / r.due) * 100) : null;
        return [{ t: m.name, b: true }, m.kind === 'supl' ? 'suplement' : 'lek', m.dose || '', sched(m), m.freq === 'prn' ? `${prn.get(m.id) || 0}×` : r ? `${r.ok}/${r.due}` : '–', pct == null ? '' : { t: `${pct} %`, b: true, c: pct >= 90 ? COL.good : pct >= 70 ? COL.warn : COL.bad }];
      }), [44, 20, 30, 52, 16, 16]);
    const missed = [...perMed.values()].filter(r => r.miss.length);
    if (missed.length) for (const r of missed) note(`Propušteno — ${r.med.name}: ${r.miss.slice(0, 14).join(', ')}${r.miss.length > 14 ? ` … (+${r.miss.length - 14})` : ''}`);
  }

  // ---------------- koraci
  section('Koraci i kretanje', COL.s);
  if (!sDays.length) note('U ovom mesecu nema podataka o koracima.');
  else {
    const best = days.reduce((b, d, i) => (steps[i] != null && (!b || steps[i] > b.v) ? { d, v: steps[i] } : b), null);
    const km = days.reduce((s, d, i) => s + (steps[i] ? C.kmOf(steps[i], S.rec(d, 'steps')) : 0), 0);
    note(`Prosek ${f0(avg(sDays))} koraka dnevno · ukupno ${f0(sDays.reduce((a, b) => a + b, 0))} (${f1(km)} km) · cilj ispunjen ${hits} od ${sDays.length} dana · najviše ${f0(best.v)} (${dShort(best.d)})`);
    barChart(steps, COL.s, { goalOf: C.goalOn });
  }

  // ---------------- san i puls
  if (sleeps.some(v => v != null) || hrs.length) {
    section('San i puls u mirovanju', COL.z);
    const sl = sleeps.filter(v => v != null);
    note(`${sl.length ? `San: prosek ${f1(avg(sl))} h (${sl.length} noći), najkraće ${f1(Math.min(...sl))} h, najduže ${f1(Math.max(...sl))} h · ` : ''}${hrs.length ? `puls u mirovanju: prosek ${f0(avg(hrs))}, raspon ${Math.min(...hrs)}–${Math.max(...hrs)} otk./min` : ''}`);
    if (sl.length >= 3) barChart(sleeps.map(v => v || 0), COL.z, { goalOf: () => C.SLEEP_GOAL, dec: 0, h: 28 });
  }

  // ---------------- ishrana i voda
  if (food.length || water.length) {
    section('Ishrana i voda', COL.k);
    tiles([
      [food.length ? f0(avg(food.map(t => t.kcal))) : '–', 'kcal dnevno (prosek)', food.length ? `${food.length} dana upisano · cilj ${f0(C.kcalGoal())}` : '', COL.k],
      [food.length ? `${f0(avg(food.map(t => t.p)))} g` : '–', 'proteini dnevno', '', INK],
      [food.length ? `${f0(avg(food.map(t => t.c)))} / ${f0(avg(food.map(t => t.f)))} g` : '–', 'ugljeni hidrati / masti', '', INK],
      [water.length ? `${f1(avg(water) / 1000)} l` : '–', 'voda dnevno (prosek)', water.length ? `${water.length} dana upisano` : '', COL.v],
    ]);
  }
  return save(doc, mo);
}

function save(doc, mo) {
  const n = doc.getNumberOfPages(), made = new Date();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.line(16, 287, 194, 287);
    doc.setFont('NS', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...MUTED);
    doc.text(`ĐokApp · napravljeno ${made.getDate()}. ${made.getMonth() + 1}. ${made.getFullYear()}. · podatke unosi korisnik, informativno — ne zamenjuje lekarski pregled`, 16, 291.5);
    doc.text(`${i} / ${n}`, 194, 291.5, { align: 'right' });
  }
  const name = `ĐokApp izveštaj ${mo}.pdf`;
  const blob = doc.output('blob');
  const file = new File([blob], name, { type: 'application/pdf' });
  const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
  // deljenje traži svež dodir (iPhone), zato posle pravljenja PDF-a nudimo dugme
  sheet({
    title: 'PDF je spreman', cls: 'small',
    body: `<p class="lead">📄 <b>${name}</b> · ${n} ${n === 1 ? 'strana' : n < 5 ? 'strane' : 'strana'}</p>
      ${canShare ? `<button class="btn primary block" data-act="share">${icon('up')} Pošalji ili sačuvaj (Podeli)</button>` : ''}
      <button class="btn ${canShare ? 'soft' : 'primary'} block" data-act="open">${icon('down')} Otvori PDF</button>`,
    onAction(a, el, e, api) {
      if (a === 'share') navigator.share({ files: [file], title: name }).then(() => api.close()).catch(err => { if (err.name !== 'AbortError') openBlob(blob, name); });
      if (a === 'open') { openBlob(blob, name); api.close(); }
    },
  });
}
function openBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  toast('PDF je napravljen ✓');
}
