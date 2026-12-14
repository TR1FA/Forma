// Pomoćne funkcije: datumi (lokalno vreme), brojevi na srpskom, HTML.
export const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const isoWd = s => ((parse(s).getDay() + 6) % 7) + 1; // 1 = ponedeljak … 7 = nedelja
export const monday = s => addDays(s, 1 - isoWd(s));
export const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const hm = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
export const minutesNow = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
export function range(from, to) { const out = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(d); return out; }

export const DAYS = ['', 'ponedeljak', 'utorak', 'sreda', 'četvrtak', 'petak', 'subota', 'nedelja'];
export const DAYS_SHORT = ['', 'pon', 'uto', 'sre', 'čet', 'pet', 'sub', 'ned'];
export const MONTHS = ['januar', 'februar', 'mart', 'april', 'maj', 'jun', 'jul', 'avgust', 'septembar', 'oktobar', 'novembar', 'decembar'];
export const MONTHS_SHORT = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'avg', 'sep', 'okt', 'nov', 'dec'];
export const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
export const dShort = s => { const d = parse(s); return `${d.getDate()}. ${d.getMonth() + 1}.`; };
export const dLong = s => { const d = parse(s); return `${DAYS[isoWd(s)]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}`; };
export const dYear = s => { const d = parse(s); return `${d.getDate()}. ${MONTHS[d.getMonth()]} ${d.getFullYear()}.`; };
export function dRel(s) {
  const n = diffDays(s, today());
  if (n === 0) return 'danas';
  if (n === 1) return 'juče';
  if (n === -1) return 'sutra';
  if (n > 1 && n < 7) return DAYS[isoWd(s)];
  return dShort(s);
}

const grp = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const fmt = n => (n == null || !isFinite(n) ? '–' : (n < 0 ? '−' : '') + grp(String(Math.round(Math.abs(n)))));
export function fmt1(n, signed = false) {
  if (n == null || !isFinite(n)) return '–';
  const r = Math.round(n * 10) / 10;
  const s = grp(String(Math.trunc(Math.abs(r)))) + ',' + String(Math.round(Math.abs(r) * 10) % 10);
  return (r < 0 ? '−' : signed && r > 0 ? '+' : '') + s;
}
export const fmtKm = n => (n >= 10 ? fmt1(n) : (Math.round(n * 100) / 100).toFixed(2).replace('.', ','));
export function num(v) {
  if (v == null) return null;
  let s = String(v).trim().replace(/[\s ']/g, '');
  if (!s) return null;
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  s = s.replace(',', '.');
  const n = parseFloat(s);
  return isFinite(n) ? n : null;
}
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const plural = (n, one, few, many) => {
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many;
};
export const fold = s => String(s || '').toLowerCase().replace(/đ/g, 'dj').normalize('NFD').replace(/[̀-ͯ]/g, '');
