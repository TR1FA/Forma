// Ulaz: prijava, prvo podešavanje profila.
import * as S from '../store.js';
import * as C from '../calc.js';
import * as cloud from '../cloud.js';
import { icon, toast, seg } from '../ui.js';
import { today, num, DAYS, cap, fmt } from '../util.js';

const logo = `<img class="gate-logo" src="icons/icon-192.png" alt="" width="84" height="84">`;

export function loginView() {
  const last = localStorage.getItem('forma.lastName') || '';
  return `<div class="gate">${logo}<h1>ĐokApp</h1><p class="muted">Masa · koraci · hrana · lekovi</p>
    <form class="card" data-form="login">
      <label class="fld"><span>Ime</span><input name="name" autocomplete="username" value="${last}" placeholder="Tvoje ime" required></label>
      <label class="fld"><span>Šifra</span><input type="password" name="pw" autocomplete="current-password" required></label>
      <button class="btn primary block" type="submit">Prijavi se</button>
      <p class="err" hidden></p>
    </form>
    <button class="link" data-act="local">Koristi bez naloga (podaci samo na ovom uređaju)</button></div>`;
}

let ob = { sex: 'm', steps: 5000 };
export function onboardView() {
  const p = C.profile();
  return `<div class="gate wide">${logo}<h1>Hajde da podesimo</h1><p class="muted">Par podataka da aplikacija izračuna dnevne kalorije, BMI i razdaljinu. Sve možeš kasnije da promeniš u Podešavanjima.</p>
    <form class="card" data-form="onboard">
      <label class="fld"><span>Ime</span><input name="name" value="${p.name || cloud.member()?.name || ''}" required></label>
      ${seg('sex', [['m', 'Muškarac'], ['z', 'Žena']], ob.sex)}
      <div class="grid2">
        <label class="fld"><span>Godina rođenja</span><input name="born" inputmode="numeric" placeholder="npr. 1988" value="${p.born || ''}"></label>
        <label class="fld"><span>Visina (cm)</span><input name="height" inputmode="numeric" placeholder="npr. 182" value="${p.height || ''}" required></label>
        <label class="fld"><span>Masa danas (kg)</span><input name="kg" inputmode="decimal" placeholder="npr. 94,5" value=""></label>
        <label class="fld"><span>Ciljna masa (kg)</span><input name="goal" inputmode="decimal" placeholder="npr. 85" value="${p.goal || ''}"></label>
      </div>
      <label class="fld"><span>Tempo</span><select name="rate">${C.RATES.map(r => `<option value="${r.v}" ${r.v === 0.5 ? 'selected' : ''}>${r.t}</option>`).join('')}</select></label>
      <label class="fld"><span>Aktivnost</span><select name="activity">${C.ACTIVITY.map(a => `<option value="${a.v}" ${a.v === 1.375 ? 'selected' : ''}>${a.t}</option>`).join('')}</select></label>
      <label class="fld"><span>Dan merenja</span><select name="weighDay">${[1, 2, 3, 4, 5, 6, 7].map(i => `<option value="${i}" ${i === 1 ? 'selected' : ''}>${cap(DAYS[i])}</option>`).join('')}</select></label>
      <h3 class="sub">${icon('steps')} Početni cilj koraka</h3>
      ${seg('steps', [[5000, '5.000'], [6000, '6.000'], [7000, '7.000'], [8000, '8.000'], [10000, '10.000']], ob.steps)}
      <p class="hint">${icon('trophy')} Igra: kad ispuniš cilj bar ${C.LEVEL_UP_DAYS} dana u nedelji, od ponedeljka cilj raste na sledeći nivo (5.000 → 6.000 → 7.000 … → 10.000 → 15.000).</p>
      <button class="btn primary block" type="submit">Kreni ${icon('right')}</button>
    </form></div>`;
}

export const gateActions = {
  local: () => cloud.useLocal(),
  seg: el => { ob[el.dataset.name] = el.dataset.name === 'steps' ? +el.dataset.v : el.dataset.v; el.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === el)); },
};

export async function submit(form) {
  const f = Object.fromEntries(new FormData(form));
  if (form.dataset.form === 'login') {
    const err = form.querySelector('.err');
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true; err.hidden = true;
    try { await cloud.login(f.name, f.pw); } catch (e) { err.textContent = e.message; err.hidden = false; } finally { btn.disabled = false; }
    return;
  }
  if (form.dataset.form === 'onboard') {
    const height = num(f.height), kg = num(f.kg), goal = num(f.goal), born = num(f.born);
    if (!height || height < 100 || height > 250) return toast('Upiši visinu u centimetrima');
    if (kg != null && (kg < 25 || kg > 400)) return toast('Masa u kilogramima, npr. 94,5');
    S.setCfg('profile', { name: f.name.trim(), sex: ob.sex, born: born || null, height, goal: goal || null, rate: +f.rate, activity: +f.activity, weighDay: +f.weighDay }, { silent: true });
    if (!(C.goals().hist || []).length) C.setStepGoal(ob.steps);
    if (kg && !S.rec(today(), 'w')) S.put(today(), 'w', { kg: Math.round(kg * 10) / 10, src: 'ruka' }, { silent: true });
    S.commit();
    toast(`Spremno! Dnevni cilj: ${fmt(ob.steps)} koraka i ${fmt(C.kcalGoal())} kcal.`, 4000);
  }
}
