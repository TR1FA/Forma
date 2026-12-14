// Podaci aplikacije (localStorage) — dan i dokumenti su mape zapisa {ključ: {u: ms, ...}}.
// Brisanje = {del: 1, u}. Spajanje: noviji „u" pobeđuje (isto kao forma_merge na serveru).
const KEY = 'forma.v1';
let st = null;
let lastU = 0;
const listeners = new Set();

const fresh = () => ({ v: 1, days: {}, docs: { cfg: {}, meds: {}, foods: {} }, dirty: { days: {}, docs: {} } });
const live = r => (r && !r.del ? r : null);

export function load() {
  try { st = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch (e) { st = fresh(); }
  const f = fresh();
  st.days ||= {}; st.docs = { ...f.docs, ...(st.docs || {}) }; st.dirty = { ...f.dirty, ...(st.dirty || {}) };
  for (const m of [...Object.values(st.days), ...Object.values(st.docs)]) for (const r of Object.values(m)) if (r && r.u > lastU) lastU = r.u;
  return st;
}
export const get = () => st;
export function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { console.error('save', e); } }
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(src) { listeners.forEach(fn => { try { fn(src); } catch (e) { console.error(e); } }); }
export function commit(src = 'local') { save(); emit(src); }
export const stamp = () => (lastU = Math.max(Date.now(), lastU + 1));

function dirty(kind, id, key) {
  const m = st.dirty[kind];
  (m[id] ||= []);
  if (!m[id].includes(key)) m[id].push(key);
}

// ---------------------------------------------------------------- dani
export const day = d => st.days[d] || {};
export const rec = (d, k) => live((st.days[d] || {})[k]);
export function put(d, k, val, { silent = false } = {}) {
  (st.days[d] ||= {})[k] = { ...val, u: stamp() };
  delete st.days[d][k].del;
  dirty('days', d, k);
  if (!silent) commit();
}
export function remove(d, k, { silent = false } = {}) {
  if (!(st.days[d] || {})[k]) return;
  st.days[d][k] = { del: 1, u: stamp() };
  dirty('days', d, k);
  if (!silent) commit();
}
export const dayKeys = () => Object.keys(st.days).sort();

// ---------------------------------------------------------------- dokumenti (cfg, meds, foods)
export const doc = id => (st.docs[id] ||= {});
export const drec = (id, k) => live(doc(id)[k]);
export function dput(id, k, val, { silent = false } = {}) {
  doc(id)[k] = { ...val, u: stamp() };
  delete doc(id)[k].del;
  dirty('docs', id, k);
  if (!silent) commit();
}
export function dremove(id, k) {
  if (!doc(id)[k]) return;
  doc(id)[k] = { del: 1, u: stamp() };
  dirty('docs', id, k);
  commit();
}
export const cfg = k => drec('cfg', k) || {};
export function setCfg(k, patch, opts) { const { u, ...cur } = cfg(k); dput('cfg', k, { ...cur, ...patch }, opts); }

// ---------------------------------------------------------------- sinhronizacija
export const dirtyList = kind => Object.keys(st.dirty[kind]);
export const hasDirty = () => dirtyList('days').length + dirtyList('docs').length > 0;
export function patchOf(kind, id) {
  const src = (kind === 'days' ? st.days[id] : st.docs[id]) || {};
  const p = {};
  for (const k of st.dirty[kind][id] || []) if (src[k]) p[k] = src[k];
  return p;
}
export function clean(kind, id, sent) {
  const src = (kind === 'days' ? st.days[id] : st.docs[id]) || {};
  const left = (st.dirty[kind][id] || []).filter(k => !sent[k] || !src[k] || src[k].u !== sent[k].u);
  if (left.length) st.dirty[kind][id] = left; else delete st.dirty[kind][id];
}
function merge(target, incoming) {
  let n = 0;
  for (const [k, v] of Object.entries(incoming || {})) {
    if (!v || typeof v !== 'object') continue;
    const cur = target[k];
    if (!cur || (v.u || 0) > (cur.u || 0)) { target[k] = v; n++; }
    if ((v.u || 0) > lastU) lastU = v.u;
  }
  return n;
}
export const mergeDay = (d, data) => merge((st.days[d] ||= {}), data);
export const mergeDoc = (id, data) => merge(doc(id), data);
export function markAllDirty() {
  for (const [d, m] of Object.entries(st.days)) for (const k of Object.keys(m)) dirty('days', d, k);
  for (const [id, m] of Object.entries(st.docs)) for (const k of Object.keys(m)) dirty('docs', id, k);
  save();
}
export function reset() { st = fresh(); save(); emit('reset'); }

// ---------------------------------------------------------------- rezervna kopija
export function exportJSON() {
  return JSON.stringify({ app: 'Forma', v: 1, at: new Date().toISOString(), days: st.days, docs: st.docs }, null, 1);
}
export function importJSON(text) {
  const j = JSON.parse(text);
  if (!j || j.app !== 'Forma' || !j.days || !j.docs) throw new Error('Ovo nije rezervna kopija Forme.');
  let n = 0;
  for (const [d, m] of Object.entries(j.days)) { n += mergeDay(d, m); for (const k of Object.keys(m)) dirty('days', d, k); }
  for (const [id, m] of Object.entries(j.docs)) { n += mergeDoc(id, m); for (const k of Object.keys(m)) dirty('docs', id, k); }
  commit('import');
  return n;
}
