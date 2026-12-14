"""ĐokApp — ikonice aplikacije (grb „Aurora" sa ćiriličnim Ђ): SVG → PNG u svim veličinama, preko Edge pregledača (Playwright).

  py tools/make_icons.py            → icons/*.png + icons/icon.svg
  py tools/make_icons.py --preview  → pregled u scratch folderu (argument: folder)
"""
import math, pathlib, sys
from playwright.sync_api import sync_playwright

sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'icons'
FONT = "'Segoe UI Variable Display','Segoe UI',Arial,sans-serif"
def art(scale=1.0, rounded=True, px=512, letter=True):
    """Grb „Aurora": preliv zelena → plava → ljubičasta, beli prsten (76 %) i ćirilično Ђ."""
    rx = 116 if rounded else 0
    r, sw, p = 168, 36, .76
    c = 2 * math.pi * r
    xe, ye = 256 + r * math.sin(2 * math.pi * p), 256 - r * math.cos(2 * math.pi * p)
    t = f'translate(256 256) scale({scale}) translate(-256 -256)'
    let = (f'<text x="256" y="330" text-anchor="middle" font-family="{FONT}" font-weight="800" font-size="210" fill="#fff" filter="url(#sh)">Ђ</text>'
           if letter else '')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="{px}" height="{px}">
  <defs>
    <filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#000" flood-opacity=".28"/></filter>
    <filter id="gl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="10"/></filter>
    <linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#10b981"/><stop offset=".5" stop-color="#0ea5e9"/><stop offset="1" stop-color="#6366f1"/></linearGradient>
    <radialGradient id="g1" cx=".12" cy=".08" r=".6"><stop offset="0" stop-color="#bef264" stop-opacity=".9"/><stop offset="1" stop-color="#bef264" stop-opacity="0"/></radialGradient>
    <radialGradient id="g2" cx=".95" cy=".95" r=".6"><stop offset="0" stop-color="#c026d3" stop-opacity=".75"/><stop offset="1" stop-color="#c026d3" stop-opacity="0"/></radialGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <clipPath id="clip"><rect width="512" height="512" rx="{rx}"/></clipPath>
  </defs>
  <g clip-path="url(#clip)">
    <rect width="512" height="512" fill="url(#b)"/><rect width="512" height="512" fill="url(#g1)"/><rect width="512" height="512" fill="url(#g2)"/><rect width="512" height="512" fill="url(#sheen)"/>
    <g transform="{t}">
      <circle cx="256" cy="256" r="{r}" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="{sw}"/>
      <circle cx="256" cy="256" r="{r}" fill="none" stroke="#fff" stroke-width="{sw}" stroke-linecap="round" stroke-dasharray="{c * p:.1f} {c:.1f}" transform="rotate(-90 256 256)" filter="url(#sh)"/>
      <circle cx="{xe:.1f}" cy="{ye:.1f}" r="26" fill="#fff" opacity=".7" filter="url(#gl)"/>
      {let}
    </g>
  </g>
</svg>'''


def badge(px=96):
    """Jednobojna ikonica za traku obaveštenja: beli prsten sa Ђ."""
    r, circ = 38, 2 * math.pi * 38
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="{px}" height="{px}">
  <circle cx="48" cy="48" r="{r}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-dasharray="{circ * .76:.1f} {circ:.1f}" transform="rotate(-90 48 48)"/>
  <text x="48" y="64" text-anchor="middle" font-family="{FONT}" font-weight="800" font-size="46" fill="#fff">Ђ</text></svg>'''


def render(page, svg, size, path, transparent=True):
    page.set_viewport_size({'width': size, 'height': size})
    page.set_content(f'<html><body style="margin:0;background:transparent"><div style="width:{size}px;height:{size}px">{svg}</div></body></html>')
    page.wait_for_timeout(150)
    page.screenshot(path=str(path), omit_background=transparent, clip={'x': 0, 'y': 0, 'width': size, 'height': size})


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(channel='msedge', headless=True)
        page = b.new_page(device_scale_factor=1)
        if '--preview' in sys.argv:
            out = pathlib.Path(sys.argv[sys.argv.index('--preview') + 1])
            out.mkdir(parents=True, exist_ok=True)
            page.set_viewport_size({'width': 520, 'height': 300})
            page.set_content(f'<html><body style="margin:20px;display:flex;gap:24px;align-items:center;background:#e9eef5">{art(px=256)}{art(px=64)}{art(px=40)}<div style="background:#333;padding:8px">{badge(48)}</div></body></html>')
            page.wait_for_timeout(200)
            page.screenshot(path=str(out / 'icon-preview.png'))
            print(out / 'icon-preview.png')
            return
        OUT.mkdir(exist_ok=True)
        (OUT / 'icon.svg').write_text(art(), encoding='utf-8')
        render(page, art(px=512), 512, OUT / 'icon-512.png')
        render(page, art(px=192), 192, OUT / 'icon-192.png')
        render(page, art(scale=0.8, rounded=False, px=512), 512, OUT / 'icon-maskable-512.png', transparent=False)
        render(page, art(rounded=False, px=180), 180, OUT / 'apple-touch-icon.png', transparent=False)
        render(page, art(px=32), 32, OUT / 'favicon-32.png')
        render(page, badge(96), 96, OUT / 'badge-96.png')
        b.close()
    print('Ikonice:', ', '.join(f.name for f in sorted(OUT.glob('*'))))


if __name__ == '__main__':
    main()
