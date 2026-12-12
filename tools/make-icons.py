# -*- coding: utf-8 -*-
"""يولّد أيقونة التطبيق وشاشة البداية برمجيًا (مدينة مكعبات ذهبية على ليل أزرق)."""
from PIL import Image, ImageDraw
import os

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'icons')
os.makedirs(OUT, exist_ok=True)

BG_TOP = (18, 34, 52)
BG_BOT = (9, 18, 28)
GOLD = (233, 196, 106)
GOLD_2 = (240, 179, 87)
STONE = (223, 213, 190)
BLUE = (95, 143, 176)
GREEN = (125, 154, 100)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def draw_scene(img, S):
    d = ImageDraw.Draw(img)
    # سماء متدرجة
    for y in range(S):
        d.line([(0, y), (S, y)], fill=lerp(BG_TOP, BG_BOT, y / S))
    u = S / 100.0
    # أرض
    d.rectangle([0, 74 * u, S, S], fill=(28, 44, 58))
    # مبانٍ
    d.rectangle([8 * u, 46 * u, 26 * u, 78 * u], fill=(72, 92, 108))
    d.rectangle([10 * u, 50 * u, 24 * u, 54 * u], fill=(150, 180, 200))
    d.rectangle([28 * u, 38 * u, 50 * u, 78 * u], fill=STONE)
    for i in range(3):
        for j in range(4):
            d.rectangle([(31 + i * 6) * u, (42 + j * 9) * u, (35 + i * 6) * u, (46 + j * 9) * u], fill=(46, 66, 84))
    d.rectangle([54 * u, 52 * u, 72 * u, 78 * u], fill=BLUE)
    d.rectangle([74 * u, 44 * u, 92 * u, 78 * u], fill=GREEN)
    # قبة ذهبية + مئذنة
    d.ellipse([36 * u, 24 * u, 50 * u, 42 * u], fill=GOLD)
    d.rectangle([41 * u, 20 * u, 45 * u, 26 * u], fill=GOLD_2)
    d.rectangle([60 * u, 16 * u, 64 * u, 44 * u], fill=STONE)
    d.ellipse([58 * u, 11 * u, 66 * u, 19 * u], fill=GOLD)
    # نجوم
    for (x, y) in [(18, 16), (70, 12), (86, 26), (30, 8)]:
        d.ellipse([(x - 1.2) * u, (y - 1.2) * u, (x + 1.2) * u, (y + 1.2) * u], fill=(255, 240, 200))


for size in (48, 72, 96, 144, 192, 512):
    img = Image.new('RGB', (size, size))
    draw_scene(img, size)
    img.save(os.path.join(OUT, f'icon-{size}.png'))

# شاشة بداية كبيرة
splash = Image.new('RGB', (1024, 1024))
draw_scene(splash, 1024)
splash.save(os.path.join(OUT, 'splash-1024.png'))

# أيقونة SVG بنفس الأسلوب
svg = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#122234"/><stop offset="1" stop-color="#09121c"/>
  </linearGradient></defs>
  <rect width="100" height="100" rx="18" fill="url(#sky)"/>
  <rect y="74" width="100" height="26" fill="#1c2c3a"/>
  <rect x="8" y="46" width="18" height="32" fill="#485c6c"/>
  <rect x="10" y="50" width="14" height="4" fill="#96b4c8"/>
  <rect x="28" y="38" width="22" height="40" fill="#dfd5be"/>
  <g fill="#2e4254">
    <rect x="31" y="42" width="4" height="4"/><rect x="37" y="42" width="4" height="4"/><rect x="43" y="42" width="4" height="4"/>
    <rect x="31" y="51" width="4" height="4"/><rect x="37" y="51" width="4" height="4"/><rect x="43" y="51" width="4" height="4"/>
    <rect x="31" y="60" width="4" height="4"/><rect x="37" y="60" width="4" height="4"/><rect x="43" y="60" width="4" height="4"/>
  </g>
  <rect x="54" y="52" width="18" height="26" fill="#5f8fb0"/>
  <rect x="74" y="44" width="18" height="34" fill="#7d9a64"/>
  <ellipse cx="43" cy="33" rx="7" ry="9" fill="#e9c46a"/>
  <rect x="41" y="20" width="4" height="6" fill="#f0b357"/>
  <rect x="60" y="16" width="4" height="28" fill="#dfd5be"/>
  <circle cx="62" cy="15" r="4" fill="#e9c46a"/>
  <circle cx="18" cy="16" r="1.2" fill="#fff0c8"/><circle cx="70" cy="12" r="1.2" fill="#fff0c8"/>
  <circle cx="86" cy="26" r="1.2" fill="#fff0c8"/><circle cx="30" cy="8" r="1.2" fill="#fff0c8"/>
</svg>
'''
open(os.path.join(OUT, 'icon.svg'), 'w', encoding='utf-8').write(svg)
print('icons:', sorted(os.listdir(OUT)))
