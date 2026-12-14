// Slike napretka — samo na ovom uređaju (IndexedDB), nikad se ne šalju na server.
const DB = 'djokapp-photos', ST = 'photos';
let dbp = null;

function db() {
  return dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(ST, mode), s = t.objectStore(ST);
    const out = fn(s);
    t.oncomplete = () => res(out && 'result' in out ? out.result : out);
    t.onerror = () => rej(t.error);
  });
}

// slika → JPEG (najviše 1280 px) + mala sličica za mrežu
async function shrink(file, max, q) {
  const bmp = await (window.createImageBitmap ? createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null) : null) || await new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('Slika ne može da se otvori.'));
    img.src = URL.createObjectURL(file);
  });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(b => res(b), 'image/jpeg', q));
}

export async function add(file, d, kg) {
  const [blob, thumb] = await Promise.all([shrink(file, 1280, 0.85), shrink(file, 360, 0.75)]);
  const rec = { id: `${d}-${Date.now().toString(36)}`, d, kg: kg ?? null, blob, thumb, at: Date.now() };
  await tx('readwrite', s => s.put(rec));
  try { await navigator.storage?.persist?.(); } catch (e) { /* nije podržano */ }
  return rec;
}
export async function list() {
  const all = await tx('readonly', s => s.getAll());
  return (all || []).sort((a, b) => (a.d === b.d ? b.at - a.at : a.d < b.d ? 1 : -1));
}
export const get = id => tx('readonly', s => s.get(id));
export const remove = id => tx('readwrite', s => s.delete(id));

const urls = new Map();
export function url(rec, big = false) {
  const k = rec.id + (big ? ':b' : ':t');
  if (!urls.has(k)) urls.set(k, URL.createObjectURL(big ? rec.blob : rec.thumb));
  return urls.get(k);
}
