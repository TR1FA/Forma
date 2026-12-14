// ĐokApp — ulaz aplikacije: navigacija, prijava, osvežavanje ekrana, proslave.
import * as S from './store.js';
import * as C from './calc.js';
import * as cloud from './cloud.js';
import * as charts from './charts.js';
import { icon, toast, confetti, closeAll } from './ui.js';
import { fmt, today } from './util.js';
import * as Today from './views/today.js';
import * as Food from './views/food.js';
import * as Steps from './views/steps.js';
import * as Body from './views/body.js';
import * as Meds from './views/meds.js';
import { settingsSheet, applyTheme, passwordSheet } from './views/settings.js';
import { loginView, onboardView, gateActions, submit } from './views/gate.js';

const VIEWS = { danas: Today, hrana: Food, koraci: Steps, masa: Body, lekovi: Meds };
const TABS = [['danas', 'home', 'Danas'], ['hrana', 'food', 'Hrana'], ['koraci', 'steps', 'Koraci'], ['masa', 'scale', 'Masa'], ['lekovi', 'pill', 'Lekovi']];
const app = { route: 'danas', params: {}, gate: null };
const $view = document.getElementById('view');
const $top = document.getElementById('topbar');
const $tabs = document.getElementById('tabbar');
let raf = 0, lastDay = today(), pwAsked = false, shown = null;

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  app.route = VIEWS[path] ? path : 'danas';
  app.params = Object.fromEntries(new URLSearchParams(qs || ''));
}
function go(route, params = {}) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null)).toString();
  const h = `#/${route}${qs ? '?' + qs : ''}`;
  if (location.hash === h) { parseHash(); render(); } else location.hash = h;
  window.scrollTo({ top: 0 });
}

function gate() {
  if (cloud.configured() && !cloud.member() && !cloud.localOnly()) return 'login';
  if (!C.isSetUp()) return 'onboard';
  return null;
}

function syncDot() {
  if (!cloud.member()) return '';
  const st = cloud.syncStatus();
  const t = { ok: 'Sinhronizovano', sync: 'Sinhronizujem…', offline: 'Bez interneta — čuvam na telefonu', error: 'Greška sinhronizacije — pokušavam ponovo', off: '' }[st];
  return `<span class="sync ${st}" title="${t}" aria-label="${t}"></span>`;
}

function render() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    const g = gate();
    app.gate = g;
    document.body.classList.toggle('gated', !!g);
    if (g) {
      $top.innerHTML = '';
      $tabs.innerHTML = '';
      const html = g === 'login' ? loginView() : onboardView();
      if ($view.dataset.gate !== g) { $view.innerHTML = html; $view.dataset.gate = g; }
      return;
    }
    delete $view.dataset.gate;
    const v = VIEWS[app.route];
    app.enter = shown !== app.route; // animacije samo kad se ekran otvori, ne pri svakom osvežavanju
    shown = app.route;
    $top.innerHTML = `<div class="brand"><img src="icons/favicon-32.png" alt="" width="22" height="22"><span>ĐokApp</span>${syncDot()}</div>
      <button class="icon-btn" data-act="settings" aria-label="Podešavanja">${icon('sliders')}</button>`;
    $tabs.innerHTML = TABS.map(([r, ic, t]) => `<a href="#/${r}" class="${r === app.route ? 'on' : ''}" ${r === app.route ? 'aria-current="page"' : ''}>${icon(ic)}<span>${t}</span></a>`).join('');
    try {
      $view.innerHTML = v.render(app);
    } catch (e) {
      console.error(e);
      $view.innerHTML = `<div class="card"><h2>Greška na ekranu</h2><p class="muted">${String(e.message || e)}</p></div>`;
    }
    charts.bind($view);
    v.after && v.after($view, app);
    celebrate();
  });
}

