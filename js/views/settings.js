// Podešavanja — profil, ciljevi, Apple Zdravlje (prečica), obaveštenja, izgled, rezervna kopija, nalog.
import * as S from '../store.js';
import * as C from '../calc.js';
import * as cloud from '../cloud.js';
import { icon, sheet, toast, confirmBox, seg } from '../ui.js';
import { today, fmt, fmt1, num, esc, DAYS, cap, range } from '../util.js';
import { VERSION } from '../version.js';

const sel = (name, opts, val) => `<select name="${name}">${opts.map(([v, t]) => `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
const sw = (name, on, label, sub = '') => `<label class="switch"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}><span>${label}${sub ? `<small>${sub}</small>` : ''}</span></label>`;

export function applyTheme() {
  const t = C.settings().theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  const dark = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0b0f14' : '#f3f5f8');
}

function body() {
  const p = C.profile(), g = C.goals(), st = C.settings(), r = st.rem;
  const me = cloud.member();
  const kg = C.currentKg();
  const bmr = C.bmr(), tdee = C.tdee();
  const goalNow = C.goalNow();
  const fc = C.fastCfg();
  const levelOpts = [...new Set([...C.LEVELS, goalNow])].sort((a, b) => a - b).map(v => [v, `${fmt(v)} koraka${C.LEVELS.includes(v) ? ` — nivo ${C.LEVELS.indexOf(v) + 1}` : ''}`]);
  return `
  <h3 class="sub">${icon('sliders')} Profil</h3>
  <div class="grid2">
    <label class="fld"><span>Ime</span><input name="p.name" value="${esc(p.name)}"></label>
    <label class="fld"><span>Pol</span>${sel('p.sex', [['m', 'muški'], ['z', 'ženski']], p.sex)}</label>
    <label class="fld"><span>Godina rođenja</span><input name="p.born" inputmode="numeric" value="${p.born || ''}"></label>
    <label class="fld"><span>Visina (cm)</span><input name="p.height" inputmode="numeric" value="${p.height || ''}"></label>
    <label class="fld"><span>Ciljna masa (kg)</span><input name="p.goal" inputmode="decimal" value="${p.goal ? fmt1(p.goal) : ''}"></label>
    <label class="fld"><span>Dan merenja</span>${sel('p.weighDay', [1, 2, 3, 4, 5, 6, 7].map(i => [i, cap(DAYS[i])]), p.weighDay)}</label>
  </div>
  <label class="fld"><span>Tempo</span>${sel('p.rate', C.RATES.map(x => [x.v, x.t]), p.rate)}</label>
  <label class="fld"><span>Aktivnost (bez računanja koraka)</span>${sel('p.activity', C.ACTIVITY.map(x => [x.v, x.t]), p.activity)}</label>
  <p class="hint">${icon('info')} ${bmr ? `Bazalni metabolizam ${fmt(bmr)} kcal · potrošnja ~${fmt(tdee)} kcal · dnevni cilj <b>${fmt(C.kcalGoal())} kcal</b> (Mifflin-St Jeor${kg ? `, masa ${fmt1(kg)} kg` : ''}).` : 'Upiši visinu i prvu masu da aplikacija izračuna dnevne kalorije.'}</p>

  <h3 class="sub">${icon('trophy')} Ciljevi</h3>
  <label class="fld"><span>Dnevni cilj koraka</span>${sel('g.steps', levelOpts, goalNow)}</label>
  ${sw('g.auto', g.auto !== false, 'Automatsko napredovanje', `${C.LEVEL_UP_DAYS} od 7 dana ispunjen cilj → od ponedeljka sledeći nivo`)}
  <div class="grid2">
    <label class="fld"><span>Voda dnevno</span>${sel('g.water', [[1500, '1,5 l'], [2000, '2 l'], [2500, '2,5 l'], [3000, '3 l'], [3500, '3,5 l']], g.water)}</label>
    <label class="fld"><span>Kalorije (prazno = automatski)</span><input name="g.kcal" inputmode="numeric" placeholder="${fmt(C.kcalGoal())}" value="${g.kcal || ''}"></label>
  </div>
  ${sw('s.stepKcal', st.stepKcal, 'Dodaj kalorije od koraka', 'koraci preko 4.000 povećavaju dnevni budžet hrane')}

  <h3 class="sub">${icon('clock')} Post</h3>
  ${sw('f.on', fc.on, 'Tajmer posta na ekranu Danas', 'od poslednjeg upisanog obroka; noćni post duži od plana donosi +' + C.XP.fast + ' XP')}
  <label class="fld"><span>Plan</span>${sel('f.plan', C.FAST_PLANS.map(h => [h, `${h}:${24 - h} — ${h} h posta, ${24 - h} h za obroke${h === 16 ? ' (najčešći)' : ''}`]), fc.plan)}</label>

  <h3 class="sub">${icon('phone')} Apple Zdravlje</h3>
  <button class="btn soft block" data-act="health">${icon('steps')} Koraci, masa, san i puls iz Apple Zdravlja</button>

  <h3 class="sub">${icon('bell')} Obaveštenja</h3>
  ${me ? `<div class="push-state" id="push-state"><span class="muted">Proveravam…</span></div>
  ${sw('r.meds', r.meds, 'Lekovi i suplementi', 'u zadato vreme')}
  ${sw('r.medsLate', r.medsLate, 'Podsetnik ako nije označeno', '90 minuta posle')}
  <div class="row-sw">${sw('r.weigh', r.weigh, 'Merenje mase', `na dan merenja (${DAYS[p.weighDay || 1]})`)}<input type="time" name="r.weighAt" value="${r.weighAt}"></div>
  <div class="row-sw">${sw('r.steps', r.steps, 'Koraci', 'ako cilj još nije ispunjen')}<input type="time" name="r.stepsAt" value="${r.stepsAt}"></div>
  ${sw('r.weekly', r.weekly, 'Nedeljni izveštaj', 'ponedeljkom u 9:00')}
  ${sw('r.fast', r.fast, 'Kraj posta', 'kad prođe plan (ako je tajmer uključen)')}` : '<p class="muted">Obaveštenja rade uz nalog (prijava).</p>'}

  <h3 class="sub">${icon('sun')} Izgled</h3>
  ${seg('theme', [['auto', 'Kao telefon'], ['light', 'Svetla'], ['dark', 'Tamna']], st.theme)}

  <h3 class="sub">${icon('down')} Podaci</h3>
  <div class="grid2"><button class="btn soft" data-act="export">${icon('down')} Rezervna kopija</button><button class="btn soft" data-act="import">${icon('up')} Vrati iz kopije</button></div>
  <button class="btn soft block" data-act="csv">${icon('chart')} Tabela za Excel (CSV)</button>
  <button class="btn soft block" data-act="report">📄 Izveštaj za lekara (PDF)</button>
  <input type="file" accept=".json,application/json" hidden id="imp-file">
  ${me ? `<p class="muted small">${icon('refresh')} Nalog: <b>${esc(me.name)}</b> · sinhronizacija: ${({ ok: 'u redu', sync: 'u toku', offline: 'nema interneta', error: 'greška', off: '—' })[cloud.syncStatus()]}${cloud.lastSyncAt() ? ' · ' + cloud.lastSyncAt().toLocaleTimeString('sr-RS', { hour: '2-digit', minute: '2-digit' }) : ''}</p>
  <div class="grid2"><button class="btn ghost" data-act="pw">Promeni šifru</button><button class="btn ghost danger-t" data-act="logout">${icon('out')} Odjava</button></div>`
  : cloud.configured() ? `<button class="btn primary block" data-act="login">Prijavi se (podaci na svim uređajima)</button>` : ''}
  <p class="muted small center">ĐokApp ${VERSION} · podaci su samo tvoji</p>`;
}

