// ĐokApp oblak (Supabase): nalog, sinhronizacija između uređaja, ključ za prečicu i push obaveštenja.
import * as S from './store.js';
import { CLOUD } from './config.js';

const ME_KEY = 'forma.me';
const CUR_KEY = 'forma.cursor';
const LOCAL_KEY = 'forma.local';
let sb = null, me = null;
let syncing = false, again = false, timer = null, applying = false, poll = null;
let status = 'off'; // off | ok | sync | offline | error
let lastSync = null;
const listeners = new Set();

export const configured = () => !!(CLOUD.url && CLOUD.key && window.supabase);
export const member = () => me;
export const localOnly = () => localStorage.getItem(LOCAL_KEY) === '1';
export const syncStatus = () => status;
export const lastSyncAt = () => lastSync;
export const fnUrl = () => `${CLOUD.url}/functions/v1/${CLOUD.fn || 'forma'}`;
export function onUpdate(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(what) { listeners.forEach(fn => { try { fn(what); } catch (e) { console.error(e); } }); }
function setStatus(s) { if (s !== status) { status = s; emit('status'); } }
export function slug(name) {
  return name.trim().toLowerCase().replace(/đ/g, 'dj').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
}
const cursor = () => { try { return JSON.parse(localStorage.getItem(CUR_KEY)) || {}; } catch (e) { return {}; } };
const saveCursor = c => localStorage.setItem(CUR_KEY, JSON.stringify(c));

// ---------------------------------------------------------------- prijava
export async function init() {
  if (!configured()) return null;
  sb = window.supabase.createClient(CLOUD.url, CLOUD.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'forma.auth' } });
  S.onChange(src => { if (!applying && me && src !== 'remote') schedule(); });
  window.addEventListener('online', () => me && sync());
  document.addEventListener('visibilitychange', () => { if (!document.hidden && me) { sync(); touch(); } });
  try { const c = JSON.parse(localStorage.getItem(ME_KEY)); if (c) me = c; } catch (e) {}
  const { data } = await sb.auth.getSession();
  if (!data.session) { me = null; emit('auth'); return null; }
  await loadMember().catch(() => setStatus('offline'));
  emit('auth');
  if (me) start();
  return me;
}
function start() {
  sync({ full: !cursor().days });
  clearInterval(poll);
  poll = setInterval(() => { if (!document.hidden && me) sync(); }, 60000);
}
async function loadMember() {
  const { data: u } = await sb.auth.getUser();
  if (!u || !u.user) throw new Error('offline');
  const { data, error } = await sb.from('members').select('id,name,step_token').eq('id', u.user.id).maybeSingle();
  if (error) throw error;
  me = data ? { ...data, mustChange: !!(u.user.user_metadata || {}).must_change } : null;
  localStorage.setItem(ME_KEY, JSON.stringify(me));
  touch();
}
function touch() { if (me && sb) sb.from('members').update({ last_seen: new Date().toISOString() }).eq('id', me.id).then(() => {}, () => {}); }

export async function login(name, password) {
  if (!sb) throw new Error('Server nije podešen.');
  const { error } = await sb.auth.signInWithPassword({ email: `${slug(name)}@${CLOUD.domain}`, password });
  if (error) throw new Error(/invalid|credentials/i.test(error.message) ? 'Pogrešno ime ili šifra.' : /fetch|network/i.test(error.message) ? 'Nema interneta.' : error.message);
  await loadMember();
  if (!me) { await sb.auth.signOut(); throw new Error('Nalog nije podešen na serveru.'); }
  localStorage.setItem('forma.lastName', name.trim());
  localStorage.removeItem(LOCAL_KEY);
  // podaci koji su već na uređaju (rad bez naloga) idu na server
  S.markAllDirty();
  saveCursor({});
  emit('auth');
  start();
  return me;
}
export function useLocal() { localStorage.setItem(LOCAL_KEY, '1'); emit('auth'); }
export async function changePassword(pw) {
  const { error } = await sb.auth.updateUser({ password: pw, data: { must_change: false } });
  if (error) throw new Error(/weak|short|length/i.test(error.message) ? 'Šifra je prekratka (najmanje 8 znakova).' : /same|different/i.test(error.message) ? 'Nova šifra mora da se razlikuje od stare.' : error.message);
  if (me) { me.mustChange = false; localStorage.setItem(ME_KEY, JSON.stringify(me)); }
  emit('auth');
}
export async function logout() {
  try { await unsubscribePush(); } catch (e) {}
  try { await sb.auth.signOut(); } catch (e) {}
  clearInterval(poll);
  me = null;
  localStorage.removeItem(ME_KEY); localStorage.removeItem(CUR_KEY); localStorage.removeItem('forma.push');
  S.reset();
  setStatus('off'); emit('auth');
}

