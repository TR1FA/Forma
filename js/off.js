// Open Food Facts (otvorena baza proizvoda sa etiketa) + skener barkoda (kamera).
const API = 'https://world.openfoodfacts.org';
const FIELDS = 'code,product_name,product_name_sr,generic_name,brands,nutriments,serving_quantity,serving_size,quantity';

function toFood(p) {
  if (!p) return null;
  const n = p.nutriments || {};
  let kcal = n['energy-kcal_100g'];
  if (kcal == null && n.energy_100g != null) kcal = n.energy_100g / 4.184;
  const name = (p.product_name_sr || p.product_name || p.generic_name || '').trim();
  if (kcal == null || !name) return null;
  const liquid = /(^|\s)(ml|l|cl)\b/i.test(p.quantity || '') || /ml\b/i.test(p.serving_size || '');
  const r1 = v => (v == null || isNaN(v) ? 0 : Math.round(v * 10) / 10);
  const por = [];
  const sq = parseFloat(p.serving_quantity);
  if (sq > 0) por.push(['porcija', Math.round(sq)]);
  const pk = /^(\d+(?:[.,]\d+)?)\s*(g|ml)$/i.exec((p.quantity || '').trim());
  if (pk) { const g = Math.round(parseFloat(pk[1].replace(',', '.'))); if (g > 0 && g <= 3000 && g !== Math.round(sq)) por.push(['pakovanje', g]); }
  return {
    id: 'o:' + p.code, name, brand: (p.brands || '').split(',')[0].trim(), code: p.code, src: 'off',
    kcal: Math.round(kcal), p: r1(n.proteins_100g), c: r1(n.carbohydrates_100g), f: r1(n.fat_100g),
    unit: liquid ? 'ml' : 'g', por,
  };
}

export async function search(q) {
  const url = `${API}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=30&sort_by=unique_scans_n&fields=${FIELDS}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(r.status === 429 ? 'Previše pretraga — sačekaj minut.' : 'Baza proizvoda trenutno ne odgovara.');
  const j = await r.json();
  return (j.products || []).map(toFood).filter(Boolean);
}
export async function byCode(code) {
  const r = await fetch(`${API}/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('Baza proizvoda trenutno ne odgovara.');
  const j = await r.json();
  return j.status === 1 ? toFood({ ...j.product, code: j.product?.code || code }) : null;
}

// ---------------------------------------------------------------- skener
function loadScript(src) {
  return new Promise((res, rej) => {
    if (window.ZXing) return res();
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error('Skener nije učitan (nema interneta?).'));
    document.head.appendChild(s);
  });
}
// Vraća funkciju za zaustavljanje. onCode(code) se poziva jednom.
export async function startScan(video, onCode) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Kamera nije dostupna u ovom pregledaču.');
  let done = false;
  const fire = c => { if (!done && c) { done = true; onCode(c); } };
  if ('BarcodeDetector' in window) {
    try {
      const det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      video.srcObject = stream;
      await video.play();
      let raf = 0;
      const loop = async () => {
        if (done) return;
        try { const r = await det.detect(video); if (r && r[0]) fire(r[0].rawValue); } catch (e) {}
        raf = requestAnimationFrame(loop);
      };
      loop();
      return () => { done = true; cancelAnimationFrame(raf); stream.getTracks().forEach(t => t.stop()); };
    } catch (e) { /* pada na ZXing */ }
  }
  await loadScript('lib/zxing.min.js');
  const Z = window.ZXing;
  const hints = new Map();
  hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E, Z.BarcodeFormat.CODE_128]);
  const reader = new Z.BrowserMultiFormatReader(hints, 300);
  await reader.decodeFromConstraints({ video: { facingMode: 'environment' }, audio: false }, video, res => { if (res) fire(res.getText()); });
  return () => { done = true; try { reader.reset(); } catch (e) {} };
}
