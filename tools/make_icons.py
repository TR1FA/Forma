"""Forma — ikonice aplikacije: SVG → PNG u svim veličinama, preko Edge pregledača (Playwright).

  py tools/make_icons.py            → icons/*.png + icons/icon.svg
  py tools/make_icons.py --preview  → pregled u scratch folderu (argument: folder)
"""
import math, pathlib, sys
from playwright.sync_api import sync_playwright

sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'icons'
FONT = "'Segoe UI Variable Display','Segoe UI',Arial,sans-serif"
RINGS = [(196, '#22c55e', .78), (158, '#f97316', .62), (120, '#38bdf8', .48)]


def art(scale=1.0, rounded=True, px=512, letter=True):
    rx = 116 if rounded else 0
    sw = 30
    rings = ''
    for r, col, p in RINGS:
        circ = 2 * math.pi * r
        rings += (f'<circle cx="256" cy="256" r="{r}" fill="none" stroke="{col}" stroke-opacity=".2" stroke-width="{sw}"/>'
                  f'<circle cx="256" cy="256" r="{r}" fill="none" stroke="{col}" stroke-width="{sw}" stroke-linecap="round" '
                  f'stroke-dasharray="{circ * p:.1f} {circ:.1f}" transform="rotate(-90 256 256)"/>')
    f = f'<text x="258" y="300" text-anchor="middle" font-family="{FONT}" font-weight="800" font-size="128" fill="#ffffff">F</text>' if letter else ''
    t = f'translate(256 256) scale({scale}) translate(-256 -256)'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="{px}" height="{px}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b1220"/><stop offset="1" stop-color="#0c3b3a"/></linearGradient>
    <radialGradient id="glow" cx=".3" cy=".2" r=".9"><stop offset="0" stop-color="#2dd4bf" stop-opacity=".28"/><stop offset=".6" stop-color="#2dd4bf" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="512" height="512" rx="{rx}" fill="url(#bg)"/><rect width="512" height="512" rx="{rx}" fill="url(#glow)"/>
  <g transform="{t}">{rings}{f}</g>
</svg>'''


def badge(px=96):
    """Jednobojna ikonica za traku obaveštenja: beli prsten sa F."""
    r, circ = 38, 2 * math.pi * 38
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="{px}" height="{px}">
  <circle cx="48" cy="48" r="{r}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-dasharray="{circ * .78:.1f} {circ:.1f}" transform="rotate(-90 48 48)"/>
  <text x="49" y="64" text-anchor="middle" font-family="{FONT}" font-weight="800" font-size="46" fill="#fff">F</text></svg>'''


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
        render(page, art(px=32, letter=False), 32, OUT / 'favicon-32.png')
        render(page, badge(96), 96, OUT / 'badge-96.png')
        b.close()
    print('Ikonice:', ', '.join(f.name for f in sorted(OUT.glob('*'))))


if __name__ == '__main__':
    main()
