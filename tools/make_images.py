"""Erzeugt App-Symbole, Ladebild, iPhone-Startbilder und Landkarten aus Krigus Quellbildern.

Quellbilder (beliebig gross, werden nur verkleinert):
  art/symbol-quelle.jpg        quadratisch, das App-Symbol
  art/startbild-quelle.jpg     Hochformat 9:16, Ladebildschirm, iPhone-Startbild und Hauptmenü
  art/karte-<welt>-quelle.jpg  Hochformat 9:16, Landkarte einer Welt (wird nicht zugeschnitten)

Neue Bilder: Datei in art/ ersetzen, dann  python3 tools/make_images.py  und  python3 tools/make_sw.py
Braucht Pillow (pip install pillow).
"""
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, *a)

# iPhone-Bildschirme im Hochformat: (Breite, Höhe in CSS-Pixeln, Pixeldichte)
IPHONES = [
    (440, 956, 3), (402, 874, 3), (420, 912, 3), (430, 932, 3), (393, 852, 3), (428, 926, 3),
    (390, 844, 3), (375, 812, 3), (414, 896, 3), (414, 896, 2), (375, 667, 2), (414, 736, 3),
]


def cover(im, w, h, cy=0.5):
    """Bild so skalieren und zuschneiden, dass es w x h ganz füllt."""
    s = max(w / im.width, h / im.height)
    r = im.resize((max(w, round(im.width * s)), max(h, round(im.height * s))), Image.LANCZOS)
    x = (r.width - w) // 2
    y = round((r.height - h) * cy)
    return r.crop((x, y, x + w, y + h))


def main():
    sym = Image.open(P('art', 'symbol-quelle.jpg')).convert('RGB')
    n = min(sym.size)
    sym = sym.crop(((sym.width - n) // 2, (sym.height - n) // 2, (sym.width + n) // 2, (sym.height + n) // 2))
    # Normale Symbole etwas enger zuschneiden, damit das Motiv auf dem Handy grösser wirkt.
    # Die "maskable"-Symbole bleiben ganz, weil Android dort selbst rund zuschneidet.
    k = round(n * 0.085)
    tight = sym.crop((k, k, n - k, n - k))
    for size, src, name in [(180, tight, 'icon-180.png'), (192, tight, 'icon-192.png'), (512, tight, 'icon-512.png'),
                            (192, sym, 'icon-maskable-192.png'), (512, sym, 'icon-maskable-512.png')]:
        src.resize((size, size), Image.LANCZOS).save(P(name), optimize=True)

    # Landkarten: ganz, nur auf höchstens 1125 Pixel Breite verkleinert (die Level-Knöpfe sitzen in Prozent des Bildes)
    for n in sorted(os.listdir(P('art'))):
        if n.startswith('karte-') and n.endswith('-quelle.jpg'):
            k = Image.open(P('art', n)).convert('RGB')
            if k.width > 1125:
                k = k.resize((1125, round(k.height * 1125 / k.width)), Image.LANCZOS)
            k.save(P(n.replace('-quelle', '')), quality=80, optimize=True, progressive=True)

    start = Image.open(P('art', 'startbild-quelle.jpg')).convert('RGB')
    cover(start, 1080, 1920).save(P('startbild.jpg'), quality=82, optimize=True, progressive=True)
    os.makedirs(P('splash'), exist_ok=True)
    for old in os.listdir(P('splash')):
        os.remove(P('splash', old))
    links = []
    for w, h, d in IPHONES:
        pw, ph = w * d, h * d
        name = f'splash/{pw}x{ph}.jpg'
        if not os.path.exists(P(name)):
            cover(start, pw, ph).save(P(name), quality=78, optimize=True, progressive=True)
        links.append(f'<link rel="apple-touch-startup-image" media="screen and (device-width:{w}px) and (device-height:{h}px) and (-webkit-device-pixel-ratio:{d}) and (orientation:portrait)" href="{name}">')
    print('Symbole, startbild.jpg, Landkarten und', len(links), 'iPhone-Startbilder geschrieben.')
    print('Diese Zeilen gehören in den <head> von index.html:')
    print('\n'.join(links))


if __name__ == '__main__':
    main()
