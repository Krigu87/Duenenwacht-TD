"""Make recoloured variants of Kenney's colormap: desert terrain, blue towers, red aliens.
Each swatch is a 32x128 column; we keep its vertical gradient (ratio to its top pixel)
and re-tint it with a new base colour."""
from PIL import Image
import sys

import os
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'models', 'Textures', 'colormap.png')
OUT = os.path.join(HERE, '..', 'models', 'Textures') + os.sep

def hexrgb(h):
    h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def recolor(mapping, name, darken_rest=None):
    im = Image.open(SRC).convert('RGB'); px = im.load()
    for (row, col), spec in mapping.items():
        top, bottom = (spec if isinstance(spec, tuple) else (spec, None))
        top = hexrgb(top); bottom = hexrgb(bottom) if bottom else None
        x0, y0 = col * 32, row * 128
        base = px[x0 + 16, y0 + 2]
        bl = sum(base) / 3 or 1
        for y in range(y0, y0 + 128):
            t = (y - y0) / 127
            tgt = top if bottom is None else tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
            for x in range(x0, x0 + 32):
                p = px[x, y]
                if bottom is None:
                    k = (sum(p) / 3) / bl
                    px[x, y] = tuple(max(0, min(255, round(tgt[i] * k))) for i in range(3))
                else:
                    # keep the small per-pixel noise of the original gradient
                    ref = px[x0 + 16, y]
                    k = (sum(p) / 3) / (sum(ref) / 3 or 1)
                    px[x, y] = tuple(max(0, min(255, round(tgt[i] * k))) for i in range(3))
    if darken_rest:
        for (row, col), f in darken_rest.items():
            for y in range(row * 128, row * 128 + 128):
                for x in range(col * 32, col * 32 + 32):
                    p = px[x, y]; px[x, y] = tuple(min(255, round(c * f)) for c in p)
    im.save(OUT + name)

# Desert terrain: grass -> sand, road -> packed clay, dirt -> darker earth
recolor({
    (2, 8): ('#ecd09b', '#e3c38a'),
    (2, 9): ('#dcb57c', '#9a6c42'),
    (2, 0): ('#c4875a', '#bb7d52'),
    (2, 1): ('#c08257', '#8a5634'),
    (2, 2): ('#a8744c', '#9c6a45'),
    (2, 3): ('#9c6a45', '#6e4529'),
}, 'desert.png')

# Towers: orange accents -> steel blue, peach wood -> sand-wood
recolor({
    (2, 12): ('#3d8fe6', '#3486df'),
    (2, 13): ('#4b9cf0', '#2563b8'),
    (2, 14): ('#2f74cc', '#2a69bd'),
    (2, 15): ('#3a86e0', '#2456a8'),
    (2, 0): ('#d9a066', '#cf955c'),
    (2, 1): ('#d39a60', '#a06a3c'),
    (1, 4): ('#5a8fd6', '#5287d0'),
    (1, 5): ('#5a8fd6', '#2d528f'),
    (3, 2): ('#5a8fd6', '#5287d0'),
    (3, 3): ('#6aa0e6', '#3f6fb8'),
}, 'tower.png')

# Aliens: lilac/purple -> crimson, pink -> hot magenta, steel greys a bit darker
recolor({
    (1, 4): ('#e0425d', '#d63a55'),
    (1, 5): ('#e0425d', '#8f1f3e'),
    (3, 2): ('#e0425d', '#d63a55'),
    (3, 3): ('#ff5a7a', '#ff8fb0'),
    (1, 6): ('#ff4fa0', '#ff4fa0'),
    (1, 7): ('#ff4fa0', '#c23a8a'),
}, 'enemy.png', darken_rest={(3, 8): 0.62, (3, 9): 0.62, (3, 12): 0.66, (3, 13): 0.66, (3, 10): 0.7, (3, 11): 0.7})
# Varianten für neue Gegner (Raser gelb, Koloss stahlgrau, Schatten violett, Schlachtschiff dunkel mit Gold)
ENEMY_SW = [(1, 4), (1, 5), (3, 2), (3, 3), (1, 6), (1, 7)]
DARK = {(3, 8): 0.62, (3, 9): 0.62, (3, 12): 0.66, (3, 13): 0.66, (3, 10): 0.7, (3, 11): 0.7}
for name, a, b, c in [
    ('enemy-gelb.png', ('#ffb52e', '#f0a020'), ('#ffb52e', '#b8650f'), ('#fff07a', '#ffd040')),
    ('enemy-stahl.png', ('#8592a6', '#7a879b'), ('#8592a6', '#3c4657'), ('#ff8a3d', '#ff6a1a')),
    ('enemy-violett.png', ('#8a5cff', '#7a4cf0'), ('#8a5cff', '#3b1d8f'), ('#d2a0ff', '#b070ff')),
    ('enemy-boss.png', ('#3a2d4a', '#33283f'), ('#3a2d4a', '#140d1c'), ('#ffcf4a', '#ffb020')),
]:
    recolor({(1, 4): a, (1, 5): b, (3, 2): a, (3, 3): c, (1, 6): c, (1, 7): c}, name, darken_rest=DARK)

# Varianten für neue Türme (Frost eisblau, Säure grün, Radar gold), Holz wie bei den blauen Türmen
WOOD = {(2, 0): ('#d9a066', '#cf955c'), (2, 1): ('#d39a60', '#a06a3c')}
for name, a, b in [
    ('tower-frost.png', ('#bfe6ff', '#a8dcff'), ('#bfe6ff', '#5ea8d8')),
    ('tower-saeure.png', ('#5fcf6e', '#4cbf5c'), ('#5fcf6e', '#26803a')),
    ('tower-radar.png', ('#f0c04a', '#e3b03c'), ('#f0c04a', '#9a6a14')),
]:
    recolor({(2, 12): a, (2, 13): b, (2, 14): a, (2, 15): b, (1, 4): a, (1, 5): b, (3, 2): a, (3, 3): a, **WOOD}, name)
print('ok')
