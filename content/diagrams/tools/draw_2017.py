"""Generator for the 2017 Paper I pictures, read by hand (ADR-0039).

The questions are in content/papers/2017.json; each function here draws one question's
diagram and picture options, measured against the scan, under ../2017/<medium>/qNN/.
Run:  python3 -I tools/draw_2017.py ta 10 12
"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from svglib import *
from shape import outline_native
from draw_2026 import ntext, FAM, ground
from draw_2025 import gaxes, curve, dim, charge
from draw_2024 import hatch_ground, or_gate
from draw_2022 import res_lab, mid_head
from draw_2019 import mixed, water
from draw_2018 import vres, hres, support, tube_fill, smooth

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '2017')
R = {}
WORDS = {
    'icelens': {'ta': 'பனிக்கட்டி வில்லை', 'si': 'අයිස් කාචය'},
    'water0': {'ta': 'இல் உள்ள', 'si': 'හි ජලය'},
    'pump': {'ta': 'அமுக்கப் பம்பி/', 'si': 'පීඩන පොම්පය/'},
    'pump2': {'ta': 'திரவம் உள்ளே', 'si': 'ද්‍රවය ඇතුළු වීම'},
    'tank': {'ta': 'அமுக்கப்படுத்திய', 'si': 'පීඩනයට ලක් කරන'},
    'tank2': {'ta': 'திரவத் தொட்டி', 'si': 'ලද ටැංකිය'},
    'mud': {'ta': 'சேற்று நீர்', 'si': 'මඩ ජලය'},
    'heap': {'ta': 'குப்பைக் குவியல்', 'si': 'කුණු කන්ද'},
    'before': {'ta': 'தகர்ந்து விழுவதற்கு முன்னர்', 'si': 'කඩා වැටීමට පෙර'},
    'after': {'ta': 'தகர்ந்து விழுந்த பின்னர்', 'si': 'කඩා වැටීමෙන් පසු'},
    'pushed': {'ta': 'வெளியே தள்ளப்பட்ட', 'si': 'ඉහළට එසවුණු'},
    'houses': {'ta': 'வீடுகள்', 'si': 'නිවාස'},
    'marsh': {'ta': 'சேற்று நிலம்', 'si': 'වගුරු බිම'},
    'vacuum': {'ta': 'வெற்றிடம்', 'si': 'රික්තය'},
    'pressure': {'ta': 'அமுக்கம்', 'si': 'පීඩනය'},
    'gen': {'ta': 'ஆடல்', 'si': 'ප්‍රත්‍යාවර්ත'},
    'gen2': {'ta': 'வோல்ற்றளவுப்', 'si': 'වෝල්ටීයතා'},
    'gen3': {'ta': 'பிறப்பாக்கி', 'si': 'ජනකය'},
    'ground': {'ta': 'தரை', 'si': 'පොළොව'},
}
def W(k, med): return WORDS[k][med]
def save(med, q, name, d):
    p = f'{OUT}/{med}/q{q:02d}'; os.makedirs(p, exist_ok=True)
    open(f'{p}/{name}.svg', 'w').write(outline_native(d.svg()))
def reg(q):
    def f(fn): R[q] = fn; return fn
    return f
def opt_lab(d, x, y, k, size=17): d.text(x, y, f'({k})', size=size)
def hatch_wall(d, x, y1, y2, side=-1, step=8, h=8):
    """Vertical wall line with short hatch strokes on `side` (-1 left, +1 right)."""
    d.line(x, y1, x, y2, 1.8)
    for y in range(int(y1) + 2, int(y2), step): d.line(x, y + h, x + side * h, y, 1.1)
def ceiling(d, x1, x2, y, step=9, h=9):
    d.line(x1, y, x2, y, 1.8)
    for x in range(int(x1) + 2, int(x2), step): d.line(x, y, x + h, y - h, 1.1)

@reg(3)
def q3(med):
    d = D(250, 230)
    # L-shaped wire frame, open at X (top) and Y
    pts = [(225, 22), (40, 22), (40, 210), (95, 210), (95, 70), (225, 70)]
    d.poly(pts, w=1.8)
    d.text(238, 28, it('X'), size=18); d.text(238, 76, it('Y'), size=18)
    for (x, y, lab, lx, ly) in ((50, 140, 'A', 50, 158), (82, 140, 'B', 82, 158), (50, 112, 'C', 50, 102),
                                (82, 112, 'D', 82, 102), (70, 40, 'E', 84, 46)):
        d.dot(x, y, 3.2); d.text(lx, ly, it(lab), size=16, anchor='middle' if lab != 'E' else 'start')
    save(med, 3, 'diagram', d)

@reg(7)
def q7(med):
    d = D(380, 230); cx, top, bot = 190, 50, 210
    for y in range(48, 214, 15):
        d.line(14, y, 366, y, 1.1, '10 7')
    d.raw(f'<path d="M{cx},{top} Q{cx-34},{(top+bot)/2} {cx},{bot} Q{cx+34},{(top+bot)/2} {cx},{top} Z" fill="white" stroke="#111" stroke-width="1.8"/>')
    for y in (95, 130, 165):
        x2 = cx - 17 + abs(y - 130) * 0.2
        d.line(20, y, x2, y, 1.6); mid_head(d, 20, y, x2, y, 0.55, 11)
    ntext(d, 290, 22, W('icelens', med), med, size=16)
    d.raw(f'<path d="M262,28 Q215,28 {cx+6},{top+12}" fill="none" stroke="#111" stroke-width="1.2"/>'); d.arrowhead(cx + 6, top + 12, 120, 8)
    d.raw('<rect x="222" y="112" width="140" height="42" fill="white"/>')
    mixed(d, 226, 128, [('0 °C', False), (W('water0', med), True)], med, size=15)
    if med == 'ta': ntext(d, 226, 150, 'நீர்', med, size=15, anchor='start')
    save(med, 7, 'diagram', d)

@reg(8)
def q8(med):
    d = D(300, 290); ax, ay, by, bl, br = 150, 14, 250, 22, 278
    d.poly([(bl, by), (ax, ay), (br, by)], w=1.7)
    rows = 6; ys = [ay + 44 + (by - 34 - ay - 44) * k / 4 for k in range(5)] + [by]
    for k, y in enumerate(ys):
        n = k + 1; f = (y - ay) / (by - ay); x1, x2 = ax - (ax - bl) * f, ax + (br - ax) * f
        if n < 6:
            seg = (x2 - x1) / n
            for i in range(n):
                a, b = x1 + seg * i, x1 + seg * (i + 1)
                d.resistor(a, y, b, y, n=6, amp=4, length=min(24, seg - 8))
                d.text((a + b) / 2 - 2, y - 9, it('R'), size=14)
        else:
            seg = (x2 - x1 - 16) / 6; xs = []
            for i in range(6):
                a = x1 + seg * i + (16 if i >= 3 else 0); b = a + seg
                d.resistor(a, y, b, y, n=6, amp=4, length=min(24, seg - 8)); d.text((a + b) / 2 - 2, y - 9, it('R'), size=14)
            xc = x1 + seg * 3 + 8
            d.raw(f'<rect x="{xc-7}" y="{y-3}" width="14" height="6" fill="white"/>')
            d.line(xc - 4, y - 10, xc - 4, y + 10, 1.8); d.line(xc + 4, y - 5, xc + 4, y + 5, 3.6)
            d.text(xc, y + 28, it('V'), size=17)
    save(med, 8, 'diagram', d)

@reg(10)
def q10(med):
    shapes = {1: lambda u: 0.012 * u * u, 2: lambda u: 70, 3: lambda u: abs(u), 4: lambda u: u, 5: lambda u: -u}
    for k, f in shapes.items():
        d = D(190, 190); ox, oy = 90, 110
        d.arrow(ox, 182, ox, 12, 1.6, 10); d.arrow(18, oy, 178, oy, 1.6, 10)
        d.text(ox - 8, 22, it('a'), size=18, anchor='end'); d.text(180, oy + 6, it('x'), size=17, anchor='start')
        d.text(ox - 6, oy + 20, it('O'), size=17, anchor='end')
        lo, hi = (-62, 62) if k != 2 else (-62, 62)
        if k == 1: curve(d, lambda x: oy - f(x - ox), ox - 70, ox + 70, w=1.8)
        else: curve(d, lambda x: oy - f(x - ox), ox - 68, ox + 68, n=2 if k != 3 else 80, w=1.8)
        save(med, 10, f'option-{k}', d)

@reg(12)
def q12(med):
    d = D(170, 210); x1, x2, top, bot, lv = 20, 150, 10, 196, 80
    d.line(x1, top, x1, bot, 1.8); d.line(x1, bot, x2, bot, 1.8); d.line(x2, top, x2, bot, 1.8)
    d.line(x1, lv, x2, lv, 1.4); water(d, x1 + 1, lv + 2, x2 - x1 - 2, bot - lv - 3, 'c12')
    d.raw(f'<clipPath id="c12s"><circle cx="85" cy="{lv+20}" r="19"/></clipPath>')
    d.circle(85, lv + 20, 19, sw=1.6, fill='white')
    d.raw(f'<g clip-path="url(#c12s)">' + ''.join(f'<line x1="{60+i}" y1="{lv+45}" x2="{90+i}" y2="{lv-5}" stroke="#111" stroke-width="1"/>' for i in range(-10, 50, 5)) + '</g>')
    save(med, 12, 'diagram', d)

@reg(13)
def q13(med):
    d = D(330, 200)
    bank = 'M10,50 C70,50 90,62 120,110 C150,160 170,180 215,180 L322,180'
    # lake water clipped under the surface line
    d.raw(f'<clipPath id="c13"><path d="M80,60 L322,60 L322,180 L215,180 C170,180 150,160 120,110 C100,78 92,64 80,60 Z"/></clipPath><g clip-path="url(#c13)">')
    for j, y in enumerate(range(68, 182, 11)): d.line(60 - (j % 2) * 8, y, 330, y, 1.0, '9 7')
    d.raw('</g>')
    d.raw(f'<path d="{bank}" fill="none" stroke="#111" stroke-width="1.8"/>'); d.line(80, 60, 322, 60, 1.4)
    # trees and grass on the bank
    for x in (22, 36, 50):
        d.line(x, 50, x, 26, 1.4); d.raw(f'<ellipse cx="{x}" cy="22" rx="9" ry="6" fill="#111"/>')
    for x in (60, 66, 72): d.line(x, 50, x - 3, 38, 1); d.line(x, 50, x + 3, 40, 1)
    # metal block on the lake bed with the balloon
    bx = 252; d.raw(f'<rect x="{bx-9}" y="162" width="18" height="18" fill="#555" stroke="#111" stroke-width="1.4"/>')
    d.line(bx - 6, 162, bx - 3, 146, 1.1); d.line(bx + 6, 162, bx + 3, 146, 1.1)
    d.raw(f'<path d="M{bx},146 C{bx-22},140 {bx-22},106 {bx},104 C{bx+22},106 {bx+22},140 {bx},146 Z" fill="white" stroke="#111" stroke-width="1.6"/>')
    d.text(bx, 131, 'He', size=16)
    save(med, 13, 'diagram', d)

@reg(14)
def q14(med):
    d = D(170, 260); ax, ay, by, bx = 40, 20, 240, 150
    d.poly([(ax, ay), (ax, by), (bx, by)], close=True, w=1.8)
    for y in range(ay + 4, by, 9): d.line(ax, y, ax - 8, y + 8, 1.1)
    d.text(ax + 2, ay - 4, it('A'), size=17, anchor='start'); d.text(bx + 4, by + 16, it('B'), size=17, anchor='start')
    d.raw(f'<path d="M{ax},{ay+34} A34,34 0 0 0 {ax + 34*math.sin(math.atan((bx-ax)/(by-ay))):.1f},{ay + 34*math.cos(math.atan((bx-ax)/(by-ay))):.1f}" fill="none" stroke="#111" stroke-width="1.2"/>')
    d.text(ax + 6, ay + 52, '30°', size=14, anchor='start')
    save(med, 14, 'diagram', d)

@reg(15)
def q15(med):
    d = D(260, 160)
    d.raw('<path d="M30,60 C20,20 110,10 170,22 C230,30 230,50 222,70 C212,98 240,120 200,140 C150,160 60,150 34,120 C14,100 40,80 30,60 Z" fill="none" stroke="#111" stroke-width="1.7"/>')
    for (x, y, t, a) in ((40, 52, '+3' + it('q'), 'start'), (150, 34, '−2' + it('q'), 'start'), (178, 86, '+3' + it('q'), 'start'),
                         (98, 132, '−2' + it('q'), 'start')):
        d.dot(x - 6, y - 5, 2.8); d.text(x, y, t, size=16, anchor=a)
    d.dot(150, 66, 2.8); d.text(158, 71, it('X'), size=16, anchor='start')
    d.arrow(250, 75, 226, 75, 1.2, 8); d.text(252, 80, it('S'), size=16, anchor='start')
    save(med, 15, 'diagram', d)

@reg(16)
def q16(med):
    d = D(390, 150); Rd = 56
    spec = {'A': ((0.25, .06), (0.5, .1), (0.82, .17)), 'B': ((0.3, .17), (0.58, .06), (0.87, .1)),
            'C': ((0.25, .06), (0.55, .17), (0.87, .1))}
    for i, (lab, holes) in enumerate(spec.items()):
        cx, cy = 65 + i * 130, 64
        d.circle(cx, cy, Rd, sw=1.6, fill='#8a8a8a')
        for r, s in holes:
            for ang in range(0, 360, 90):
                a = math.radians(ang); d.circle(cx + r * Rd * math.cos(a), cy + r * Rd * math.sin(a), s * Rd, sw=1.2)
        d.text(cx, 144, f'({lab})', size=17)
    save(med, 16, 'diagram', d)

def transistor(d, x, y, s=22):
    """npn transistor: base bar at x, collector up, emitter down (arrow out)."""
    d.line(x, y - s * 0.7, x, y + s * 0.7, 2.4)
    d.line(x, y - s * 0.3, x + s, y - s, 1.6); d.line(x, y + s * 0.3, x + s, y + s, 1.6)
    d.arrowhead(x + s, y + s, math.degrees(math.atan2(s * 0.7, s)), 9)
    return (x + s, y - s), (x + s, y + s)

@reg(18)
def q18(med):
    d = D(270, 210); x = 90
    d.line(x - 30, 18, 175, 18, 1.6); d.text(180, 24, '9 V', size=16, anchor='start')
    vres(d, x, 18, 74, None); d.text(x + 10, 52, '4 kΩ', size=15, anchor='start')
    d.line(x, 74, 175, 74, 1.6); d.text(180, 80, it('V') + sub('C') + ' = 4 V', size=16, anchor='start')
    c, e = transistor(d, 68, 126)
    d.line(x, 74, x, c[1], 1.6); d.line(10, 126, 68, 126, 1.6, '4 3')
    d.line(e[0], e[1], e[0], 158, 1.6); d.line(e[0], 158, 175, 158, 1.6)
    d.line(e[0] - 30, 158, e[0], 158, 1.6); d.line(e[0] - 30, 158, e[0] - 30, 178, 1.6); ground(d, e[0] - 30, 180)
    save(med, 18, 'diagram', d)

def diode(d, x, y, right=True, led=False, s=9):
    """Diode on a horizontal wire centred at x; the caller draws the wire through it."""
    d.raw(f'<rect x="{x-s}" y="{y-s}" width="{2*s}" height="{2*s}" fill="white"/>')
    if right: d.poly([(x - s, y - s), (x - s, y + s), (x + s * 0.8, y)], close=True, w=1.4, fill='white'); d.line(x + s * 0.8, y - s, x + s * 0.8, y + s, 1.8)
    else: d.poly([(x + s, y - s), (x + s, y + s), (x - s * 0.8, y)], close=True, w=1.4, fill='white'); d.line(x - s * 0.8, y - s, x - s * 0.8, y + s, 1.8)
    d.line(x - s, y, x + s, y, 1.4) if False else None
    if led:
        for dx in (0, 7): d.arrow(x + dx - 2, y + s + 3, x + dx + 8, y + s + 15, 1.1, 6)

@reg(19)
def q19(med):
    d = D(300, 290); L, Rr = 30, 270
    y1, y2, y3, y4 = 30, 90, 150, 250
    d.line(L, y1, L, y4, 1.6); d.line(Rr, y1, Rr, y4, 1.6)
    for y, dirs, lab in ((y1, (1, 1, 0, 1), 'A'), (y2, (1, 1, 1, 1), 'B')):
        d.line(L, y, Rr, y, 1.6)
        for i, r in enumerate(dirs): diode(d, 75 + i * 50, y, bool(r), led=(i == 3))
        d.text(256, y + 28, it(lab), size=16)
    # row 3: two parallel pairs in series
    m1, m2 = 145, 160
    d.line(L, y3, 60, y3, 1.6); d.line(60, y3 - 18, 60, y3 + 18, 1.6)
    d.line(60, y3 - 18, m1, y3 - 18, 1.6); diode(d, 100, y3 - 18, True)
    d.line(60, y3 + 18, m1, y3 + 18, 1.6); diode(d, 82, y3 + 18, False); diode(d, 120, y3 + 18, True, led=True)
    d.text(128, y3 + 54, it('D'), size=16)
    d.line(m1, y3 - 18, m1, y3 + 18, 1.6); d.line(m1, y3, m2, y3, 1.6)
    d.line(m2, y3 - 18, m2, y3 + 18, 1.6)
    d.line(m2, y3 - 18, 250, y3 - 18, 1.6); diode(d, 205, y3 - 18, False)
    d.line(m2, y3 + 18, 250, y3 + 18, 1.6); diode(d, 185, y3 + 18, True); diode(d, 225, y3 + 18, True, led=True)
    d.text(234, y3 + 54, it('C'), size=16)
    d.line(250, y3 - 18, 250, y3 + 18, 1.6); d.line(250, y3, Rr, y3, 1.6)
    # supply branch: cell, switch, resistor
    d.line(L, y4, 72, y4, 1.6); d.line(72, y4 - 12, 72, y4 + 12, 1.8); d.line(80, y4 - 6, 80, y4 + 6, 3.6)
    d.text(76, y4 + 32, 'V', size=16)
    d.line(80, y4, 140, y4, 1.6); d.line(140, y4, 168, y4 - 12, 1.6); d.dot(140, y4, 2.5); d.dot(172, y4, 2.5)
    d.text(160, y4 + 22, it('S'), size=16)
    d.line(172, y4, 195, y4, 1.6); d.resistor(195, y4, 235, y4, n=6, amp=5, length=28); d.line(235, y4, Rr, y4, 1.6)
    save(med, 19, 'diagram', d)

def pulses(d, x0, y, u, hs, tend, h=22, t0lab=True, start=-0.9):
    """Digital waveform: high on each [a, b] in hs (units of u from t = 0 at x0)."""
    pts = [(x0 + start * u, y)]
    for a, b in hs:
        pts += [(x0 + a * u, y), (x0 + a * u, y - h), (x0 + b * u, y - h), (x0 + b * u, y)]
    if hs[-1][1] >= tend: pts = pts[:-1]
    else: pts.append((x0 + tend * u, y))
    d.poly(pts, w=1.6)
    if t0lab: d.line(x0, y - 4, x0, y + 5, 1.2); d.text(x0, y + 22, it('t') + ' = 0', size=15)

@reg(20)
def q20(med):
    d = D(390, 150); u = 22
    d.text(16, 42, it('A'), size=18); pulses(d, 50, 46, u, [(0, 1), (4, 5)], 8.6)
    d.text(16, 112, it('B'), size=18); pulses(d, 50, 116, u, [(0, 1), (2, 3), (6, 7)], 8.6)
    d.line(250, 58, 299, 58, 1.6); d.line(250, 102, 299, 102, 1.6)
    or_gate(d, 290, 80, 64, 76)
    d.line(354, 80, 372, 80, 1.6); d.text(378, 86, it('F'), size=18, anchor='start')
    save(med, 20, 'diagram', d)
    spec = {1: [(0, 1), (2, 3), (4, 5), (6, 7)], 2: [(0, 1)], 3: [(2, 3), (4, 5), (6, 7)], 4: [(2, 3), (4, 5)], 5: [(1, 9.6)]}
    for k, hs in spec.items():
        d = D(260, 80); pulses(d, 40, 40, 22, hs, 9.6, start=-1.4); save(med, 20, f'option-{k}', d)

def car(d, x, y, s=1.0):
    """Side view of a small car with its front at x, wheels on y."""
    L = 62 * s; h = 13 * s
    d.raw(f'<path d="M{x},{y-4*s} L{x-4*s},{y-h} L{x-L*0.35},{y-h-2*s} L{x-L*0.48},{y-h-10*s} L{x-L*0.72},{y-h-10*s} '
          f'L{x-L*0.82},{y-h} L{x-L},{y-h+2*s} L{x-L},{y-4*s} Z" fill="white" stroke="#111" stroke-width="1.3"/>')
    for wx in (x - L * 0.2, x - L * 0.78): d.circle(wx, y - 4 * s, 5 * s, sw=1.3)

@reg(22)
def q22(med):
    d = D(590, 230)
    x0, x1 = 120, 300
    for i, y in enumerate((50, 90, 130)):
        d.circle(22, y - 10, 9, sw=1.2); d.text(22, y - 5, str(i + 1), size=13)
        car(d, x0, y); car(d, x1, y)
        d.line(x0, y - 4, x1 - 62, y - 4, 1.0, '5 4') if False else d.line(x0 + 2, y - 4, x1 - 64, y - 4, 1.0, '6 4')
    for x, lab in ((x0, '0'), (x1, it('t') + sub('0'))):
        d.line(x, 22, x, 150, 1.2, '4 3'); d.text(x, 176, it('t') + ' = ' + lab, size=16)
    d.text(200, 214, '(a)', size=17)
    ox, oy, t0 = 390, 170, 520
    gaxes(d, ox, oy, 155, 155, it('v'), it('t'), zeros=False, size=17); d.text(ox - 6, oy + 18, '0', size=16)
    A, B, C = (ox, 35), (ox, 80), (ox, 118); E, F, G = (t0, 58), (t0, 115), (t0, oy)
    Dp = (452, 99)
    d.line(*A, *G, 1.6); d.line(*B, *F, 1.6); d.line(*C, *E, 1.6); d.line(t0, 58, t0, oy, 1.1, '4 3')
    for p, lab, dx, dy in ((A, 'A', -14, 6), (B, 'B', -14, 6), (C, 'C', -14, 6), (E, 'E', 8, 4), (F, 'F', 8, 6), (G, 'G', 10, -8), (Dp, 'D', -4, 22)):
        d.text(p[0] + dx, p[1] + dy, it(lab), size=16, anchor='middle')
    d.text(t0, oy + 20, it('t') + sub('0'), size=15)
    for (x, y, n) in ((404, 44, 3), (468, 82, 1), (494, 100, 2)):
        d.circle(x, y, 8, sw=1.1); d.text(x, y + 4.5, str(n), size=12)
    d.text(460, 214, '(b)', size=17)
    save(med, 22, 'diagram', d)

@reg(23)
def q23(med):
    d = D(260, 260); top, bot = 22, 238
    ceiling(d, 10, 250, top); hatch_ground(d, 10, 250, bot, step=9, h=8)
    d.line(40, top, 40, bot, 1.6)
    def monkey(x, y):
        d.circle(x + 8, y - 12, 5, sw=1.2); d.raw(f'<ellipse cx="{x+8}" cy="{y+2}" rx="5" ry="9" fill="white" stroke="#111" stroke-width="1.2"/>')
        d.line(x + 4, y - 4, x, y - 8, 1.2); d.line(x + 4, y + 2, x, y + 4, 1.2); d.line(x + 6, y + 10, x + 1, y + 16, 1.2)
        d.raw(f'<path d="M{x+12},{y+8} q14,4 10,-10" fill="none" stroke="#111" stroke-width="1.1"/>')
    monkey(40, 112)
    # helical path drawn as a tube: four turns between ceiling and floor
    cx, rx, ry = 160, 62, 16
    for k in range(4):
        cy = 58 + k * 46
        for r2 in (0, 9):
            d.raw(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx-r2}" ry="{ry-r2*0.4}" fill="none" stroke="#111" stroke-width="1.4"/>')
    d.line(cx + rx - 4, top, cx + rx - 4, 42, 1.4); d.line(cx + rx - 4, 196, cx + rx - 4, bot, 1.4)
    monkey(124, 196)
    save(med, 23, 'diagram', d)

ARR24 = {1: (12, 168, 12), 2: (192, 168, 192), 3: (192, -12, 12), 4: (12, 168, 192), 5: (192, -12, 192)}
def tilt_arrow(d, cx, cy, ang, L=30):
    a = math.radians(ang); dx, dy = L / 2 * math.cos(a), -L / 2 * math.sin(a)
    d.arrow(cx - dx, cy - dy, cx + dx, cy + dy, 1.6, 9)

@reg(24)
def q24(med):
    d = D(300, 330); u = 46; ox, oy = 150, 172
    for i in range(-3, 4):
        d.line(ox + i * u - 20, 20, ox + i * u - 20, 320, 0.9) if False else None
    for i in range(-3, 4): d.line(ox + i * u, 22, ox + i * u, 318, 0.9)
    for j in range(-3, 4): d.line(ox - 3.3 * u, oy + j * u, ox + 3.3 * u, oy + j * u, 0.9)
    d.text(ox, 16, it('y'), size=16); d.text(ox + 3.3 * u + 6, oy + 5, it('x'), size=16, anchor='start')
    d.arrow(ox, oy, ox, oy - 2 * u, 2.2, 11); d.arrow(ox, oy, ox, oy + 3 * u, 2.2, 11); d.arrow(ox, oy, ox - 2.45 * u, oy, 2.2, 11)
    a = math.radians(22); d.arrow(ox, oy, ox + 1.55 * u * math.cos(a), oy - 1.55 * u * math.sin(a), 2.0, 10)
    d.raw(f'<path d="M{ox+30},{oy} A30,30 0 0 0 {ox+30*math.cos(a):.1f},{oy-30*math.sin(a):.1f}" fill="none" stroke="#111" stroke-width="1.1"/>')
    d.text(ox + 36, oy - 2, it('θ'), size=15, anchor='start')
    d.text(ox + 10, oy - 2 * u + 14, it('F') + sub('1'), size=16, anchor='start')
    d.text(ox - 2.45 * u + 4, oy - 10, it('F') + sub('2'), size=16, anchor='start')
    d.text(ox + 10, oy + 3 * u - 4, it('F') + sub('3'), size=16, anchor='start')
    d.text(ox + 1.55 * u + 4, oy - 30, it('F') + sub('4'), size=16, anchor='start')
    d.text(ox - 6, oy + 20, it('O'), size=17, anchor='end')
    save(med, 24, 'diagram', d)
    for k, angs in ARR24.items():
        d = D(270, 66); cw = 80; x0 = 25
        for i, h in enumerate(('0°', '90°', '180°')):
            d.rect(x0 + i * cw, 4, cw, 26, sw=1.2); d.rect(x0 + i * cw, 30, cw, 32, sw=1.2)
            d.text(x0 + i * cw + cw / 2, 23, h, size=16); tilt_arrow(d, x0 + i * cw + cw / 2, 46, angs[i])
        save(med, 24, f'option-{k}', d)

@reg(25)
def q25(med):
    d = D(400, 300); tx, tw, ttop, tbot, lv = 70, 90, 20, 140, 64
    d.rect(tx, ttop, tw, tbot - ttop, sw=1.8)
    water(d, tx + 1, lv, tw - 2, tbot - lv - 1, 'c25t'); d.line(tx, lv, tx + tw, lv, 1.3)
    d.text(tx + 30, 48, it('P'), size=18)
    d.rect(tx + tw, 30, 18, 22, sw=1.4); [d.line(tx + tw + 4 + i * 4, 32, tx + tw + 4 + i * 4, 50, 1) for i in range(3)]
    pw = 12; px = tx + tw / 2
    tube_fill(d, f'M{px-pw/2},{tbot} H{px+pw/2} V{262-pw} H390 V262 H{px-pw/2} Z', 'c25p')
    d.poly([(px - pw / 2, tbot), (px - pw / 2, 262), (390, 262)], w=1.6)
    d.poly([(px + pw / 2, tbot), (px + pw / 2, 262 - pw), (390, 262 - pw)], w=1.6)
    hatch_ground(d, 14, px - pw / 2, 262, step=8, h=7)
    d.raw('<path d="M190,250 Q240,242 300,250" fill="none" stroke="#111" stroke-width="1.1"/>')
    for x in range(196, 296, 12): d.line(x, 246, x + 6, 246, 0.9)
    d.arrow(350, 256, 392, 256, 1.2, 8); d.text(394, 262, it('v'), size=16, anchor='start')
    d.text(214, 232, it('X'), size=16); d.line(214, 236, 222, 248, 1.0)
    dim(d, 30, lv, 262); d.line(24, lv, tx, lv, 1.0, '4 3'); d.text(22, 170, it('h'), size=17, anchor='end')
    ntext(d, 140 + 120, 30, W('pump', med), med, size=14, anchor='start'); ntext(d, 140 + 120, 48, W('pump2', med), med, size=14, anchor='start')
    d.arrow(256, 38, tx + tw + 20, 40, 1.1, 7)
    ntext(d, 200, 100, W('tank', med), med, size=14, anchor='start'); ntext(d, 200, 118, W('tank2', med), med, size=14, anchor='start')
    d.arrow(196, 100, tx + tw + 2, 104, 1.1, 7)
    ntext(d, 290, 212, W('mud', med), med, size=14, anchor='start'); d.arrow(300, 218, 260, 244, 1.1, 7)
    save(med, 25, 'diagram', d)

def cell_lab(d, x, y, lab, above=True, flip=False):
    """Cell with its long (+) plate on the left, or on the right when flip."""
    d.raw(f'<rect x="{x-6}" y="{y-3}" width="12" height="6" fill="white"/>')
    s = -1 if flip else 1
    d.line(x - 4 * s, y - 11, x - 4 * s, y + 11, 1.8); d.line(x + 4 * s, y - 6, x + 4 * s, y + 6, 3.6)
    d.text(x + 4, y - 16 if above else y + 28, lab, size=16)

@reg(26)
def q26(med):
    d = D(260, 190); L, Rr, T, B = 40, 230, 40, 150
    d.line(L, T, Rr, T, 1.6); d.line(Rr, T, Rr, B, 1.6); d.line(L, B, Rr, B, 1.6)
    vres(d, L, T, B, it('R'), side=-1)
    cell_lab(d, 120, T, it('E') + ',' + it('r'))
    d.arrow(100, T, 84, T, 1.4, 9); d.text(92, T - 8, it('I'), size=16)
    d.resistor(L, B, Rr, T, n=6, amp=5, length=34); d.text(156, 112, it('R'), size=16)
    cell_lab(d, 125, B, it('E') + ',' + it('r'), above=False, flip=True)  # scan: + plate towards R (cells aid)
    d.resistor(150, B, 220, B, n=6, amp=5, length=28); d.text(190, B + 24, it('R'), size=16)
    save(med, 26, 'diagram', d)

@reg(27)
def q27(med):
    d = D(300, 180); xe, xd, xc, yt, yb = 30, 80, 270, 40, 140
    d.raw(f'<rect x="{xe}" y="{yt}" width="{xd-xe}" height="{yb-yt}" fill="#8a8a8a" stroke="#111" stroke-width="1.6"/>')
    d.line(xd, yt, xc, yt, 2.4); d.line(xd, yb, xc, yb, 2.4)
    d.line(xd, yt - 18, xd, yb + 18, 1.6)
    for y in range(yt + 10, yb - 4, 12):
        for x in range(xd + 12, xc - 2, 13):
            d.text(x, y + 4, '×', size=11)
    for (x, y, t, a) in ((xd, yt - 22, 'X', 'middle'), (xd, yb + 34, 'Y', 'middle'), (xe - 4, yt + 4, 'E', 'end'), (xe - 4, yb + 8, 'F', 'end'),
                         (xd + 4, yt - 4, 'D', 'start'), (xd + 4, yb + 16, 'G', 'start'), (xc + 4, yt + 5, 'C', 'start'), (xc + 4, yb + 5, 'H', 'start')):
        d.text(x, y, it(t), size=16, anchor=a)
    save(med, 27, 'diagram', d)

@reg(29)
def q29(med):
    d = D(260, 250); A, B, C, Dd = (40, 40), (220, 40), (220, 210), (40, 210); O = (130, 125); P = (130, 210)
    d.poly([A, B, C, Dd], close=True, w=1.6)
    d.line(*A, *C, 1.1, '5 4'); d.line(*B, *Dd, 1.1, '5 4')
    for p in (A, B, C, Dd): d.dot(*p, 4)
    d.line(*O, *P, 1.6); d.poly([(P[0], P[1] - 10), (P[0] + 10, P[1] - 10), (P[0] + 10, P[1])], w=1.1)
    d.dot(*O, 3.5)
    for (x, y, t) in ((26, 50, it('A')), (232, 48, it('B')), (232, 218, it('C')), (26, 218, it('D')), (40, 22, '+' + it('q')), (220, 22, '+' + it('q')),
                      (40, 234, '+' + it('q')), (220, 234, '+' + it('q')), (130, 236, it('P')), (146, 122, it('O')), (114, 132, '−' + it('q'))):
        d.text(x, y, t, size=16)
    save(med, 29, 'diagram', d)

def coil(d, x, y1, y2, n=7, r=9, side=1):
    """Coil drawn as loops along a vertical line at x, bulging to `side`."""
    step = (y2 - y1) / n; p = f'M{x},{y1}'
    for i in range(n):
        ya = y1 + i * step
        p += f' C{x+side*r*1.6},{ya-step*0.3} {x+side*r*1.6},{ya+step*1.3} {x},{ya+step}'
    d.raw(f'<path d="{p}" fill="none" stroke="#111" stroke-width="1.4"/>')

def ac_src(d, x, y, r=11):
    d.circle(x, y, r, sw=1.5); d.raw(f'<path d="M{x-6},{y} q3,-7 6,0 q3,7 6,0" fill="none" stroke="#111" stroke-width="1.3"/>')

def sine_axes(d, ox, oy, w, amp, ylab, ticks=True, xlab=True):
    d.arrow(ox, oy + 58, ox, oy - 62, 1.5, 9); d.arrow(ox - 6, oy, ox + w, oy, 1.5, 9)
    d.text(ox, oy - 66, ylab, size=16)
    if xlab: d.text(ox + w + 3, oy + 6, it('t'), size=16, anchor='start')

@reg(30)
def q30(med):
    d = D(600, 190)
    # (a) the input waveform
    ox, oy = 50, 80
    sine_axes(d, ox, oy, 100, 30, it('v') + sub('i'))
    curve(d, lambda x: oy - 30 * math.sin((x - ox) / 60 * 2 * math.pi), ox, ox + 90, w=1.6)
    for v, t in ((-30, '+ 10 V'), (30, '− 10 V')): d.line(ox - 3, oy + v, ox + 3, oy + v, 1.2); d.text(ox - 5, oy + v + 5, t, size=13, anchor='end')
    d.text(ox - 5, oy + 5, '0', size=13, anchor='end'); d.text(ox + 40, 180, '(a)', size=16)
    # (b) and (c) transformers
    for x0, lab, dc in ((190, '(b)', False), (390, '(c)', True)):
        yt, yb = 40, 110; cx1, cx2 = x0 + 70, x0 + 100
        d.line(x0, yt, cx1, yt, 1.5); d.line(x0, yb, cx1, yb, 1.5); d.line(x0, yt, x0, yb, 1.5)
        ac_src(d, x0, 75); d.text(x0 - 15, 80, it('v') + sub('i'), size=15, anchor='end')
        coil(d, cx1, yt, yb, side=1); coil(d, cx2, yt, yb, side=1)
        d.line(cx2, yt, x0 + 160, yt, 1.5); d.line(cx2, yb, x0 + 160, yb, 1.5)
        d.circle(x0 + 160, yt, 2.5, sw=1.2); d.circle(x0 + 160, yb, 2.5, sw=1.2)
        d.text(x0 + 150, 80, it('v') + sub('s'), size=15)
        if dc:
            d.line(x0 + 40, yb, x0 + 40, 132, 1.5); d.line(x0 + 30, 132, x0 + 50, 132, 1.8); d.line(x0 + 35, 138, x0 + 45, 138, 3.2)
            d.line(x0 + 40, 138, x0 + 40, 148, 1.5); ground(d, x0 + 40, 150); d.text(x0 + 56, 142, '5 kV', size=15, anchor='start')
        d.text(x0 + 80, 180, lab, size=16)
    save(med, 30, 'diagram', d)
    for k in range(1, 6):
        d = D(170, 150); ox, oy = 52, 80
        sine_axes(d, ox, oy, 105, 30, it('v') + sub('s'))
        d.text(ox - 5, oy + 5, '0', size=13, anchor='end')
        if k in (1, 3, 5):
            for v, t in ((-28, '+10 V'), (28, '−10 V')): d.line(ox - 3, oy + v, ox + 3, oy + v, 1.2); d.text(ox - 5, oy + v + 5, t, size=13, anchor='end')
        if k == 1: d.line(ox, oy, ox + 85, oy, 3)
        if k == 3: curve(d, lambda x: oy - 28 * math.sin((x - ox) / 50 * 2 * math.pi), ox, ox + 85, w=1.6)
        if k == 5: curve(d, lambda x: oy - 28 * abs(math.sin((x - ox) / 50 * 2 * math.pi)), ox, ox + 75, w=1.6)
        if k in (2, 4):
            d.raw(f'<rect x="{ox-5}" y="{oy-22}" width="10" height="8" fill="white"/>'); d.line(ox - 5, oy - 14, ox + 5, oy - 20, 1.2); d.line(ox - 5, oy - 16, ox + 5, oy - 22, 1.2)
            d.line(ox - 3, oy - 42, ox + 3, oy - 42, 1.2); d.text(ox - 5, oy - 37, '5 kV', size=13, anchor='end')
            if k == 4: d.line(ox, oy - 42, ox + 85, oy - 42, 1.8)
            else: curve(d, lambda x: oy - 42 - 14 * math.sin((x - ox) / 60 * 2 * math.pi), ox, ox + 85, w=1.6)
        save(med, 30, f'option-{k}', d)

def hill(d, x0, y0, w, h, cid, collapsed=False):
    """Hatched heap (rubbish mound) rising on the right."""
    p = f'M{x0},{y0} C{x0+w*0.3},{y0} {x0+w*0.45},{y0-h} {x0+w*0.62},{y0-h} C{x0+w*0.8},{y0-h} {x0+w*0.85},{y0-h*0.75} {x0+w},{y0-h*0.7} L{x0+w},{y0} Z'
    d.raw(f'<clipPath id="{cid}"><path d="{p}"/></clipPath><g clip-path="url(#{cid})">' +
          ''.join(f'<line x1="{x0+i}" y1="{y0}" x2="{x0+i+14}" y2="{y0-h}" stroke="#111" stroke-width="0.8"/>' for i in range(-20, int(w), 6)) + '</g>')
    d.raw(f'<path d="{p}" fill="none" stroke="#111" stroke-width="1.5"/>')

def house(d, x, y, s=14):
    d.rect(x, y - s * 0.8, s, s * 0.8, sw=1.1, fill='white'); d.poly([(x - 2, y - s * 0.8), (x + s / 2, y - s * 1.4), (x + s + 2, y - s * 0.8)], w=1.1)

@reg(31)
def q31(med):
    d = D(600, 250); gy = 170
    for x0, key in ((10, 'before'), (305, 'after')):
        d.rect(x0, 30, 285, 210, sw=1.6)
        d.raw(f'<rect x="{x0+1}" y="{gy}" width="283" height="69" fill="#ddd"/>')
        for i in range(0, 280, 9):
            for j in range(4): d.dot(x0 + 4 + i + (j % 2) * 4, gy + 10 + j * 15, 0.9)
        d.line(x0, gy, x0 + 285, gy, 1.2, '3 3')
        ntext(d, x0 + 6, 50, W(key, med), med, size=12, anchor='start')
    hill(d, 140, gy, 155, 115, 'c31a')
    for x in (40, 62, 84, 104): house(d, x, gy)
    ntext(d, 252, 44, W('heap', med), med, size=11); d.arrow(244, 49, 238, 62, 1.1, 7)
    ntext(d, 120, 205, W('marsh', med), med, size=14)
    # after: heap slumped into the ground, houses lifted and tilted on a bulge
    hill(d, 440, gy, 148, 115, 'c31b')
    wedge = f'M440,{gy} C446,{gy+30} 480,{gy+52} 530,{gy+56} L588,{gy+56} L588,{gy} Z'
    d.raw(f'<clipPath id="c31w"><path d="{wedge}"/></clipPath><g clip-path="url(#c31w)">' +
          ''.join(f'<line x1="{430+i}" y1="{gy+60}" x2="{444+i}" y2="{gy}" stroke="#111" stroke-width="0.8"/>' for i in range(0, 160, 6)) + '</g>')
    d.raw(f'<path d="{wedge}" fill="none" stroke="#111" stroke-width="1.3"/>')
    d.raw(f'<path d="M310,{gy} C340,{gy-28} 380,{gy-34} 430,{gy}" fill="#ddd" stroke="#111" stroke-width="1.4"/>')
    for x, a in ((345, -25), (372, 15), (398, -10)):
        d.raw(f'<g transform="rotate({a} {x+7} {gy-26})">'); house(d, x, gy - 20); d.raw('</g>')
    ntext(d, 372, 92, W('pushed', med), med, size=12); ntext(d, 372, 108, W('houses', med), med, size=12)
    d.arrow(372, 114, 372, 134, 1.1, 7)
    save(med, 31, 'diagram', d)

@reg(32)
def q32(med):
    d = D(260, 210); ox, oy = 30, 180
    gaxes(d, ox, oy, 215, 165, it('P'), it('V'), zeros=False, size=17); d.text(ox - 6, oy + 18, '0', size=16)
    cx, cy, rx, ry, rot = 135, 85, 70, 40, 30
    d.raw(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" transform="rotate({rot} {cx} {cy})" fill="none" stroke="#111" stroke-width="1.7"/>')
    def pt(t):
        a = math.radians(t); r = math.radians(rot)
        x, y = rx * math.cos(a), ry * math.sin(a)
        return cx + x * math.cos(r) - y * math.sin(r), cy + x * math.sin(r) + y * math.cos(r)
    for t, lab, dx, dy in ((200, 'A', -14, -4), (265, 'B', 4, -10), (5, 'C', 12, 8), (95, 'D', -6, 20)):
        x, y = pt(t); d.dot(x, y, 3.2); d.text(x + dx, y + dy, it(lab), size=16)
    for t in (235, 300, 50, 150):
        x1, y1 = pt(t); x2, y2 = pt(t + 4); d.arrowhead(x2, y2, math.degrees(math.atan2(y2 - y1, x2 - x1)), 9)
    for t, lab in ((200, 'K'), (5, 'L')):
        x, y = pt(t); d.line(x, y, x, oy, 1.2, '4 3'); d.text(x, oy + 18, it(lab), size=15)
    save(med, 32, 'diagram', d)

def ring(d, x, y, rx=11, ry=26):
    d.raw(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.raw(f'<ellipse cx="{x}" cy="{y}" rx="{rx-4}" ry="{ry-5}" fill="none" stroke="#111" stroke-width="1.0"/>')

@reg(34)
def q34(med):
    d = D(260, 170)
    d.raw('<rect x="10" y="134" width="240" height="14" rx="7" fill="white" stroke="#111" stroke-width="1.5"/>')
    for x, lab in ((50, 'A'), (210, 'B')):
        ring(d, x, 70); d.line(x, 96, x, 134, 1.6); d.raw(f'<ellipse cx="{x}" cy="141" rx="5" ry="7" fill="white" stroke="#111" stroke-width="1.2"/>')
        d.text(x, 30, it(lab), size=17)
    d.rect(95, 58, 70, 26, sw=1.6); d.line(130, 58, 130, 84, 1) if False else None
    d.text(112, 78, 'N', size=17, bold=True); d.text(148, 78, 'S', size=17, bold=True)
    d.arrow(112, 38, 150, 38, 1.4, 9)
    save(med, 34, 'diagram', d)

def reservoir(d, x, y, t, lab, cid, w=46, h=40):
    d.raw(f'<clipPath id="{cid}"><path d="M{x-10},{y-10} h{w+20} v{h+20} h-{w+20} Z M{x},{y} v{h} h{w} v-{h} Z" clip-rule="evenodd"/></clipPath>')
    d.raw(f'<g clip-path="url(#{cid})">' + ''.join(f'<line x1="{x-10+i}" y1="{y+h+10}" x2="{x+i}" y2="{y-10}" stroke="#111" stroke-width="0.9"/>' for i in range(0, w + 30, 5)) + '</g>')
    d.rect(x, y, w, h, sw=1.5); d.text(x + w / 2, y + 16, t, size=13); d.text(x + w / 2, y + 34, it(lab), size=14)

def rod(d, x1, y1, x2, y2, cid):
    """Insulated conducting rod: a pair of lines with hatched lagging outside."""
    if y1 == y2:
        d.raw(f'<rect x="{x1}" y="{y1-9}" width="{x2-x1}" height="18" fill="white"/>')
        for x in range(int(x1), int(x2), 4): d.line(x, y1 - 9, x + 3, y1 - 4, 0.8); d.line(x, y1 + 4, x + 3, y1 + 9, 0.8)
        d.line(x1, y1 - 4, x2, y1 - 4, 1.3); d.line(x1, y1 + 4, x2, y1 + 4, 1.3)
    else:
        d.raw(f'<rect x="{x1-9}" y="{y1}" width="18" height="{y2-y1}" fill="white"/>')
        for y in range(int(y1), int(y2), 4): d.line(x1 - 9, y, x1 - 4, y + 3, 0.8); d.line(x1 + 4, y, x1 + 9, y + 3, 0.8)
        d.line(x1 - 4, y1, x1 - 4, y2, 1.3); d.line(x1 + 4, y1, x1 + 4, y2, 1.3)

@reg(35)
def q35(med):
    d = D(300, 300); w, h = 46, 40; bx, by = 127, 130
    rod(d, 66, 150, bx, 150, 'r1'); rod(d, bx + w, 150, 234, 150, 'r2')
    rod(d, 150, 60, 150, by, 'r3'); rod(d, 150, by + h, 150, 240, 'r4')
    reservoir(d, 20, by, '100 °C', 'X', 'x35'); reservoir(d, bx, by, '50 °C', 'B', 'b35')
    reservoir(d, 234, by, '25 °C', 'D', 'd35'); reservoir(d, bx, 20, '25 °C', 'C', 'cc35'); reservoir(d, bx, 240, '25 °C', 'E', 'e35')
    save(med, 35, 'diagram', d)

@reg(38)
def q38(med):
    d = D(300, 240); gy = 200
    for x0, lab in ((30, '(a)'), (170, '(b)')):
        hatch_ground(d, x0, x0 + 110, gy, step=8, h=7); d.text(x0 + 55, gy + 30, lab, size=16)
    d.rect(80, 80, 26, gy - 80, sw=1.6); dim(d, 62, 80, gy); d.text(52, 146, it('L'), size=18, anchor='end')
    ceiling(d, 170, 290, 16); d.line(240, 16, 240, 46, 1.4)
    d.rect(200, 46, 80, 36, sw=3.2); d.rect(222, 72, 26, gy - 72, sw=1.6)
    d.raw('<rect x="223" y="80" width="24" height="3" fill="white"/>'); d.line(203, 82, 222, 82, 3.2); d.line(248, 82, 277, 82, 3.2)
    dim(d, 205, 72, gy); d.text(196, 146, it('L') + sub('0'), size=18, anchor='end')
    ntext(d, 150, 62, W('vacuum', med), med, size=14); d.arrow(176, 66, 214, 66, 1.2, 8)
    save(med, 38, 'diagram', d)

@reg(39)
def q39(med):
    d = D(580, 110); y = 46
    for i, (sv, ov, n) in enumerate(((-1, 1, 1), (-1, -1, 2), (1, -1, 3))):
        x0 = 10 + i * 190
        sx, oxx = x0 + 40, x0 + 140
        d.dot(sx, y, 3.2); d.dot(oxx, y, 3.2)
        d.text(sx, y - 14, it('S'), size=16); d.text(oxx, y - 14, it('O'), size=16)
        for px, v in ((sx, sv), (oxx, ov)):
            tip = px + 26 * v; d.arrow(px, y, tip, y, 1.2, 8); d.text(tip + 9 * v, y + 5, it('v'), size=15)
        d.text(sx, y + 24, it('f') + sub(str(n)), size=15); d.text(x0 + 84, y + 56, '(' + 'ABC'[i] + ')', size=16)
    save(med, 39, 'diagram', d)

@reg(40)
def q40(med):
    d = D(220, 190); L, Rr, T, B = 60, 160, 20, 160
    d.line(L, T, Rr, T, 1.6); d.line(L, T, L, B, 1.6); vres(d, Rr, T, B - 30); d.line(Rr, B - 30, Rr, B, 1.6)
    d.text(Rr + 12, 92, '4 Ω', size=16, anchor='start')
    d.raw(f'<rect x="{L-14}" y="80" width="28" height="10" fill="white"/>'); d.line(L - 14, 81, L + 14, 81, 2); d.line(L - 7, 89, L + 7, 89, 3.6)
    d.arrow(L - 16, 104, L + 16, 66, 1.3, 8); d.text(L - 20, 92, it('V'), size=17, anchor='end')
    d.line(L, B, 112, B, 1.6); d.line(112, B, 136, B - 14, 1.6); d.dot(140, B, 2.5); d.line(140, B, Rr, B, 1.6)
    d.text(126, B + 22, it('S'), size=16)
    save(med, 40, 'diagram', d)
    for k in range(1, 6):
        d = D(220, 160); ox, oy = 40, 130; ux, uy = 34, 3.8
        d.arrow(ox, oy, ox, 14, 1.4, 9); d.arrow(ox, oy, ox + 4.3 * ux, oy, 1.4, 9)
        d.text(ox - 4, 12, it('P') + ' (W)', size=14, anchor='middle'); d.text(ox + 4.3 * ux + 2, oy + 5, it('t') + '(s)', size=14, anchor='start')
        for v in range(4, 25, 4): d.line(ox - 3, oy - v * uy, ox + 3, oy - v * uy, 1); d.text(ox - 5, oy - v * uy + 4, str(v), size=10, anchor='end')
        for t in (1, 2, 3): d.line(ox + t * ux, oy - 3, ox + t * ux, oy + 3, 1); d.text(ox + t * ux, oy + 14, str(t), size=10)
        d.text(ox - 5, oy + 4, '0', size=10, anchor='end')
        X = lambda t: ox + t * ux; Y = lambda p: oy - p * uy
        if k == 1: d.poly([(X(t / 40), Y((t / 40) ** 4)) for t in range(0, 89)], w=1.6)
        if k == 2: d.line(X(0), Y(0), X(2.6), Y(25), 1.6)
        if k == 3: d.poly([(X(t / 100), Y(3 * t / 100 + 0.03 * math.exp(2.3 * t / 100))) for t in range(0, 287)], w=1.6)
        if k == 4: d.poly([(X(t / 40), Y(22 * (1 - math.exp(-t / 40 / 1.3)) * 1.07)) for t in range(0, 121)], w=1.6)
        if k == 5: d.line(X(0), Y(12), X(3.6), Y(12), 1.6)
        save(med, 40, f'option-{k}', d)

def cell_v(d, x, y, long_top=True):
    d.raw(f'<rect x="{x-14}" y="{y-6}" width="28" height="12" fill="white"/>')
    a, b = (y - 4, y + 4) if long_top else (y + 4, y - 4)
    d.line(x - 13, a, x + 13, a, 1.8); d.line(x - 7, b, x + 7, b, 3.6)

@reg(41)
def q41(med):
    d = D(220, 230); L, Rr, T, B = 50, 180, 34, 190
    d.dot(L, T, 3); d.text(L - 14, T - 6, it('V') + sub('A'), size=16); d.text(L + 8, T + 20, it('A'), size=15, anchor='start')
    hres(d, L, Rr, T, it('R'))
    d.line(Rr, T, Rr, B, 1.6); cell_v(d, Rr, 100); d.text(Rr + 18, 110, it('V') + sub('2'), size=16, anchor='start')
    vres(d, L, T, 110); d.text(L + 12, 80, it('R'), size=16, anchor='start')
    d.line(L, 110, L, B, 1.6); cell_v(d, L, 150); d.arrow(L - 18, 166, L + 18, 134, 1.3, 8)
    d.text(L - 20, 156, it('V') + sub('1'), size=16, anchor='end')
    d.line(L, B, Rr, B, 1.6); d.line(L, B, L, 200, 1.6); ground(d, L, 202)
    save(med, 41, 'diagram', d)
    spec = {1: (0.5, 1.0), 2: (0.5, 0.5), 3: (1.0, -1.0), 4: (-1.0, 1.0), 5: (0.0, 0.5)}
    for k, (c, m) in spec.items():
        d = D(215, 180); ox, oy, u = 40, 120, 50
        d.arrow(ox, oy + 50, ox, 14, 1.4, 9); d.arrow(ox - 6, oy, ox + 140, oy, 1.4, 9)
        d.text(ox - 4, 12, it('V') + sub('A'), size=15, anchor='end'); d.text(ox + 142, oy + 6, it('V') + sub('1'), size=15, anchor='start')
        d.text(ox - 6, oy + 5, '0', size=14, anchor='end')
        for i in range(1, 6): d.line(ox + i * u / 2, oy - 3, ox + i * u / 2, oy + 3, 1); d.line(ox - 3, oy - i * u / 2, ox + 3, oy - i * u / 2, 1)
        d.text(ox + u, oy + 22, it('V') + sub('2'), size=14); d.text(ox - 6, oy - u + 5, it('V') + sub('2'), size=14, anchor='end')
        if k == 4: d.line(ox - 3, oy + u, ox + 3, oy + u, 1); d.text(ox - 6, oy + u + 5, '−' + it('V') + sub('2'), size=14, anchor='end')
        x2 = {1: 1.7, 3: 1.6}.get(k, 2.4)
        d.line(ox, oy - c * u, ox + x2 * u, oy - (c + m * x2) * u, 1.6)
        save(med, 41, f'option-{k}', d)

@reg(42)
def q42(med):
    spec = {1: [((40, 90), 'P_M'), ((25, 60), 'P_B'), ((10, 35), 'P_A')], 2: [((75, 90), 'P_M'), ((50, 65), 'P_A'), ((25, 40), 'P_B')],
            3: [((40, 110), 'P_M'), ((25, 70), 'P_A'), ((10, 40), 'P_B')], 4: [((80, 80), 'P_M'), ((45, 45), 'P_B'), ((32, 32), 'P_A')]}
    for k in range(1, 6):
        d = D(210, 170); ox, oy = 40, 140
        d.arrow(ox, oy, ox, 12, 1.4, 9); d.arrow(ox, oy, ox + 140, oy, 1.4, 9)
        ntext(d, 0, 0, W('pressure', med), med, size=13) if False else None
        d.raw(f'<g transform="rotate(-90 22 76)">'); ntext(d, 22, 76, W('pressure', med), med, size=13); d.raw('</g>')
        d.text(ox + 146, oy + 2, '1', size=13, anchor='start'); d.line(ox + 144, oy + 5, ox + 154, oy + 5, 1); d.text(ox + 146, oy + 18, it('V'), size=13, anchor='start')
        def lab(t, x, y):
            n, s2 = t.split('_'); d.text(x, y, it(n) + sub(s2), size=15, anchor='start')
        if k < 5:
            for (a, b), t in spec[k]:
                y0, y1 = oy - 20 - a, oy - 20 - b; d.line(ox + 10, y0 + (0 if k != 4 else 0), ox + 105, y1, 1.5, '3 2' if (k == 4 and t == 'P_A') else None)
                lab(t, ox + 110, y1 + 5)
        else:
            d.line(ox + 10, oy - 30, ox + 120, oy - 85, 1.5); lab('P_M', ox + 122, oy - 86)
            lab('P_A', ox + 50, oy - 82); lab('P_B', ox + 84, oy - 36)
            d.raw(f'<path d="M{ox+64},{oy-92} q14,-4 16,12" fill="none" stroke="#111" stroke-width="1.1"/>'); d.arrowhead(ox + 80, oy - 79, 80, 7)
            d.raw(f'<path d="M{ox+82},{oy-44} q-12,0 -10,-14" fill="none" stroke="#111" stroke-width="1.1"/>'); d.arrowhead(ox + 72, oy - 59, -100, 7)
        save(med, 42, f'option-{k}', d)

@reg(43)
def q43(med):
    d = D(220, 110); sy = 40
    d.line(20, sy, 210, sy, 1.6); water(d, 20, sy + 2, 190, 56, 'c43')
    d.rect(90, 24, 52, 26, sw=1.6, fill='white')
    d.arrow(26, 70, 70, 70, 1.4, 9); d.text(16, 76, it('v'), size=16, anchor='end')
    save(med, 43, 'diagram', d)

@reg(44)
def q44(med):
    d = D(260, 150); gy, r, cx = 112, 40, 90
    hatch_ground(d, 10, 240, gy, step=8, h=8); d.circle(cx, gy - r, r, sw=1.7, fill='none')
    d.raw(f'<path d="M{cx-34},{gy-r-50} A52,52 0 0 1 {cx+38},{gy-r-44}" fill="none" stroke="#111" stroke-width="1.3"/>'); d.arrowhead(cx + 38, gy - r - 44, 45, 9)
    d.dot(cx, gy - r, 2.5); d.arrow(cx, gy - r, cx + 70, gy - r, 1.4, 9); d.text(cx + 76, gy - r + 6, it('v'), size=16, anchor='start')
    d.dot(cx, gy, 3); d.text(cx - 2, gy - 8, it('P'), size=15)
    d.arrow(170, gy - 12, 220, gy - 12, 1.4, 9); d.text(224, gy - 6, it('x'), size=16, anchor='start')
    save(med, 44, 'diagram', d)
    T = 70
    fs = {1: lambda t: 1 - math.cos(2 * math.pi * t / T), 2: lambda t: (1 - math.cos(2 * math.pi * t / T)) * (1 if t < T else -1),
          3: lambda t: 2, 4: lambda t: (1 - math.cos(2 * math.pi * t / T)) * (-1 if t < T else 1), 5: lambda t: 0.5 * (1 - math.cos(2 * math.pi * t / T))}
    for k, f in fs.items():
        d = D(220, 150); ox, oy, u = 40, 80 if k in (2, 4) else 110, 24
        d.arrow(ox, oy + (60 if k in (2, 4) else 20), ox, 14, 1.4, 9); d.arrow(ox, oy, ox + 165, oy, 1.4, 9)
        d.text(ox - 2, 12, it('v') + sub('x'), size=15, anchor='end'); d.text(ox + 168, oy + 6, it('t'), size=15, anchor='start')
        d.text(ox - 6, oy + 5, '0', size=14, anchor='end')
        lv = 1 if k == 5 else 2; d.line(ox - 4, oy - lv * u, ox + 4, oy - lv * u, 1.2)
        d.text(ox - 7, oy - lv * u + 5, ('2' if lv == 2 else '') + it('v'), size=14, anchor='end')
        curve(d, lambda x: oy - u * f(x - ox), ox, ox + 2 * T + (0 if k != 3 else 0), n=120, w=1.6)
        if k == 3: d.line(ox + 2 * T, oy - 2 * u, ox + 2 * T, oy - 2 * u, 1)
        save(med, 44, f'option-{k}', d)

@reg(45)
def q45(med):
    d = D(450, 150); cy = 70
    # (A)
    d.dot(20, cy, 3); d.text(14, cy + 5, it('Q'), size=15, anchor='end'); d.arrow(100, cy, 22, cy, 1.2, 8); d.dot(100, cy, 3)
    d.text(106, cy + 5, it('P'), size=15, anchor='start'); d.text(60, cy - 8, it('R'), size=15); d.text(60, 140, '(A)', size=16)
    # (B)
    px = 230; d.raw(f'<path d="M{px-62},{cy-44} A76,76 0 0 0 {px-62},{cy+44}" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.arrow(px, cy, px - 74, cy, 1.2, 8); d.dot(px, cy, 3); d.text(px + 4, cy + 18, it('P'), size=15, anchor='start'); d.text(px - 36, cy - 8, it('R'), size=15)
    d.arrow(px - 86, cy - 54, px - 70, cy - 38, 1.2, 8); d.text(px - 90, cy - 56, it('Q'), size=15, anchor='end'); d.text(px - 40, 140, '(B)', size=16)
    # (C)
    cx = 345; d.circle(cx, cy, 58, sw=1.6, fill='none'); d.dot(cx, cy, 3); d.arrow(cx, cy, cx + 57, cy, 1.2, 8)
    d.text(cx - 4, cy + 18, it('P'), size=15, anchor='end'); d.text(cx + 28, cy - 8, it('R'), size=15)
    d.arrow(cx + 76, cy - 40, cx + 52, cy - 26, 1.2, 8); d.text(cx + 78, cy - 38, it('Q'), size=15, anchor='start'); d.text(cx, 140, '(C)', size=16)
    save(med, 45, 'diagram', d)

def incline(d, x0=14, y0=20, x1=150, y1=100):
    d.line(x0, y0, x1, y1, 1.6); d.line(60, y1, x1, y1, 1.6)
    return (x1 - x0, y1 - y0)

@reg(46)
def q46(med):
    d = D(180, 130); incline(d, 10, 20, 160, 100)
    a = math.atan2(80, 150); ux, uy = math.cos(a), math.sin(a); nx, ny = uy, -ux
    bx, by = 70, 20 + 80 * 60 / 150
    pts = [(bx, by), (bx + 34 * ux, by + 34 * uy), (bx + 34 * ux + 20 * nx, by + 34 * uy + 20 * ny), (bx + 20 * nx, by + 20 * ny)]
    d.poly(pts, close=True, w=1.6, fill='white'); d.text(140, 124, '(a)', size=16)
    save(med, 46, 'diagram', d)
    dirs = {1: -90, 2: math.degrees(math.atan2(-ny, -nx)), 3: 90, 4: 108, 5: 58}
    for k, ang in dirs.items():
        d = D(170, 140); incline(d, 10, 44, 150, 120)
        a = math.atan2(76, 140); ux, uy = math.cos(a), math.sin(a); nx, ny = uy, -ux
        px, py = 70, 44 + 76 * 60 / 140
        d.line(px - nx * 40, py - ny * 40, px + nx * 50, py + ny * 50, 1.1, '4 3')
        d.poly([(px + nx * 7, py + ny * 7), (px + nx * 7 + ux * 7, py + ny * 7 + uy * 7), (px + ux * 7, py + uy * 7)], w=1.0)
        r = math.radians(ang); tx, ty = px + 42 * math.cos(r), py + 42 * math.sin(r)
        d.arrow(px, py, tx, ty, 1.7, 9); d.text(tx + (10 if ang < 80 else -8), ty + (10 if ang > 0 else -4), it('F'), size=15, anchor='middle')
        save(med, 46, f'option-{k}', d)

@reg(47)
def q47(med):
    d = D(360, 170)
    d.rect(10, 70, 120, 90, sw=1.6)
    for i, k in enumerate(('gen', 'gen2', 'gen3')): ntext(d, 16, 98 + i * 20, W(k, med), med, size=12, anchor='start')
    d.line(130, 115, 290, 115, 1.6); d.line(290, 95, 290, 135, 2.4); d.line(304, 95, 304, 135, 2.4)
    d.text(318, 112, it('X'), size=17, anchor='start')
    ox, oy = 150, 40
    d.arrow(ox, oy + 30, ox, 4, 1.3, 8); d.arrow(ox, oy, ox + 150, oy, 1.3, 8); d.text(ox - 6, 14, it('V'), size=15, anchor='end')
    d.text(ox - 5, oy + 5, '0', size=13, anchor='end'); d.text(ox + 153, oy + 5, it('t'), size=15, anchor='start')
    curve(d, lambda x: oy - 22 * math.sin((x - ox) / 70 * 2 * math.pi), ox, ox + 135, w=1.5)
    save(med, 47, 'diagram', d)
    for k in range(1, 6):
        d = D(180, 130); ox, oy = 34, 70
        d.arrow(ox, oy + 50, ox, 10, 1.4, 9); d.arrow(ox, oy, ox + 135, oy, 1.4, 9)
        d.text(ox - 2, 14, it('V') + sub('X'), size=15, anchor='end'); d.text(ox - 6, oy + 5, '0', size=14, anchor='end')
        d.text(ox + 138, oy + 18, it('t'), size=15, anchor='start')
        if k == 1: d.line(ox, oy - 28, ox + 120, oy - 28, 1.6)
        if k == 2: d.line(ox, oy, ox + 115, oy, 3.2)
        if k in (3, 4): curve(d, lambda x: oy - (1 if k == 3 else -1) * 24 * math.sin((x - ox) / 70 * 2 * math.pi), ox, ox + 120, w=1.6)
        if k == 5: d.line(ox, oy + 20, ox + 120, oy + 20, 1.6)
        save(med, 47, f'option-{k}', d)

@reg(48)
def q48(med):
    d = D(330, 250); ya, yc = 30, 220
    for y, l, r in ((ya, 'A', 'B'), (yc, 'C', 'D')):
        d.line(10, y, 40, y, 1.2, '3 3'); d.line(40, y, 290, y, 1.6); d.line(290, y, 320, y, 1.2, '3 3')
        mid_head(d, 40, y, 290, y, 0.65, 11); d.text(205, y - 8, it('I'), size=16)
        d.text(50, y + 22, it(l), size=16); d.text(280, y + 22, it(r), size=16)
    d.rect(140, 56, 56, 56, sw=1.6); d.line(140, 84, 196, 84, 1.1, '4 3')
    d.text(134, 90, it('P'), size=16, anchor='end'); d.text(202, 90, it('Q'), size=16, anchor='start'); d.text(202, 54, it('L'), size=16, anchor='start')
    d.line(40, 125, 290, 125, 1.1, '5 4'); d.text(32, 131, it('X'), size=16, anchor='end'); d.text(298, 131, it('Y'), size=16, anchor='start')
    save(med, 48, 'diagram', d)

def eddy(d, X0, Y0, spec, sc=0.5, kx=-1.0, s=1.0, arrows=True):
    """Two families of nested loops on a plate seen in perspective, with an arrowhead on the side
    of each loop that faces the other family. spec: (left signs, right signs), inner ring first;
    +1 points towards the viewer (down the page)."""
    T = lambda x, y: (X0 + s * (x + kx * y), Y0 + s * sc * y)
    for side, signs in ((-1, spec[0]), (1, spec[1])):
        for i in range(4):
            e = 5 + (3 - i) * 8; rx = 10 + 12 * i; ry = 10 + 9 * i; cx = side * (e + rx)
            pts = [T(cx + rx * math.cos(t / 40 * 2 * math.pi), ry * math.sin(t / 40 * 2 * math.pi)) for t in range(41)]
            d.poly(pts, w=1.3)
            if not arrows: continue
            px, py = T(side * e, 0); dx, dy = s * kx * signs[i], s * sc * signs[i]
            d.arrowhead(px + dx * 4, py + dy * 4, math.degrees(math.atan2(dy, dx)), 8)
    sq = [T(-50, -42), T(50, -42), T(50, 42), T(-50, 42)]
    d.poly(sq, close=True, w=1.0, dash='4 3')

E49 = {1: ((1, 1, 1, 1), (1, 1, 1, 1)), 2: ((1, 1, 1, 1), (-1, -1, -1, -1)), 3: ((-1, -1, 1, 1), (-1, -1, 1, 1)),
       4: ((-1, -1, -1, -1), (1, 1, 1, 1)), 5: ((-1, -1, -1, -1), (-1, -1, -1, -1))}

@reg(49)
def q49(med):
    d = D(300, 230); cx, cy = 150, 120
    d.raw(f'<ellipse cx="{cx}" cy="{cy}" rx="135" ry="52" fill="white" stroke="#111" stroke-width="1.7"/>')
    d.raw(f'<path d="M{cx-135},{cy} v10 A135,52 0 0 0 {cx+135},{cy+10} v-10" fill="none" stroke="#111" stroke-width="1.5"/>')
    eddy(d, cx - 10, cy + 8, E49[1], sc=0.5, s=0.8, arrows=False)
    # magnet poles above and below, and the axle
    d.poly([(110, 64), (170, 64), (190, 48), (130, 48)], close=True, w=1.4, fill='white'); d.rect(110, 64, 60, 28, sw=1.4, fill='white')
    d.poly([(170, 64), (190, 48), (190, 76), (170, 92)], close=True, w=1.4, fill='white'); d.text(140, 84, it('N'), size=16)
    d.rect(110, 176, 60, 30, sw=1.4, fill='white'); d.text(140, 198, it('S'), size=16)
    d.rect(194, 14, 10, 96, sw=1.4, fill='white'); d.line(194, 176, 194, 222, 1.1, '4 3'); d.line(204, 176, 204, 222, 1.1, '4 3')
    d.raw(f'<path d="M262,96 Q268,116 250,134" fill="none" stroke="#111" stroke-width="1.4"/>'); d.arrowhead(250, 134, 130, 9)
    save(med, 49, 'diagram', d)
    for k, sp in E49.items():
        d = D(330, 140); eddy(d, 165, 70, sp, sc=0.75, s=1.2); save(med, 49, f'option-{k}', d)

@reg(50)
def q50(med):
    d = D(280, 260); r = 100; ox, oy = 180, 30; gy = oy + 2 * r
    ceiling(d, 20, ox - r, oy) if False else None
    d.line(20, oy, ox - r, oy, 1.6)
    for x in range(22, ox - r, 9): d.line(x, oy + 8, x + 8, oy, 1.1)
    d.raw(f'<path d="M{ox-r},{oy} A{r},{r} 0 0 0 {ox},{oy+r}" fill="none" stroke="#111" stroke-width="1.8"/>')
    for t in range(5, 90, 9):
        a = math.radians(t); x, y = ox - r * math.cos(a), oy + r * math.sin(a); d.line(x, y, x - 7 * math.cos(a) + 5 * math.sin(a), y + 7 * math.sin(a) + 5 * math.cos(a), 1.0)
    hatch_wall(d, ox, oy + r, gy, side=-1)
    d.line(30, gy, 270, gy, 1.6)
    d.dot(ox - r + 4, oy - 6, 7); d.text(ox - r - 4, oy - 12, it('A'), size=16, anchor='end')
    d.dot(ox, oy, 2.5); d.text(ox + 8, oy + 4, it('O'), size=16, anchor='start')
    d.text(ox + 8, oy + r + 4, it('B'), size=16, anchor='start')
    dim(d, ox, oy + 6, oy + r - 2); d.text(ox + 8, oy + r / 2 + 6, it('r'), size=16, anchor='start')
    dim(d, ox + 6, oy + r, gy); d.text(ox + 14, oy + 1.5 * r + 6, it('r'), size=16, anchor='start')
    ntext(d, ox - 20, gy + 22, W('ground', med), med, size=14)
    save(med, 50, 'diagram', d)

if __name__ == '__main__':
    med = sys.argv[1]; qs = [int(a) for a in sys.argv[2:]] or sorted(R)
    for q in qs: R[q](med)
