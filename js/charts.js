// Grafikoni (SVG): linija mase sa trendom i ciljem, stubići koraka sa ciljem, mala linija.
// Svaki ima dodir/hover: krstić + oblačić sa vrednošću.
import { esc, parse, MONTHS_SHORT, dShort, DAYS_SHORT, isoWd } from './util.js';

const W = 360;
const nice = (lo, hi, n = 4) => {
  const span = hi - lo || 1;
  const step0 = span / n, mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= step0) || mag * 10;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
  const ticks = [];
  for (let v = a; v <= b + step / 2; v += step) ticks.push(+v.toFixed(6));
  return { a, b, ticks };
};
const fmtN = (v, dec) => (dec ? v.toFixed(dec).replace('.', ',') : Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'));

// pts: [{d, v, label}] — vremenska osa po datumu
export function line(pts, { color = 'var(--c-w)', trend = null, goal = null, goalLabel = '', h = 210, dec = 1, unit = '' } = {}) {
  if (!pts.length) return '<div class="chart-empty">Još nema podataka za grafikon.</div>';
  const L = 38, R = 12, T = 14, B = 26;
  const t0 = parse(pts[0].d).getTime(), t1 = Math.max(parse(pts[pts.length - 1].d).getTime(), t0 + 6 * 864e5);
  let lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v));
  if (goal != null) { lo = Math.min(lo, goal); hi = Math.max(hi, goal); }
  const pad = Math.max(0.5, (hi - lo) * 0.12);
  const { a, b, ticks } = nice(lo - pad, hi + pad, 4);
  const x = d => L + ((parse(d).getTime() - t0) / (t1 - t0)) * (W - L - R);
  const y = v => T + (1 - (v - a) / (b - a)) * (h - T - B);
  let g = '';
  for (const t of ticks) g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text class="ax" x="${L - 6}" y="${y(t) + 3.5}" text-anchor="end">${fmtN(t, b - a < 4 ? 1 : 0)}</text>`;
  // oznake meseca / datuma na x osi (najviše 5)
  const span = (t1 - t0) / 864e5;
  const xt = [];
  const n = Math.min(5, pts.length);
  for (let i = 0; i < n; i++) xt.push(pts[Math.round((i * (pts.length - 1)) / Math.max(1, n - 1))]);
  for (const p of [...new Map(xt.map(p => [p.d, p])).values()]) {
    const dd = parse(p.d);
    g += `<text class="ax" x="${x(p.d)}" y="${h - 8}" text-anchor="middle">${span > 120 ? MONTHS_SHORT[dd.getMonth()] + ' ' + String(dd.getFullYear()).slice(2) : dShort(p.d)}</text>`;
  }
  if (goal != null) g += `<line class="goal" x1="${L}" x2="${W - R}" y1="${y(goal)}" y2="${y(goal)}"/><text class="goal-t" x="${W - R}" y="${y(goal) - 5}" text-anchor="end">${esc(goalLabel)}</text>`;
  if (trend && pts.length > 2) g += `<path class="trend" d="${pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.d).toFixed(1)} ${y(trend[i]).toFixed(1)}`).join('')}" style="stroke:${color}"/>`;
  g += `<path class="ln" d="${pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.d).toFixed(1)} ${y(p.v).toFixed(1)}`).join('')}" style="stroke:${color}"/>`;
  const dots = pts.length <= 60;
  if (dots) for (const p of pts) g += `<circle class="dot" cx="${x(p.d).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="4" style="fill:${color}"/>`;
  const last = pts[pts.length - 1];
  g += `<circle class="dot last" cx="${x(last.d).toFixed(1)}" cy="${y(last.v).toFixed(1)}" r="5.5" style="fill:${color}"/>`;
  const hov = pts.map(p => ({ x: +x(p.d).toFixed(1), y: +y(p.v).toFixed(1), t: p.label || `${dShort(p.d)} · ${fmtN(p.v, dec)} ${unit}` }));
  return wrap(g, h, hov, color);
}

