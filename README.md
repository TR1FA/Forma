# TR1FA Forma

Lični dnevnik zdravlja za telefon (PWA): **masa** svakog ponedeljka sa grafikonom i trendom, **koraci** iz Apple Zdravlja
sa nivoima (5.000 → 15.000), **kalorije** (ugrađena baza namirnica, Open Food Facts, barkod), **lekovi i suplementi**
(dnevno, određeni dani, po potrebi, zalihe), voda, pritisak, trofeji i podsetnici.

**Aplikacija:** https://tr1fa.github.io/Forma/ — na iPhone-u: Safari → Podeli → *Dodaj na početni ekran*.

## Kako radi

- Čist HTML/JS (ES moduli), bez build koraka. Radi i bez interneta (service worker), podaci su na telefonu i na serveru.
- Server: Supabase (EU, Frankfurt) — nalog, sinhronizacija između uređaja, funkcija `forma`
  (prijem koraka iz prečice + podsetnici svakog minuta preko `pg_cron`, Web Push bez spoljnih biblioteka).
- Spajanje podataka: svaki dan i dokument je mapa zapisa `{ključ: {u: vreme, …}}`; noviji zapis pobeđuje
  (`forma_merge` u bazi), pa telefon, laptop i prečica ne gaze jedno drugo.
- Svaki korisnik vidi samo svoje podatke (RLS). Repozitorijum sadrži samo kod — nikakve lične podatke.

## Koraci iz Apple Zdravlja

Veb aplikacija na iPhone-u ne može sama da čita Zdravlje, pa prečica (Shortcuts) šalje zbir koraka na
`…/functions/v1/forma?t=<lični ključ>&s=<koraci>` (opciono `&km=`, `&kg=`, `&d=YYYY-MM-DD`).
Uputstvo korak po korak i lični link su u aplikaciji: Podešavanja → Apple Zdravlje.

## Održavanje

```
py tools/server.py setup <ime>   # šema, funkcija, cron, nalog, js/config.js
py tools/server.py deploy        # samo funkcija
py tools/server.py schema        # samo šema (podaci ostaju)
py tools/server.py logs | users | tick | password <ime>
py tools/make_icons.py           # ikonice
```

Pri svakom izdanju povećaj `CACHE` u `sw.js` i `VERSION` u `js/version.js`.