export function settingsSheet() {
  const s = sheet({
    title: 'Podešavanja', cls: 'tall', body: body(),
    onInput(t, e, api) {
      if (e.type !== 'change' || !t.name) return;
      const [grp, key] = t.name.split('.');
      const v = t.type === 'checkbox' ? t.checked : t.value;
      if (grp === 'p') {
        const val = ['born', 'height', 'goal'].includes(key) ? num(v) : ['rate', 'activity'].includes(key) ? +v : key === 'weighDay' ? +v : v.trim();
        if (key === 'height' && val != null && (val < 100 || val > 250)) return toast('Visina u centimetrima, npr. 182');
        S.setCfg('profile', { [key]: val });
      } else if (grp === 'g') {
        if (key === 'steps') { C.setStepGoal(+v); toast(`Dnevni cilj: ${fmt(+v)} koraka`); }
        else S.setCfg('goals', { [key]: key === 'kcal' ? (num(v) || null) : key === 'water' ? +v : v });
      } else if (grp === 's') S.setCfg('settings', { [key]: v });
      else if (grp === 'f') S.setCfg('fast', { [key]: key === 'plan' ? +v : v });
      else if (grp === 'r') S.setCfg('settings', { rem: { ...C.settings().rem, [key]: v } });
      if (grp === 'p' || grp === 'g') { const sc = api.body.scrollTop; api.set(body()); api.body.scrollTop = sc; pushState(api); }
    },
    onAction(a, el, e, api) {
      if (a === 'seg' && el.dataset.name === 'theme') {
        S.setCfg('settings', { theme: el.dataset.v }); applyTheme();
        api.$$('.seg button').forEach(b => b.classList.toggle('on', b.dataset.v === el.dataset.v));
        return;
      }
      if (a === 'health') return healthSheet();
      if (a === 'report') return import('../report.js').then(m => m.reportSheet());
      if (a === 'push-on') return cloud.enablePush().then(() => { toast('Obaveštenja su uključena 🔔'); pushState(api); }).catch(err => toast(err.message, 5000));
      if (a === 'push-off') return cloud.unsubscribePush().then(() => pushState(api));
      if (a === 'push-test') return cloud.testPush().then(r => toast(r.sent ? 'Poslato — stiže za par sekundi' : 'Nema prijavljenih uređaja')).catch(err => toast(err.message));
      if (a === 'export') return download(`ĐokApp rezervna kopija ${today()}.json`, S.exportJSON(), 'application/json');
      if (a === 'csv') return download(`ĐokApp ${today()}.csv`, csv(), 'text/csv');
      if (a === 'import') { const f = api.$('#imp-file'); f.onchange = () => readImport(f.files[0], api); f.click(); return; }
      if (a === 'pw') return passwordSheet();
      if (a === 'login') { api.close(); localStorage.removeItem('forma.local'); location.reload(); return; }
      if (a === 'logout') return confirmBox('Odjaviti se sa ovog uređaja? Podaci ostaju na serveru.', 'Odjavi se').then(ok => { if (ok) { api.close(); cloud.logout(); } });
    },
  });
  pushState(s);
  return s;
}

