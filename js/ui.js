// Interfejs: ikonice, donji prozori (sheet), poruke, prstenovi napretka.
import { esc } from './util.js';

const P = {
  home: '<path d="M3.5 11 12 3.5l8.5 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>',
  food: '<path d="M7 3v18M4.5 3v5a2.5 2.5 0 0 0 5 0V3"/><path d="M17.5 21V3c-2.2 1.6-3.5 4.3-3.5 7.5V13h3.5"/>',
  steps: '<ellipse cx="8" cy="8.5" rx="2.8" ry="4.6"/><path d="M6.2 16h3.6v1.4a1.8 1.8 0 0 1-3.6 0z"/><ellipse cx="16" cy="6.5" rx="2.8" ry="4.3"/><path d="M14.2 13.6h3.6V15a1.8 1.8 0 0 1-3.6 0z"/>',
  scale: '<rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><path d="M8 10a4 4 0 0 1 8 0"/><path d="m12 10 1.6-2.2"/>',
  pill: '<rect x="2.8" y="8.6" width="18.4" height="6.8" rx="3.4" transform="rotate(-45 12 12)"/><path d="m8.6 8.6 6.8 6.8"/>',
  sliders: '<path d="M4 6.5h9M17 6.5h3M4 12h3M11 12h9M4 17.5h11M19 17.5h1"/><circle cx="15" cy="6.5" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17.5" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  edit: '<path d="M4 20h4L19.5 8.5l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  barcode: '<path d="M4 5v14M7 5v14M10.5 5v14M13 5v14M16.5 5v14M20 5v14"/>',
  drop: '<path d="M12 3.5s6 6.4 6 10.8a6 6 0 0 1-12 0C6 9.9 12 3.5 12 3.5z"/>',
  flame: '<path d="M12 21c-3.9 0-6.8-2.7-6.8-6.3 0-3.4 2.8-5.3 2.8-8.7 2.4 1.4 4 3.4 4 5.9 1-1 1.5-2.4 1.5-3.9 2.5 2 4.3 4.5 4.3 7.3 0 3.3-2.5 5.7-5.8 5.7z"/>',
  trophy: '<path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6H4.5a3 3 0 0 0 3 4M16.5 6h3a3 3 0 0 1-3 4M12 13.5V18M8 20.5h8M9.5 18h5"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.8 2H4.2z"/><path d="M10 20.5h4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.1 4.1 0 0 1 12 7.4a4.1 4.1 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z"/><path d="M4.5 12h4l1.5-2.5 2.5 5 1.5-2.5h5.5"/>',
  chart: '<path d="M4 4v16h16"/><path d="m7.5 15 4-5 3 3 5-6.5"/>',
  copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.2"/><path d="M15.5 8.5V5.2a1.2 1.2 0 0 0-1.2-1.2H5.2A1.2 1.2 0 0 0 4 5.2v9.1a1.2 1.2 0 0 0 1.2 1.2h3.3"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.6"/><path d="M11 18.5h2"/>',
  down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  up: '<path d="M12 15V4M7 9l5-5 5 5M5 20h14"/>',
  out: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.1"/>',
  refresh: '<path d="M19.5 11A7.5 7.5 0 0 0 6 6.5L4 8.5M4 4v4.5h4.5M4.5 13A7.5 7.5 0 0 0 18 17.5l2-2M20 20v-4.5h-4.5"/>',
  camera: '<path d="M4 8.5h3.2L9 6h6l1.8 2.5H20v11H4z"/><circle cx="12" cy="13.5" r="3.5"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  ruler: '<path d="M3.5 16.5 16.5 3.5l4 4-13 13z"/><path d="m7 13 2 2M10 10l1.5 1.5M13 7l2 2"/>',
  zap: '<path d="M13 2.5 4.5 13.5H12l-1 8 8.5-11H12z"/>',
};
export const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${P[n] || ''}</svg>`;

// ---------------------------------------------------------------- poruka
let toastTimer = null;
export function toast(msg, ms = 2800) {
  const t = document.getElementById('toast');
  t.innerHTML = msg;
  t.hidden = false;
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.remove('show'); setTimeout(() => (t.hidden = true), 300); }, ms);
}

// ---------------------------------------------------------------- donji prozor
const stack = [];
export function sheet({ title = '', body = '', onAction = null, onClose = null, cls = '', onInput = null } = {}) {
  const root = document.getElementById('sheet-root');
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap ' + cls;
  wrap.innerHTML = `<div class="sheet-bg" data-close></div>
    <section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="grip"></div>
      <header class="sheet-h"><h2>${title}</h2><button class="icon-btn" data-close aria-label="Zatvori">${icon('x')}</button></header>
      <div class="sheet-b"></div>
    </section>`;
  const b = wrap.querySelector('.sheet-b');
  const api = {
    el: wrap, body: b,
    set(html) { b.innerHTML = html; },
    title(t) { wrap.querySelector('.sheet-h h2').innerHTML = t; },
    close(result) {
      if (api.closed) return;
      api.closed = true;
      wrap.classList.remove('open');
      const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1);
      setTimeout(() => wrap.remove(), 260);
      document.body.classList.toggle('modal', stack.length > 0);
      onClose && onClose(result);
    },
    $: s => wrap.querySelector(s),
    $$: s => [...wrap.querySelectorAll(s)],
  };
  b.innerHTML = body;
  wrap.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) { api.close(); return; }
    const a = e.target.closest('[data-act]');
    if (a && onAction && wrap.contains(a)) onAction(a.dataset.act, a, e, api);
  });
  if (onInput) { wrap.addEventListener('input', e => onInput(e.target, e, api)); wrap.addEventListener('change', e => onInput(e.target, e, api)); }
  root.appendChild(wrap);
  stack.push(api);
  document.body.classList.add('modal');
  requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('open')));
  return api;
}
export const closeAll = () => [...stack].forEach(s => s.close());
document.addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close(); });

export function confirmBox(text, ok = 'Obriši', danger = true) {
  return new Promise(res => {
    const s = sheet({
      title: 'Potvrda', cls: 'small',
      body: `<p class="lead">${text}</p><div class="row gap"><button class="btn ghost grow" data-act="no">Odustani</button><button class="btn ${danger ? 'danger' : 'primary'} grow" data-act="yes">${ok}</button></div>`,
      onAction: (a, el, e, api) => { api.close(a === 'yes'); },
      onClose: r => res(!!r),
    });
    return s;
  });
}

// ---------------------------------------------------------------- prstenovi
// rings: [{v: 0..∞, color, label}] — spolja ka unutra
export function rings(list, size = 150, stroke = 14, gap = 4) {
  const c = size / 2;
  let out = '';
  list.forEach((r, i) => {
    const rad = c - stroke / 2 - i * (stroke + gap);
    const circ = 2 * Math.PI * rad;
    const p = Math.max(0, Math.min(1, r.v));
    out += `<circle cx="${c}" cy="${c}" r="${rad}" fill="none" stroke="${r.color}" stroke-opacity=".18" stroke-width="${stroke}"/>`;
    if (p > 0) out += `<circle class="ring-arc" cx="${c}" cy="${c}" r="${rad}" fill="none" stroke="${r.color}" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${(circ * p).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 ${c} ${c})"/>`;
    if (r.v > 1) out += `<circle cx="${c}" cy="${c - rad}" r="${stroke / 2 - 2}" fill="#fff" opacity=".85"/>`;
  });
  return `<svg class="rings" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${esc(list.map(r => r.label).join(', '))}">${out}</svg>`;
}
export function ring(v, color, size = 64, stroke = 7, inner = '') {
  return `<div class="ring1" style="width:${size}px;height:${size}px">${rings([{ v, color, label: '' }], size, stroke)}<div class="ring1-in">${inner}</div></div>`;
}
export function bar(v, color, h = 8) {
  return `<div class="pbar" style="height:${h}px"><i style="width:${Math.min(100, Math.max(0, v * 100)).toFixed(1)}%;background:${color}"></i></div>`;
}
export function seg(name, opts, val) {
  return `<div class="seg" role="radiogroup">${opts.map(([v, t]) => `<button type="button" role="radio" aria-checked="${String(v) === String(val)}" class="${String(v) === String(val) ? 'on' : ''}" data-act="seg" data-name="${name}" data-v="${esc(v)}">${t}</button>`).join('')}</div>`;
}
export function confetti() {
  const box = document.createElement('div');
  box.className = 'confetti';
  const colors = ['#16a34a', '#ea580c', '#0ea5e9', '#8b5cf6', '#ec4899', '#facc15'];
  for (let i = 0; i < 70; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + 'vw';
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = Math.random() * 0.6 + 's';
    p.style.animationDuration = 1.8 + Math.random() * 1.4 + 's';
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 4000);
}