// novi nivo, novi trofeji, novi pojas, sve tri misije
function celebrate() {
  const bt = C.belt(), prev = +localStorage.getItem('forma.belt') || 0;
  if (!prev) localStorage.setItem('forma.belt', bt.n);
  else if (bt.n > prev) { localStorage.setItem('forma.belt', bt.n); confetti(); toast(`🥋 Novi pojas: <b>${bt.name}</b>!`, 4500); return; }
  const d = today();
  if (C.missionsDone(d) === 3 && localStorage.getItem('forma.all3') !== d) {
    localStorage.setItem('forma.all3', d);
    confetti(); toast(`⭐ Sve tri misije za danas! +${C.XP.allThree} XP bonus`, 3500);
  }
  const up = C.evaluateLevels();
  if (up) { localStorage.setItem('forma.levelup', String(up)); S.save(); confetti(); toast(`🚀 Novi nivo! Dnevni cilj: ${fmt(up)} koraka`, 4000); cloud.member() && cloud.sync(); }
  const got = C.earned();
  let seen;
  try { seen = JSON.parse(localStorage.getItem('forma.badges')); } catch (e) {}
  if (!seen) { localStorage.setItem('forma.badges', JSON.stringify(Object.keys(got))); return; }
  const fresh = Object.keys(got).filter(k => !seen.includes(k));
  if (!fresh.length) return;
  localStorage.setItem('forma.badges', JSON.stringify([...seen, ...fresh]));
  const b = C.BADGES.find(x => x.id === fresh[fresh.length - 1]);
  confetti();
  toast(`<span class="toast-badge">${b.e}</span> Novi trofej: <b>${b.t}</b>${fresh.length > 1 ? ` (+${fresh.length - 1})` : ''}`, 4200);
}

// ---------------------------------------------------------------- događaji
document.addEventListener('click', e => {
  if (e.target.closest('.sheet-wrap')) return;
  const goEl = e.target.closest('[data-go]');
  const actEl = e.target.closest('[data-act]');
  if (actEl && (!goEl || goEl.contains(actEl))) {
    const a = actEl.dataset.act;
    if (a === 'settings') return settingsSheet();
    if (app.gate) { gateActions[a] && gateActions[a](actEl, e); return; }
    const v = VIEWS[app.route];
    if (v.actions && v.actions[a]) { e.preventDefault(); v.actions[a](actEl, e); }
    return;
  }
  if (goEl) { e.preventDefault(); go(goEl.dataset.go, goEl.dataset.scroll ? { scroll: goEl.dataset.scroll } : {}); }
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  submit(f);
});
window.addEventListener('hashchange', () => { parseHash(); closeAll(); if (app.route !== 'hrana') Food.resetDate(); render(); window.scrollTo({ top: 0 }); });
S.onChange(() => render());
cloud.onUpdate(what => {
  if (what === 'auth') {
    const me = cloud.member();
    if (me && me.mustChange && !pwAsked) { pwAsked = true; setTimeout(() => passwordSheet(true), 400); }
    delete $view.dataset.gate;
    render();
  } else if (what === 'status') {
    const el = $top.querySelector('.sync');
    if (el) el.outerHTML = syncDot();
  }
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && today() !== lastDay) { lastDay = today(); render(); }
});
// tajmer posta na ekranu „Danas" — osveži svaki minut
setInterval(() => { if (!document.hidden && !app.gate && app.route === 'danas' && C.fastCfg().on) render(); }, 60000);
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

// ---------------------------------------------------------------- start
S.load();
applyTheme();
parseHash();
render();
cloud.init().then(() => { applyTheme(); render(); }).catch(e => console.warn('cloud', e));
if ('serviceWorker' in navigator) {
  const hadSW = !!navigator.serviceWorker.controller; // prvo otvaranje nije „nova verzija"
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w && w.addEventListener('statechange', () => {
        if (w.state === 'activated' && hadSW) toast('Nova verzija je spremna — <button class="link" onclick="location.reload()">osveži</button>', 8000);
      });
    });
  }).catch(() => {});
}
window.forma = { S, C, cloud, go };