// ---------------------------------------------------------------- sinhronizacija
function schedule(ms = 1200) { clearTimeout(timer); timer = setTimeout(() => sync(), ms); }
function apply(fn) { applying = true; try { return fn(); } finally { applying = false; } }
const back = iso => new Date(new Date(iso).getTime() - 120000).toISOString(); // 2 min preklapanja

async function pull(table, cur, full) {
  let changed = 0, max = cur;
  for (let page = 0; page < 20; page++) {
    let q = sb.from(table).select(table === 'days' ? 'date,data,updated_at' : 'id,data,updated_at').order('updated_at', { ascending: true }).limit(1000);
    const from = page ? max : (!full && cur ? back(cur) : null);
    if (from) q = page ? q.gt('updated_at', from) : q.gte('updated_at', from);
    const { data, error } = await q;
    if (error) throw error;
    for (const r of data || []) {
      changed += table === 'days' ? S.mergeDay(r.date, r.data) : S.mergeDoc(r.id, r.data);
      if (!max || r.updated_at > max) max = r.updated_at;
    }
    if (!data || data.length < 1000) break;
  }
  return { changed, max };
}

export async function sync({ full = false } = {}) {
  if (!sb || !me) return;
  if (syncing) { again = true; return; }
  if (!navigator.onLine) { setStatus('offline'); return; }
  syncing = true; setStatus('sync');
  try {
    const c = cursor();
    let changed = 0;
    // 1) pošalji svoje izmene — server spaja zapis po zapis i vraća ceo dan
    for (const d of S.dirtyList('days')) {
      const patch = S.patchOf('days', d);
      const { data, error } = await sb.rpc('put_day', { d, patch });
      if (error) throw error;
      apply(() => { changed += S.mergeDay(d, data); S.clean('days', d, patch); });
    }
    for (const id of S.dirtyList('docs')) {
      const patch = S.patchOf('docs', id);
      const { data, error } = await sb.rpc('put_doc', { i: id, patch });
      if (error) throw error;
      apply(() => { changed += S.mergeDoc(id, data); S.clean('docs', id, patch); });
    }
    S.save();
    // 2) preuzmi izmene sa drugih uređaja i iz prečice
    const a = await pull('days', c.days, full);
    const b = await pull('docs', c.docs, full);
    changed += a.changed + b.changed;
    saveCursor({ days: a.max || c.days, docs: b.max || c.docs });
    if (changed) apply(() => S.commit('remote'));
    lastSync = new Date();
    setStatus('ok');
    emit('synced');
  } catch (e) {
    console.warn('sync', e);
    if (e && /JWT|token|401/i.test(String(e.message || e.code))) { await loadMember().catch(() => {}); }
    setStatus(navigator.onLine ? 'error' : 'offline');
  } finally {
    syncing = false;
    if (again) { again = false; schedule(300); }
  }
}

// ---------------------------------------------------------------- prečica (Apple Zdravlje)
export async function stepToken() {
  if (me && me.step_token) return me.step_token;
  await loadMember();
  return me && me.step_token;
}
export async function newStepToken() {
  const { data, error } = await sb.rpc('new_step_token');
  if (error) throw error;
  me.step_token = data;
  localStorage.setItem(ME_KEY, JSON.stringify(me));
  return data;
}

// ---------------------------------------------------------------- push
const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export async function pushState() {
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && await reg.pushManager.getSubscription();
  return sub && localStorage.getItem('forma.push') === me?.id ? 'on' : 'off';
}
export async function enablePush() {
  if (!pushSupported()) throw new Error('Ovaj pregledač ne podržava obaveštenja. Na iPhone-u: dodaj Formu na početni ekran (Podeli → Dodaj na početni ekran) i otvori je sa ikonice.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Obaveštenja nisu dozvoljena — uključi ih u Podešavanjima telefona → Obaveštenja → ĐokApp.');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  const key = unb64u(CLOUD.vapid);
  if (sub && sub.options && sub.options.applicationServerKey) {
    const cur = new Uint8Array(sub.options.applicationServerKey);
    if (cur.length !== key.length || cur.some((b, i) => b !== key[i])) { await sub.unsubscribe(); sub = null; }
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const j = sub.toJSON();
  await sb.from('push_subs').delete().eq('endpoint', j.endpoint);
  const { error } = await sb.from('push_subs').insert({ endpoint: j.endpoint, user_id: me.id, p256dh: j.keys.p256dh, auth: j.keys.auth, ua: navigator.userAgent.slice(0, 180) });
  if (error) throw new Error('Uređaj nije prijavljen na serveru: ' + error.message);
  localStorage.setItem('forma.push', me.id);
  return true;
}
export async function unsubscribePush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && await reg.pushManager.getSubscription();
  if (sub) { if (sb && me) await sb.from('push_subs').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
  localStorage.removeItem('forma.push');
}
export async function testPush() {
  const { data, error } = await sb.functions.invoke(CLOUD.fn || 'forma', { body: { type: 'test' } });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); msg = j.error || msg; } catch (e) {}
    throw new Error(msg);
  }
  return data;
}