async function pushState(api) {
  const el = api.$('#push-state');
  if (!el) return;
  const st = await cloud.pushState();
  el.innerHTML = st === 'on' ? `<span class="status good">✓ uključena na ovom uređaju</span><button class="btn ghost sm" data-act="push-test">Probno</button><button class="btn ghost sm" data-act="push-off">Isključi</button>`
    : st === 'denied' ? `<span class="status bad">! blokirana</span><small class="muted">Uključi ih u Podešavanjima iPhone-a → Obaveštenja → ĐokApp.</small>`
    : st === 'unsupported' ? `<small class="muted">Na iPhone-u: Podeli → <b>Dodaj na početni ekran</b>, otvori ĐokApp sa ikonice, pa ovde uključi obaveštenja.</small>`
    : `<button class="btn primary sm" data-act="push-on">${icon('bell')} Uključi obaveštenja na ovom uređaju</button>`;
}

function download(name, text, type) {
  const blob = new Blob([type === 'text/csv' ? '﻿' + text : text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function readImport(file, api) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => { try { const n = S.importJSON(r.result); toast(`Vraćeno ${n} zapisa`); api.set(body()); } catch (e) { toast(e.message, 4000); } };
  r.readAsText(file);
}
function csv() {
  const days = S.dayKeys();
  if (!days.length) return '';
  const head = ['Datum', 'Koraci', 'Cilj koraka', 'Voda (ml)', 'Masa (kg)', 'Struk (cm)', 'Kalorije', 'Proteini (g)', 'Ugljeni hidrati (g)', 'Masti (g)', 'Terapija uzeta', 'Terapija po planu', 'Pritisak', 'San (h)', 'Puls u miru'];
  const n1 = v => (v == null || v === '' ? '' : String(Math.round(v * 10) / 10).replace('.', ','));
  const rows = range(days[0], today()).map(d => {
    const w = S.rec(d, 'w'), t = C.foodTotals(d), m = C.medsDay(d);
    const bp = Object.entries(S.day(d)).filter(([k, v]) => k.startsWith('bp:') && v && !v.del).map(([, v]) => `${v.sys}/${v.dia}`).join(' ');
    return [d, C.stepsOn(d) ?? '', C.goalOn(d), C.waterOn(d) || '', n1(w?.kg), n1(w?.waist), t.n ? Math.round(t.kcal) : '', t.n ? n1(t.p) : '', t.n ? n1(t.c) : '', t.n ? n1(t.f) : '', m.due ? m.ok : '', m.due || '', bp, n1(C.sleepOn(d)), C.hrOn(d) ?? ''];
  });
  return [head, ...rows].map(r => r.join(';')).join('\r\n');
}

export function passwordSheet(forced = false) {
  return sheet({
    title: forced ? 'Postavi svoju šifru' : 'Promeni šifru', cls: forced ? 'small' : '',
    body: `${forced ? '<p class="lead">Ovo je prva prijava — izaberi svoju šifru (najmanje 8 znakova).</p>' : ''}
      <label class="fld"><span>Nova šifra</span><input type="password" name="pw" autocomplete="new-password"></label>
      <label class="fld"><span>Ponovi šifru</span><input type="password" name="pw2" autocomplete="new-password"></label>
      <button class="btn primary block" data-act="save">Sačuvaj šifru</button>`,
    onAction(a, el, e, api) {
      if (a !== 'save') return;
      const pw = api.$('[name=pw]').value, pw2 = api.$('[name=pw2]').value;
      if (pw.length < 8) return toast('Najmanje 8 znakova');
      if (pw !== pw2) return toast('Šifre se ne poklapaju');
      cloud.changePassword(pw).then(() => { api.close(); toast('Šifra je promenjena ✓'); }).catch(err => toast(err.message, 4000));
    },
  });
}

// ---------------------------------------------------------------- Apple Zdravlje
export function healthSheet() {
  const me = cloud.member();
  if (!me) return toast('Za Apple Zdravlje treba nalog (prijava).', 3500);
  let token = me.step_token || '';
  const link = () => `${cloud.fnUrl()}?t=${token}`;
  const s = sheet({
    title: 'Koraci iz Apple Zdravlja', cls: 'tall',
    body: `<p class="lead">iPhone ne dozvoljava veb aplikacijama da same čitaju Zdravlje. Zato jednom napraviš <b>prečicu</b> u aplikaciji <b>Prečice</b> (Shortcuts) — ona pročita korake i pošalje ih Formi, sama, više puta dnevno.</p>
      <h3 class="sub">Tvoj lični link</h3>
      <div class="codebox" id="lnk">${esc(link())}</div>
      <div class="grid2"><button class="btn primary" data-act="copy">${icon('copy')} Kopiraj link</button><button class="btn soft" data-act="check">${icon('check')} Proveri link</button></div>
      <p class="hint">${icon('info')} Link je kao šifra — ne deli ga. Ako procuri, napravi novi ključ (dole) i zameni link u prečici.</p>

      <h3 class="sub">1. Napravi prečicu „Forma koraci"</h3>
      <ol class="steps-list">
        <li>Otvori <b>Prečice</b> → <b>+</b> (nova prečica) → nazovi je <b>Forma koraci</b>.</li>
        <li><b>Find Health Samples</b>: <i>Type is</i> <b>Steps</b>, filter <b>Start Date is today</b>, <i>Group by</i> <b>Day</b>.</li>
        <li><b>Calculate Statistics</b> → <b>Sum</b> of Health Samples.</li>
        <li><b>Round</b> → Sum to <b>Integer</b>.</li>
        <li><b>Get Contents of URL</b> ← ovo šalje korake, bez ove radnje ništa ne stiže! Dodirni plavo polje <i>URL</i> i nalepi link. Posle ključa ništa ne dopisuj.</li>
        <li>Na toj radnji dodirni strelicu <b>›</b> desno: <i>Method</i> → <b>POST</b>, <i>Request Body</i> → <b>JSON</b>.</li>
        <li><b>Add new field</b> → <b>Number</b>. U <i>Key</i> upiši <b>s</b>, a u polje za broj ubaci promenljivu <b>Rounded Number</b> iz trake iznad tastature (postane plavi „balončić"). Broj ne ide u link: tamo ga iPhone piše sa razmakom („1 495"), a takav link server odbija sa „400 Bad Request".</li>
        <li>Opciono <b>Show Notification</b>: obriši tekst i ubaci samo promenljivu <b>Contents of URL</b> — link ovde <b>ne</b> ide.</li>
        <li>Pokreni ▶︎ i dozvoli pristup Zdravlju i slanje (<i>Always Allow</i>). Stiže obaveštenje „👣 6.432 koraka · …".</li>
      </ol>
      <div class="codebox">Find Health Samples (Steps, today, Day)<br>↓ Calculate the Sum of Health Samples<br>↓ Round Sum to Integer<br>↓ Get Contents of URL: …forma?t=…<br>&nbsp;&nbsp;&nbsp;Method POST · Request Body JSON · s = [Rounded Number]<br>↓ Show Notification: [Contents of URL]</div>
      <h3 class="sub">2. Neka radi sama</h3>
      <ol class="steps-list">
        <li>Prečice → <b>Automation</b> → <b>+</b> → <b>Time of Day</b> → npr. <b>12:00</b>, <i>Daily</i>.</li>
        <li>Izaberi <b>Run Immediately</b> (bez pitanja), radnja: <b>Run Shortcut</b> → <b>Forma koraci</b>.</li>
        <li>Napravi još par: <b>16:00, 19:00, 22:00 i 23:55</b>. Poslednja upisuje konačan broj za taj dan.</li>
      </ol>
      <p class="hint">${icon('info')} Proveri jednom da broj u Formi odgovara broju u aplikaciji Zdravlje. Ako je skoro duplo veći (iPhone + Apple Watch broje isto), u koraku 2 dodaj filter <b>Source</b> → <b>is</b> → izaberi samo jedan uređaj.</p>
      <h3 class="sub">3. Više podataka (opciono)</h3>
      <p class="lead">U istoj prečici, pre „Get Contents of URL", dodaj još „Find Health Samples" i u JSON još po jedno polje <b>Number</b>:</p>
      <ul class="steps-list">
        <li><b>kg</b> — masa sa pametne vage: <i>Type</i> <b>Weight</b>, <i>Sort by</i> Start Date, <i>Order</i> Latest First, <i>Limit</i> 1.</li>
        <li><b>hr</b> — puls u mirovanju: <i>Type</i> <b>Resting Heart Rate</b>, Latest First, Limit 1.</li>
        <li><b>kcal</b> — aktivne kalorije: <i>Type</i> <b>Active Energy</b>, Start Date is today → <b>Calculate Statistics → Sum</b>.</li>
        <li><b>sleep</b> — san u satima ili minutima (7,5 ili 450). Ako je to komplikovano, san upiši ručno ujutru (Masa → San i puls).</li>
      </ul>
      <p class="hint">${icon('info')} Ručno upisana masa ili san imaju prednost — prečica ih ne prepisuje.</p>
      <button class="btn ghost danger-t block" data-act="new">${icon('refresh')} Napravi novi ključ (stari link prestaje da radi)</button>`,
    async onAction(a, el, e, api) {
      if (a === 'copy') {
        try { await navigator.clipboard.writeText(link()); toast('Link je kopiran ✓'); }
        catch (err) { const r = document.createRange(); r.selectNodeContents(api.$('#lnk')); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(r); toast('Označeno — kopiraj ručno'); }
      }
      if (a === 'check') {
        try {
          const r = await fetch(`${cloud.fnUrl()}?t=${token}`);
          const t = await r.text();
          toast(/Ključ je ispravan/.test(t) ? '✓ Link radi — prečica može da šalje korake.' : /Nepoznat ključ/.test(t) ? '✗ Ključ ne važi — napravi novi.' : t, 4000);
        } catch (err) { toast('Nema veze sa serverom.'); }
      }
      if (a === 'new') {
        if (!(await confirmBox('Napraviti novi ključ? Stari link u prečici više neće raditi — moraćeš da ga zameniš.', 'Novi ključ'))) return;
        try { token = await cloud.newStepToken(); api.$('#lnk').textContent = link(); toast('Novi ključ je spreman — kopiraj link u prečicu.'); } catch (err) { toast(err.message); }
      }
    },
  });
  if (!token) cloud.stepToken().then(t => { token = t || ''; s.$('#lnk').textContent = link(); }).catch(() => {});
  return s;
}