// days: [{d, v, goal}] — stubići; puna boja = cilj ispunjen, bleda = nije
export function bars(days, { color = 'var(--c-s)', h = 190, labels = 'wd', unit = '', dec = 0 } = {}) {
  const L = 38, R = 8, T = 16, B = 24;
  const max = Math.max(...days.map(d => Math.max(d.v || 0, d.goal || 0)), 1);
  const { b, ticks } = nice(0, max * 1.08, 4);
  const n = days.length, slot = (W - L - R) / n, bw = Math.max(3, Math.min(30, slot - 2));
  const y = v => T + (1 - v / b) * (h - T - B);
  let g = '';
  for (const t of ticks) g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text class="ax" x="${L - 6}" y="${y(t) + 3.5}" text-anchor="end">${t >= 1000 ? fmtN(t / 1000, t % 1000 ? 1 : 0) + 'k' : fmtN(t)}</text>`;
  const hov = [];
  days.forEach((d, i) => {
    const cx = L + slot * i + slot / 2, v = d.v || 0;
    const top = y(v), x0 = cx - bw / 2, r = Math.min(4, bw / 2);
    const ok = d.goal && v >= d.goal;
    if (v > 0) {
      const hh = Math.max(0.5, y(0) - top);
      const rr = Math.min(r, hh);
      g += `<path class="bar${ok ? ' ok' : ''}" style="fill:${color}" d="M${x0} ${y(0)}V${top + rr}a${rr} ${rr} 0 0 1 ${rr}-${rr}h${bw - 2 * rr}a${rr} ${rr} 0 0 1 ${rr} ${rr}V${y(0)}z"/>`;
    }
    if (labels === 'wd' || (labels === 'auto' && (i % Math.ceil(n / 8) === 0 || i === n - 1))) {
      const t = labels === 'wd' ? DAYS_SHORT[isoWd(d.d)] : dShort(d.d);
      g += `<text class="ax${d.today ? ' now' : ''}" x="${cx}" y="${h - 7}" text-anchor="middle">${t}</text>`;
    }
    hov.push({ x: +cx.toFixed(1), y: +top.toFixed(1), t: `${d.title || dShort(d.d)} · ${d.v == null ? 'nema podataka' : fmtN(v, dec) + ' ' + unit}${d.goal ? ` · cilj ${fmtN(d.goal)}${ok ? ' ✓' : ''}` : ''}` });
  });
  // linija cilja (stepenasto, ako se cilj menjao)
  if (days.some(d => d.goal)) {
    let path = '';
    days.forEach((d, i) => { if (!d.goal) return; const x0 = L + slot * i, x1 = x0 + slot; path += `${path ? 'L' : 'M'}${x0.toFixed(1)} ${y(d.goal).toFixed(1)}H${x1.toFixed(1)}`; });
    g += `<path class="goal" d="${path}"/>`;
  }
  g += `<line class="base" x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}"/>`;
  return wrap(g, h, hov, color, true);
}

export function spark(vals, color = 'var(--c-w)', w = 110, h = 36) {
  if (vals.length < 2) return '';
  const lo = Math.min(...vals), hi = Math.max(...vals), sp = hi - lo || 1;
  const pts = vals.map((v, i) => `${((i / (vals.length - 1)) * (w - 6) + 3).toFixed(1)},${(h - 4 - ((v - lo) / sp) * (h - 8)).toFixed(1)}`);
  const [lx, ly] = pts[pts.length - 1].split(',');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${lx}" cy="${ly}" r="3.5" fill="${color}"/></svg>`;
}

function wrap(g, h, hov, color, isBar = false) {
  return `<div class="chart" data-pts='${esc(JSON.stringify(hov))}' data-bar="${isBar ? 1 : 0}">
    <svg viewBox="0 0 ${W} ${h}" preserveAspectRatio="xMidYMid meet" role="img">${g}<line class="xh" x1="0" x2="0" y1="8" y2="${h - 22}" visibility="hidden"/><circle class="xh-dot" r="6" visibility="hidden" style="fill:${color}"/></svg>
    <div class="tip" hidden></div></div>`;
}

// dodir / miš → najbliža tačka
export function bind(root) {
  root.querySelectorAll('.chart[data-pts]').forEach(el => {
    if (el._bound) return;
    el._bound = true;
    const pts = JSON.parse(el.dataset.pts || '[]');
    if (!pts.length) return;
    const svg = el.querySelector('svg'), tip = el.querySelector('.tip'), xh = el.querySelector('.xh'), dot = el.querySelector('.xh-dot');
    const isBar = el.dataset.bar === '1';
    const show = ev => {
      const r = svg.getBoundingClientRect();
      const vb = svg.viewBox.baseVal;
      const scale = r.width / vb.width;
      const px = (ev.clientX - r.left) / scale;
      let best = pts[0];
      for (const p of pts) if (Math.abs(p.x - px) < Math.abs(best.x - px)) best = p;
      xh.setAttribute('x1', best.x); xh.setAttribute('x2', best.x); xh.setAttribute('visibility', 'visible');
      if (!isBar) { dot.setAttribute('cx', best.x); dot.setAttribute('cy', best.y); dot.setAttribute('visibility', 'visible'); }
      tip.textContent = best.t;
      tip.hidden = false;
      const tw = tip.offsetWidth;
      const left = Math.max(0, Math.min(r.width - tw, best.x * scale - tw / 2));
      tip.style.left = left + 'px';
      tip.style.top = Math.max(0, best.y * scale - 44) + 'px';
    };
    const hide = () => { tip.hidden = true; xh.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); };
    el.addEventListener('pointermove', show);
    el.addEventListener('pointerdown', show);
    el.addEventListener('pointerleave', hide);
    el.addEventListener('pointercancel', hide);
  });
}
