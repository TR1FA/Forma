// ĐokApp — serverska funkcija (Supabase Edge Function „forma"):
//  • POST ?t=<ključ> + JSON {s, km, kcal, kg, hr, sleep, d}             ← prečica sa iPhone-a (Apple Zdravlje)
//    (GET ?t=…&s=… i dalje radi)
//  • POST {type:'tick'} + x-forma-secret                               ← pg_cron svakog minuta: podsetnici
//  • POST {type:'test'} + korisnički JWT                               ← probno obaveštenje
import { send, type Vapid } from './webpush.ts';

const SB = Deno.env.get('SUPABASE_URL')!;
const KEY = Deno.env.get('FORMA_SERVICE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SECRET = Deno.env.get('FORMA_PUSH_SECRET') || '';
const VAPID: Vapid = {
  publicKey: Deno.env.get('FORMA_VAPID_PUBLIC') || '',
  privateKey: Deno.env.get('FORMA_VAPID_PRIVATE') || '',
  subject: Deno.env.get('FORMA_APP_URL') || 'https://tr1fa.github.io/Forma/',
};
const TZ = 'Europe/Belgrade';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const DAY_NAME = ['', 'Ponedeljak', 'Utorak', 'Sreda', 'Četvrtak', 'Petak', 'Subota', 'Nedelja'];
const REM = { meds: true, medsLate: true, weigh: true, weighAt: '07:30', steps: true, stepsAt: '19:00', weekly: true, weeklyAt: '09:00', fast: true };

// deno-lint-ignore no-explicit-any
type Rec = Record<string, any>;
type RecMap = Record<string, Rec>;

const txt = (t: string, status = 200) => new Response(t, { status, headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8' } });
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

function hdr(): Record<string, string> {
  const h: Record<string, string> = { apikey: KEY, 'Content-Type': 'application/json' };
  if (!KEY.startsWith('sb_')) h.Authorization = `Bearer ${KEY}`;
  return h;
}
async function rest(path: string, init: { method?: string; body?: string; prefer?: string } = {}) {
  const headers = hdr();
  if (init.prefer) headers.Prefer = init.prefer;
  const r = await fetch(`${SB}/rest/v1/${path}`, { method: init.method || 'GET', body: init.body, headers });
  const t = await r.text();
  if (!r.ok) throw new Error(`${path.split('?')[0]} ${r.status}: ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
const doc = async (uid: string, id: string): Promise<RecMap> => (await rest(`docs?select=data&user_id=eq.${uid}&id=eq.${id}`))[0]?.data || {};
const dayData = async (uid: string, d: string): Promise<RecMap> => (await rest(`days?select=data&user_id=eq.${uid}&date=eq.${d}`))[0]?.data || {};

// ------------------------------------------------------------------ vreme (Beograd)
export function local(now = new Date()) {
  const p: Record<string, string> = {};
  for (const x of new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
  }).formatToParts(now)) p[x.type] = x.value;
  const wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) + 1; // ISO 1..7
  return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute, wd };
}
const addDays = (d: string, n: number) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const hm = (s: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
const fmt = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const fmt1 = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',');
const live = (r: Rec | undefined | null) => (r && !r.del ? r : null);

export function parseNum(v: string | null): number | null {
  if (v == null) return null;
  let s = v.trim().replace(/[\s  ']/g, '');
  if (!s) return null;
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, ''); // 8.432 / 8,432 = hiljade
  else s = s.replace(',', '.');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

// ------------------------------------------------------------------ pravila (isto kao u aplikaciji)
export function goalOn(cfg: RecMap, d: string): number {
  const hist = ((live(cfg.goals) || {}).hist || []) as { from: string; steps: number }[];
  let g = 5000;
  for (const h of [...hist].sort((a, b) => (a.from < b.from ? -1 : 1))) if (h.from <= d) g = h.steps;
  return g;
}
export function dueSlots(meds: RecMap, date: string, wd: number) {
  const out: { id: string; name: string; dose: string; slot: string; min: number }[] = [];
  for (const [id, m] of Object.entries(meds || {})) {
    if (!live(m) || m.active === false || m.freq === 'prn') continue;
    if (m.freq === 'days' && !(m.days || []).includes(wd)) continue;
    if (m.start && date < m.start) continue;
    if (m.end && date > m.end) continue;
    for (const slot of (m.times && m.times.length ? m.times : ['08:00'])) out.push({ id, name: m.name, dose: m.dose || '', slot, min: hm(slot) ?? 480 });
  }
  return out.sort((a, b) => a.min - b.min);
}
const taken = (day: RecMap, id: string, slot: string) => !!live(day[`m:${id}:${slot}`]);

// ------------------------------------------------------------------ push
async function once(key: string): Promise<boolean> {
  const r = await rest('sent_log?on_conflict=key', { method: 'POST', body: JSON.stringify({ key }), prefer: 'resolution=ignore-duplicates,return=representation' });
  return Array.isArray(r) && r.length > 0;
}
async function pushTo(uid: string, msg: Rec, subs?: Rec[]): Promise<number> {
  subs = subs || await rest(`push_subs?select=*&user_id=eq.${uid}`);
  let n = 0;
  for (const s of subs || []) {
    const at = `push_subs?endpoint=eq.${encodeURIComponent(s.endpoint)}`;
    try {
      const r = await send({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }, { ...msg, at: Date.now() }, VAPID,
        { ttl: msg.ttl || 4 * 3600, urgency: 'normal', topic: msg.tag });
      if (r.ok) { n++; await rest(at, { method: 'PATCH', body: JSON.stringify({ last_ok: new Date().toISOString(), fails: 0 }) }); }
      else if (r.gone || s.fails >= 10) await rest(at, { method: 'DELETE' });
      else { console.warn('push', r.status, r.text); await rest(at, { method: 'PATCH', body: JSON.stringify({ fails: (s.fails || 0) + 1 }) }); }
    } catch (e) { console.error('push', e); }
  }
  return n;
}

// ------------------------------------------------------------------ koraci iz prečice
async function steps(sp: URLSearchParams) {
  const t = (sp.get('t') || '').trim();
  const m = /^[a-z0-9]{16,64}$/.test(t) ? (await rest(`members?select=id,name&step_token=eq.${t}`))[0] : null;
  // greške vraćamo sa statusom 200, da ih Prečice prikažu (inače piše samo „400 Bad Request")
  if (!m) return txt('✗ Nepoznat ključ. U aplikaciji ĐokApp: Podešavanja → Apple Zdravlje → kopiraj novi link.');
  const L = local();
  let d = (sp.get('d') || '').trim();
  if (/^(juce|jučе|juče|yesterday)$/i.test(d)) d = addDays(L.date, -1);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > L.date) d = L.date;
  const s = parseNum(sp.get('s')), km = parseNum(sp.get('km')), kg = parseNum(sp.get('kg')), kcal = parseNum(sp.get('kcal'));
  const hr = parseNum(sp.get('hr') ?? sp.get('puls'));
  let sleep = parseNum(sp.get('sleep') ?? sp.get('san'));
  if (sleep != null && sleep > 24 * 60) sleep /= 3600; // sekunde
  else if (sleep != null && sleep > 24) sleep /= 60;   // minuti
  const raw = (sp.get('s') || '').trim();
  if (s == null && raw) return txt(`✗ Polje s nije broj nego tekst „${raw.slice(0, 40)}". Obriši taj tekst i ubaci promenljivu Rounded Number (plavi balončić sa ikonicom).`);
  if (s == null && kg == null && hr == null && sleep == null && kcal == null) return txt('✓ Ključ je ispravan, ali nema broja koraka (polje s).');
  if (s != null && (s < 0 || s > 200000)) return txt('✗ Broj koraka nije ispravan.');
  const day = await dayData(m.id, d);
  const u = Date.now();
  const patch: RecMap = {};
  let n = s != null ? Math.round(s) : null;
  if (n != null) {
    const old = live(day.steps);
    if (old && old.src === 'health' && old.n > n) n = old.n; // tokom dana broj samo raste (npr. drugi uređaj)
    else patch.steps = { u, n, src: 'health', ...(km != null && km > 0 ? { km: Math.round(km * 100) / 100 } : {}), ...(kcal != null && kcal > 0 ? { kcal: Math.round(kcal) } : {}) };
  }
  if (kg != null && kg > 25 && kg < 400) {
    const w = live(day.w);
    if (!w || w.src === 'health') patch.w = { u, kg: Math.round(kg * 10) / 10, src: 'health' };
  }
  if (hr != null && hr >= 25 && hr <= 220) {
    const o = live(day.hr);
    if (!o || o.src === 'health') patch.hr = { u, bpm: Math.round(hr), src: 'health' };
  }
  if (sleep != null && sleep > 0.3 && sleep <= 16) {
    const o = live(day.sleep);
    if (!o || o.src === 'health') patch.sleep = { u, h: Math.round(sleep * 10) / 10, src: 'health' };
  }
  if (n == null && kcal != null && kcal > 0) { // samo kalorije, bez koraka
    const o = live(day.steps);
    if (o) patch.steps = { ...o, u, kcal: Math.round(kcal) };
  }
  if (Object.keys(patch).length) await rest('rpc/put_day_as', { method: 'POST', body: JSON.stringify({ uid: m.id, d, patch }) });
  let out = '✓ ĐokApp';
  if (n != null) {
    const goal = goalOn(await doc(m.id, 'cfg'), d);
    const pct = Math.round((n / goal) * 100);
    out = n >= goal ? `🎉 ${fmt(n)} koraka — cilj ${fmt(goal)} ispunjen (${pct} %)` : `👣 ${fmt(n)} koraka · još ${fmt(goal - n)} do cilja ${fmt(goal)} (${pct} %)`;
    if (d !== L.date) out += ` · ${d}`;
    if (n >= goal && d === L.date && await once(`goal:${m.id}:${d}`)) {
      await pushTo(m.id, { title: '🎉 Dnevni cilj ispunjen!', body: `${fmt(n)} koraka — cilj je bio ${fmt(goal)}. Svaka čast!`, tag: 'koraci', url: './#/koraci', kind: 'goal' });
    }
  }
  if (patch.w) out += ` · masa ${fmt1(patch.w.kg)} kg`;
  if (patch.sleep) out += ` · san ${fmt1(patch.sleep.h)} h`;
  if (patch.hr) out += ` · puls ${patch.hr.bpm}`;
  return txt(out);
}

// ------------------------------------------------------------------ podsetnici
async function weekSummary(uid: string, today: string, cfg: RecMap, meds: RecMap): Promise<string> {
  const from = addDays(today, -7), to = addDays(today, -1);
  const rows: Rec[] = await rest(`days?select=date,data&user_id=eq.${uid}&date=gte.${addDays(today, -21)}&date=lte.${today}&order=date`);
  const by: Record<string, RecMap> = Object.fromEntries(rows.map(r => [r.date, r.data]));
  const parts: string[] = [];
  let sum = 0, cnt = 0, hits = 0, food = 0, kcal = 0, due = 0, ok = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(from, i), day = by[d] || {};
    const st = live(day.steps);
    if (st) { sum += st.n; cnt++; if (st.n >= goalOn(cfg, d)) hits++; }
    const f = Object.entries(day).filter(([k, v]) => k.startsWith('f:') && live(v));
    if (f.length) { food++; kcal += f.reduce((a, [, v]) => a + (v.kcal || 0), 0); }
    for (const x of dueSlots(meds, d, i + 1)) { due++; if (taken(day, x.id, x.slot)) ok++; }
  }
  if (cnt) parts.push(`👣 prosek ${fmt(sum / cnt)} koraka, cilj ${hits}/7`);
  const ws = Object.keys(by).filter(d => live(by[d].w)).sort();
  const last = ws.filter(d => d <= today).pop();
  const prev = ws.filter(d => d <= addDays(today, -7)).pop();
  if (last) {
    const kg = by[last].w.kg;
    parts.push(`⚖️ ${fmt1(kg)} kg` + (prev && prev !== last ? ` (${kg - by[prev].w.kg > 0 ? '+' : ''}${fmt1(kg - by[prev].w.kg)})` : ''));
  }
  if (food) parts.push(`🍽️ prosek ${fmt(kcal / food)} kcal (${food} dana upisano)`);
  if (due) parts.push(`💊 ${Math.round((ok / due) * 100)} % lekova`);
  void to;
  return parts.join(' · ');
}

async function remind(uid: string, subs: Rec[], L: ReturnType<typeof local>): Promise<number> {
  const [cfg, meds, day] = await Promise.all([doc(uid, 'cfg'), doc(uid, 'meds'), dayData(uid, L.date)]);
  const rem = { ...REM, ...((live(cfg.settings) || {}).rem || {}) };
  const out: { key: string; msg: Rec }[] = [];
  const inWin = (t: number | null, len = 20) => t != null && L.min >= t && L.min < t + len;

  if (rem.meds) {
    const slots = new Map<string, ReturnType<typeof dueSlots>>();
    for (const x of dueSlots(meds, L.date, L.wd)) slots.set(x.slot, [...(slots.get(x.slot) || []), x]);
    for (const [slot, items] of slots) {
      const t = hm(slot), miss = items.filter(x => !taken(day, x.id, slot));
      if (!miss.length || t == null) continue;
      const names = miss.map(x => x.name + (x.dose ? ` (${x.dose})` : '')).join(', ');
      if (inWin(t)) out.push({ key: `med:${uid}:${L.date}:${slot}`, msg: { title: `💊 ${slot} — vreme je za terapiju`, body: names, tag: `med${slot}`, url: './#/lekovi', kind: 'med' } });
      if (rem.medsLate && inWin(t + 90)) out.push({ key: `medl:${uid}:${L.date}:${slot}`, msg: { title: `💊 Nije označeno (${slot})`, body: `${names} — ako si uzeo, štikliraj u aplikaciji.`, tag: `med${slot}`, url: './#/lekovi', kind: 'med' } });
    }
  }
  const wday = (live(cfg.profile) || {}).weighDay || 1;
  if (rem.weigh && L.wd === wday && !live(day.w)) {
    if (inWin(hm(rem.weighAt) ?? 450, 30)) out.push({ key: `weigh:${uid}:${L.date}`, msg: { title: `⚖️ ${DAY_NAME[wday]} je — vreme za vagu`, body: 'Izmeri se posle buđenja, pre doručka, i upiši masu u ĐokApp.', tag: 'masa', url: './#/masa?unos=1', kind: 'weigh' } });
    if (inWin(20 * 60, 30)) out.push({ key: `weigh2:${uid}:${L.date}`, msg: { title: '⚖️ Još nema mase za danas', body: 'Ako si se izmerio, upiši rezultat — grafikon zavisi od svakog merenja.', tag: 'masa', url: './#/masa?unos=1', kind: 'weigh' } });
  }
  if (rem.steps && inWin(hm(rem.stepsAt) ?? 1140, 30)) {
    const goal = goalOn(cfg, L.date), n = (live(day.steps) || {}).n || 0;
    if (n < goal) {
      const min = Math.max(5, Math.ceil((goal - n) / 100 / 5) * 5);
      out.push({ key: `steps:${uid}:${L.date}`, msg: n
        ? { title: `👣 Još ${fmt(goal - n)} koraka do cilja`, body: `Imaš ${fmt(n)} od ${fmt(goal)}. Šetnja od ~${min} min i cilj je tvoj!`, tag: 'koraci', url: './#/koraci', kind: 'steps' }
        : { title: '👣 Još nema koraka za danas', body: 'Pokreni prečicu „Forma koraci" ili upiši korake ručno.', tag: 'koraci', url: './#/koraci', kind: 'steps' } });
    }
  }
  const fast = live(cfg.fast);
  if (rem.fast && fast && fast.on) {
    const f = await fastStart(uid, L.date, day, fast);
    if (f) {
      const end = f + (fast.plan || 16) * 36e5, now = Date.now();
      if (now >= end && now < end + 30 * 6e4) out.push({ key: `fast:${uid}:${f}`, msg: { title: `🍽️ Post ${fast.plan || 16}:${24 - (fast.plan || 16)} je gotov`, body: 'Možeš da jedeš — upiši obrok, tajmer počinje iz početka.', tag: 'post', url: './#/danas', kind: 'fast' } });
    }
  }
  if (rem.weekly && L.wd === 1 && inWin(hm(rem.weeklyAt) ?? 540, 30)) {
    const s = await weekSummary(uid, L.date, cfg, meds);
    if (s) out.push({ key: `week:${uid}:${L.date}`, msg: { title: '📊 Tvoja prošla nedelja', body: s, tag: 'nedelja', url: './#/danas', kind: 'weekly' } });
  }
  let n = 0;
  for (const o of out) if (await once(o.key)) n += await pushTo(uid, o.msg, subs);
  return n;
}

// vreme (Beograd) → ms
function tzMs(d: string, t: string): number {
  const [y, mo, da] = d.split('-').map(Number), mm = hm(t) ?? 720;
  const want = Date.UTC(y, mo - 1, da, 0, mm);
  let g = want;
  for (let i = 0; i < 2; i++) {
    const L = local(new Date(g)), [ly, lm, ld] = L.date.split('-').map(Number);
    g -= Date.UTC(ly, lm - 1, ld, 0, L.min) - want;
  }
  return g;
}
// početak posta: poslednji upisan obrok (danas/juče), ili ručni početak ako je upisan posle njega
async function fastStart(uid: string, today: string, day: RecMap, fast: Rec): Promise<number | null> {
  const yday = await dayData(uid, addDays(today, -1));
  let last: { ms: number; u: number } | null = null;
  for (const [d, data] of [[today, day], [addDays(today, -1), yday]] as [string, RecMap][]) {
    for (const [k, v] of Object.entries(data)) {
      if (!k.startsWith('f:') || !live(v) || !v.t) continue;
      const ms = tzMs(d, v.t);
      if (ms <= Date.now() + 6e4 && (!last || ms > last.ms)) last = { ms, u: v.u || 0 };
    }
  }
  if (fast.start && (!last || (fast.startU || 0) > last.u)) return fast.start;
  return last ? last.ms : null;
}

async function tick() {
  const L = local();
  const subs: Rec[] = await rest('push_subs?select=*');
  const by = new Map<string, Rec[]>();
  for (const s of subs) by.set(s.user_id, [...(by.get(s.user_id) || []), s]);
  let sent = 0;
  for (const [uid, list] of by) {
    try { sent += await remind(uid, list, L); } catch (e) { console.error('remind', uid, e); }
  }
  if (L.min === 180) await rest(`sent_log?at=lt.${new Date(Date.now() - 8 * 864e5).toISOString()}`, { method: 'DELETE' }).catch(() => {});
  return { ok: true, users: by.size, sent, at: `${L.date} ${Math.floor(L.min / 60)}:${String(L.min % 60).padStart(2, '0')}` };
}

async function userFromJwt(req: Request): Promise<Rec | null> {
  const auth = req.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const r = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: req.headers.get('apikey') || KEY, Authorization: auth } });
  if (!r.ok) return null;
  const u = await r.json();
  return u && u.id ? u : null;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const url = new URL(req.url);
    if (url.searchParams.has('t')) {
      // Prečica šalje broj u telu (POST, JSON ili forma): broj u linku iPhone piše sa razmakom za hiljade („1 495"),
      // a link sa razmakom server odbija sa „400 Bad Request" pre nego što stigne do nas
      const sp = new URLSearchParams(url.searchParams);
      if (req.method === 'POST') {
        const raw = await req.text().catch(() => '');
        let b: unknown = null;
        try { b = JSON.parse(raw); } catch { b = Object.fromEntries(new URLSearchParams(raw)); }
        if (b && typeof b === 'object') for (const k of ['s', 'km', 'kg', 'kcal', 'd', 'hr', 'puls', 'sleep', 'san']) {
          const v = (b as Rec)[k];
          if (v != null && v !== '') sp.set(k, String(v));
        }
      }
      return await steps(sp);
    }
    if (req.method !== 'POST') return txt('ĐokApp ✓');
    const body = await req.json().catch(() => ({}));
    if (body.type === 'tick') {
      if (!SECRET || req.headers.get('x-forma-secret') !== SECRET) return json({ error: 'forbidden' }, 403);
      return json(await tick());
    }
    const user = await userFromJwt(req);
    if (!user) return json({ error: 'Nisi prijavljen.' }, 401);
    if (body.type === 'test') {
      const n = await pushTo(user.id, { title: '🔔 ĐokApp radi', body: 'Obaveštenja stižu na ovaj uređaj.', tag: 'test', url: './#/danas', kind: 'test' });
      return json({ ok: true, sent: n });
    }
    return json({ error: 'Nepoznat zahtev.' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
