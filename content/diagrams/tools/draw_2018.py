"""Generator for the 2018 Paper I pictures, read by hand (ADR-0039).

The questions are in content/papers/2018.json; each function here draws one question's
diagram and picture options, measured against the scan, under ../2018/<medium>/qNN/.
Run:  python3 -I tools/draw_2018.py ta 10 12
"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from svglib import *
from shape import outline_native
from draw_2026 import ntext, FAM, ground
from draw_2025 import gaxes, curve, dim, charge
from draw_2024 import hatch_ground, and_gate, or_gate
from draw_2023 import not_gate
from draw_2022 import res_lab, mid_head
from draw_2020 import PATS
from draw_2019 import mixed, cap_h, water

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '2018')
R = {}
WORDS = {
    'ant': {'ta': 'எறும்பு', 'si': 'කුහුඹුවා'},
    'spider': {'ta': 'சிலந்தி', 'si': 'මකුළුවා'},
    'oil': {'ta': 'எண்ணெய்', 'si': 'තෙල්'},
    'water': {'ta': 'நீர்', 'si': 'ජලය'},
    'cavity': {'ta': 'குழி', 'si': 'කුහරය'},
    'glass': {'ta': 'கண்ணாடி', 'si': 'වීදුරු'},
    'insul': {'ta': 'காவல்', 'si': 'පරිවාරක'},
    'rods': {'ta': 'கோல்கள்', 'si': 'දඬු'},
    'wood': {'ta': 'மரம்', 'si': 'ලී'},
    'metal': {'ta': 'உலோகம்', 'si': 'ලෝහ'},
    'vsrc': {'ta': 'மாறும் வோல்ற்றளவு முதல்', 'si': 'විචල්‍ය වෝල්ටීයතා ප්‍රභවය'},
}
def W(k, med): return WORDS[k][med]
def save(med, q, name, d):
    p = f'{OUT}/{med}/q{q:02d}'; os.makedirs(p, exist_ok=True)
    open(f'{p}/{name}.svg', 'w').write(outline_native(d.svg()))
def reg(q):
    def f(fn): R[q] = fn; return fn
    return f
def caption(d, x, y, lab, med, size=16):
    """Figure caption: 'உரு (a)' in Tamil, '(a) රූපය' in Sinhala."""
    if med == 'ta': mixed(d, x, y, [('உரு', True), (f'({lab})', False)], med, size=size, anchor='middle')
    else: mixed(d, x, y, [(f'({lab})', False), ('රූපය', True)], med, size=size, anchor='middle')
def opt_lab(d, x, y, k, size=17): d.text(x, y, f'({k})', size=size)

def xor_gate(d, x, y, w=56, h=50, bubble=False):
    """OR body with the extra input curve of an XOR; a bubble makes it XNOR."""
    r = h / 2
    or_gate(d, x, y, w, h)
    d.raw(f'<path d="M{x-8},{y-r} Q{x+w*0.3-8},{y} {x-8},{y+r}" fill="none" stroke="#111" stroke-width="1.8"/>')
    if bubble: d.circle(x + w + 4, y, 4, sw=1.5); return (x + w + 8, y)
    return (x + w, y)

@reg(10)
def q10(med):
    d = D(330, 210); ya, yb = 28, 60; ag1y, ag2y = 44, 150; gx = 150
    d.text(18, ya + 6, it('A'), size=19); d.text(18, yb + 6, it('B'), size=19)
    d.dot(32, ya, 3); d.dot(32, yb, 3)
    ax, bx = 70, 92
    d.line(32, ya, gx, ya, 1.6); d.dot(ax, ya, 3)
    d.raw(f'<path d="M32,{yb} H{ax-6} A6,6 0 0 1 {ax+6},{yb} H{gx}" fill="none" stroke="#111" stroke-width="1.6"/>'); d.dot(bx, yb, 3)
    and_gate(d, gx, ag1y, 50, 52)
    # NOT gates pointing down from the A and B taps
    for x in (ax, bx):
        d.line(x, ya if x == ax else yb, x, 84, 1.6)
        d.poly([(x - 7, 84), (x + 7, 84), (x, 98)], close=True, w=1.4, fill='white'); d.circle(x, 102, 3.6, sw=1.3)
    d.line(ax, 106, ax, 186, 1.6)
    d.line(bx, 106, bx, 136, 1.6); d.line(bx, 136, gx, 136, 1.6)
    d.line(ax, 186, 120, 186, 1.6); d.line(120, 186, 120, 164, 1.6); d.line(120, 164, gx, 164, 1.6)
    and_gate(d, gx, ag2y, 50, 52)
    ox = 235; d.line(gx + 50, ag1y, 222, ag1y, 1.6); d.line(222, ag1y, 222, 86, 1.6); d.line(222, 86, ox + 6, 86, 1.6)
    d.line(gx + 50, ag2y, 222, ag2y, 1.6); d.line(222, ag2y, 222, 110, 1.6); d.line(222, 110, ox + 6, 110, 1.6)
    or_gate(d, ox, 98, 58, 52)
    d.line(ox + 58, 98, 305, 98, 1.6); d.dot(305, 98, 3); d.text(312, 104, it('F'), size=19, anchor='start')
    save(med, 10, 'diagram', d)
    for k in range(1, 6):
        d = D(190, 100); y1, y2, y = 30, 70, 50; x = 62
        for yy, lab in ((y1, 'A'), (y2, 'B')):
            d.text(14, yy + 6, it(lab), size=18); d.dot(26, yy, 3); d.line(26, yy, x + 4, yy, 1.6)
        if k == 1: out = and_gate(d, x, y, 46, 52)
        elif k == 2: out = or_gate(d, x, y, 56, 52)
        elif k == 3:
            out = and_gate(d, x, y, 46, 52); d.circle(out[0] + 4, y, 4, sw=1.5); out = (out[0] + 8, y)
        else: out = xor_gate(d, x + 6, y, 56, 52, bubble=(k == 5))
        d.line(out[0], y, out[0] + 26, y, 1.6); d.dot(out[0] + 26, y, 3); d.text(out[0] + 34, y + 6, it('F'), size=18, anchor='start')
        save(med, 10, f'option-{k}', d)

@reg(12)
def q12(med):
    d = D(260, 190); ox, oy = 30, 160
    gaxes(d, ox, oy, 215, 145, it('y'), it('x'), zeros=False)
    d.text(ox - 8, oy + 20, '0', size=18)
    s = 44
    for (x, y, ang, lab, lx, ly) in ((60, 85, -40, 'A', 68, 62), (128, 72, -40, 'B', 138, 52), (165, 80, 50, 'C', 200, 100),
                                     (70, 95, 50, 'D', 66, 120), (160, 100, 140, 'E', 160, 130)):
        a = math.radians(ang); d.arrow(x, y, x + s * math.cos(a), y + s * math.sin(a), 1.7, 10)
        d.text(lx, ly, it(lab), size=18)
    caption(d, 150, 184, 'a', med)
    save(med, 12, 'diagram', d)
    spec = {1: (35, 1), 2: (65, 1), 3: (35, -1), 4: (-35, 1), 5: (-35, -1)}
    for k, (ang, dr) in spec.items():
        d = D(170, 160); ox, oy = 26, 128
        gaxes(d, ox, oy, 128, 112, it('y'), it('x'), zeros=False); d.text(ox - 8, oy + 18, '0', size=17)
        a = math.radians(ang); L = 125 if abs(ang) < 50 else 105
        if ang > 0: x1, y1 = ox + 12, oy - 8
        else: x1, y1 = ox + 10, oy - 100
        if ang < 0: a = math.radians(-ang); x2, y2 = x1 + L * math.cos(a), y1 + L * math.sin(a)
        else: x2, y2 = x1 + L * math.cos(a), y1 - L * math.sin(a)
        d.line(x1, y1, x2, y2, 1.7)
        if dr > 0: mid_head(d, x1, y1, x2, y2, 0.55, 11)
        else: mid_head(d, x2, y2, x1, y1, 0.45, 11)
        save(med, 12, f'option-{k}', d)

@reg(13)
def q13(med):
    d = D(400, 190)
    # a slab drawn in oblique view: top face, front face, side
    top = [(40, 120), (180, 30), (300, 30), (160, 120)]
    d.poly(top, close=True, w=1.7, fill='white')
    d.poly([(40, 120), (160, 120), (160, 150), (40, 150)], close=True, w=1.7, fill='white')
    d.poly([(160, 120), (300, 30), (300, 60), (160, 150)], close=True, w=1.7, fill='white')
    for y in (86, 100, 114): d.arrow(56 + (120 - y) * 0.2, y, 104 + (120 - y) * 0.2, y, 1.4, 9)
    # the ant at the edge
    ax, ay = 150, 96
    d.raw(f'<ellipse cx="{ax}" cy="{ay}" rx="6" ry="4" fill="#111" transform="rotate(-30 {ax} {ay})"/>')
    d.raw(f'<ellipse cx="{ax+9}" cy="{ay-5}" rx="4.5" ry="3.4" fill="#111"/><ellipse cx="{ax-9}" cy="{ay+5}" rx="7" ry="4.6" fill="#111" transform="rotate(-30 {ax-9} {ay+5})"/>')
    for dx, dy in ((-6, -9), (0, -10), (6, -9), (-6, 9), (0, 10), (6, 9)):
        d.line(ax + dx * 0.6, ay, ax + dx, ay + dy, 1.1)
    d.raw(f'<path d="M318,40 C260,30 190,60 {ax+12},{ay-8}" fill="none" stroke="#111" stroke-width="1.3"/>')
    d.arrowhead(ax + 12, ay - 8, 120, 9)
    ntext(d, 322, 46, W('ant', med), med, size=16, anchor='start')
    save(med, 13, 'diagram', d)

@reg(15)
def q15(med):
    d = D(300, 300); ox, oy = 150, 150; s = 40
    def P(r, ang): return (ox + r * s * math.cos(math.radians(ang)), oy - r * s * math.sin(math.radians(ang)))
    for ang in (45, 135, 225, 315):
        e = P(3.3, ang); d.line(ox, oy, *e, 1.7); d.dot(*e, 6); d.dot(*P(1.75, ang), 6)
    d.line(ox, oy, *P(2, 90), 1.7); d.dot(*P(2, 90), 6)
    d.line(ox, oy, *P(2.4, 0), 1.7); d.dot(*P(2.4, 0), 6)
    d.dot(ox, oy, 6.5)
    # marks A on the vertical rod, C close to O and B, D on the 45 degree rod
    ax, ay = P(0.75, 90); d.line(ax - 5, ay, ax + 5, ay, 1.4); d.text(ax - 8, ay + 6, it('A'), size=17, anchor='end')
    for r, lab, dx, dy in ((0.35, 'C', 6, 12), (1.45, 'D', -2, 18), (1.62, 'B', 10, 2)):
        x, y = P(r, 45); u = math.radians(135)
        d.line(x - 5 * math.cos(u), y + 5 * math.sin(u), x + 5 * math.cos(u), y - 5 * math.sin(u), 1.4)
        d.text(x + dx, y + dy, it(lab), size=17, anchor='start')
    d.text(ox - 2, oy + 24, it('O'), size=17)
    save(med, 15, 'diagram', d)

@reg(17)
def q17(med):
    d = D(360, 150); ox, oy = 70, 95; u = 100; A = 30
    d.line(ox, 140, ox, 18, 1.6); d.arrowhead(ox, 14, -90, 10)
    d.arrow(ox - 10, oy, 330, oy, 1.6, 10)
    d.text(ox + 8, 16, it('x') + '(10' + sup('−2') + ' m)', size=16, anchor='start')
    d.text(334, oy + 6, it('t') + '(s)', size=17, anchor='start')
    for v, lab in ((A, '2'), (0, '0'), (-A, '−2')):
        d.line(ox - 5, oy - v, ox, oy - v, 1.3); d.text(ox - 8, oy - v + 5, lab, size=15, anchor='end')
    curve(d, lambda x: oy - A * math.sin(2 * math.pi * (x - ox) / u), ox, ox + 2.62 * u, 160, 1.8)
    for i in range(1, 6):
        x = ox + i * u / 2; d.line(x, oy - 4, x, oy + 4, 1.2)
        d.text(x - 8 if i % 2 else x - 10, oy + 20, ['0.5', '1', '1.5', '2', '2.5'][i - 1], size=14)
    save(med, 17, 'diagram', d)

def vres(d, x, y1, y2, lab=None, side=-1, length=30):
    d.resistor(x, y1, x, y2, n=6, amp=6, length=length)
    if lab: d.text(x + side * 12, (y1 + y2) / 2 + 6, lab, size=17, anchor='end' if side < 0 else 'start')
def hres(d, x1, x2, y, lab=None, length=30, above=True):
    d.resistor(x1, y, x2, y, n=6, amp=5, length=length)
    if lab: d.text((x1 + x2) / 2, y - 12 if above else y + 24, lab, size=17)
def cap_v(d, x, y, gap=7, w=24):
    """Capacitor on a vertical wire centred at (x, y); the caller leaves the gap."""
    d.line(x - w / 2, y - gap / 2, x + w / 2, y - gap / 2, 2); d.line(x - w / 2, y + gap / 2, x + w / 2, y + gap / 2, 2)

@reg(21)
def q21(med):
    d = D(410, 330); xl, xm, xr, xb = 40, 160, 275, 380; top, bot = 22, 310
    R_ = it('R'); C_ = it('C')
    d.line(xl, top, xb, top, 1.7); d.line(xl, bot, xb, bot, 1.7)
    ys = [top, 82, 138, 190, 248, bot]
    for x in (xl, xm):
        for a, b in zip(ys, ys[1:]): vres(d, x, a, b, R_)
    # capacitor between the two columns, at the node below the second resistors
    d.line(xl, 138, 90, 138, 1.7); d.line(98, 138, xm, 138, 1.7); cap_v(d, 94, 138, w=0) if False else None
    d.line(90, 126, 90, 150, 2); d.line(98, 126, 98, 150, 2); d.text(94, 170, C_, size=17)
    # capacitor across the fourth resistor of the left column
    d.line(xl, 196, 90, 196, 1.6); d.line(xl, 242, 90, 242, 1.6)
    d.line(90, 196, 90, 215, 1.6); d.line(90, 223, 90, 242, 1.6); cap_v(d, 90, 219, w=26); d.text(108, 225, C_, size=17, anchor='start')
    # tap from the middle column to the right column through a capacitor
    d.line(xm, 82, 190, 82, 1.6); d.line(190, 82, 190, 150, 1.6); d.line(190, 150, 222, 150, 1.6); d.line(230, 150, xr, 150, 1.6)
    d.line(222, 138, 222, 162, 2); d.line(230, 138, 230, 162, 2); d.text(226, 184, C_, size=17)
    vres(d, xr, top, 105, R_); d.line(xr, 105, xr, 190, 1.7); vres(d, xr, 190, 272, R_); d.line(xr, 272, xr, bot, 1.7)
    d.line(xb, top, xb, 120, 1.7); d.line(xb, 132, xb, bot, 1.7)
    d.raw(f'<rect x="{xb-16}" y="118" width="32" height="16" fill="white"/>')
    d.line(xb - 16, 121, xb + 16, 121, 2.2); d.line(xb - 9, 131, xb + 9, 131, 4.5)
    d.text(xb - 22, 132, '10 V', size=17, anchor='end')
    save(med, 21, 'diagram', d)

@reg(23)
def q23(med):
    d = D(300, 190)
    d.raw('<path d="M40,95 C30,55 80,40 110,50 C150,62 175,20 215,35 C250,48 240,80 262,98 C285,120 250,170 215,150 '
          'C185,135 160,175 125,170 C90,165 95,140 70,135 C45,130 45,110 40,95 Z" fill="none" stroke="#111" stroke-width="1.8"/>')
    d.raw('<path d="M178,128 C176,113 190,110 197,114 C206,119 206,140 196,150 C186,158 178,145 178,128 Z" fill="none" stroke="#111" stroke-width="1.5"/>')
    d.text(191, 140, it('A'), size=17)
    d.arrow(285, 92, 263, 92, 1.3, 9); d.text(288, 98, it('S'), size=18, anchor='start')
    save(med, 23, 'diagram', d)

def loop_cell(d, x, y1, y2, lab):
    """Left side of a loop: a cell (long plate on top) with V0 beside it and the current arrow."""
    m = (y1 + y2) / 2
    d.line(x, y1, x, m - 5, 1.7); d.line(x, m + 5, x, y2, 1.7)
    d.line(x - 12, m - 4, x + 12, m - 4, 2.2); d.line(x - 6, m + 4, x + 6, m + 4, 4.2)
    d.text(x - 14, m + 12, it('V') + sub('0'), size=17, anchor='end')
    d.arrowhead(x, m - 22, -90, 10); d.text(x - 6, m - 22, it('I') + sub(lab), size=17, anchor='end')

@reg(24)
def q24(med):
    d = D(700, 190)
    for i, (rl, lab) in enumerate((('1', 'A'), ('1', 'B'), ('3', 'C'))):
        x0 = 50 + i * 235; x1 = x0 + 150; y0, y1 = 40, 150
        loop_cell(d, x0, y0, y1, str(i + 1))
        hres(d, x0, x1, y0, it('R') + sub(rl), length=34)
        if lab == 'B':
            d.line(x0 + 50, y0, x0 + 50, y0 + 26, 1.5); d.line(x0 + 100, y0, x0 + 100, y0 + 26, 1.5)
            d.line(x0 + 50, y0 + 26, x0 + 60, y0 + 26, 1.5); d.line(x0 + 90, y0 + 26, x0 + 100, y0 + 26, 1.5)
            d.meter(x0 + 75, y0 + 26, 'V', 15)
        vres(d, x1, y0, y1, it('R') + sub('2'), side=1, length=34)
        d.line(x0, y1, x1, y1, 1.7); d.line(x1, y0, x1, y0, 1.7)
        d.text((x0 + x1) / 2, y1 + 32, f'({lab})', size=18)
    save(med, 24, 'diagram', d)

@reg(25)
def q25(med):
    d = D(260, 170); x0, x1, y0, y1 = 60, 200, 35, 150
    d.line(x0, y0, x1, y0, 1.7); d.line(x0, y1, x1, y1, 1.7)
    d.line(x0, y0, x0, 86, 1.7); d.line(x0, 98, x0, y1, 1.7)
    d.line(x0 - 12, 88, x0 + 12, 88, 2.2); d.line(x0 - 6, 96, x0 + 6, 96, 4.2); d.text(x0 - 16, 98, '10V', size=17, anchor='end')
    d.arrowhead(140, y0, 0, 10); d.text(130, y0 - 10, '20 mA', size=17)
    d.line(x1, y0, x1, 66, 1.7); d.rect(x1 - 11, 66, 22, 24, sw=1.6); d.text(x1, 85, it('Z'), size=17)
    vres(d, x1, 90, y1, None); d.text(x1 + 12, 128, '50 Ω', size=17, anchor='start')
    save(med, 25, 'diagram', d)

def bulb(d, x, y, n, lab_side='top'):
    """Filament lamp standing on a horizontal wire at height y; its two leads replace the wire between x-12 and x+12."""
    d.line(x - 12, y, x - 12, y - 18, 1.6); d.line(x + 12, y, x + 12, y - 18, 1.6)
    d.raw(f'<path d="M{x-12},{y-18} A22,22 0 1 1 {x+12},{y-18}" fill="white" stroke="#111" stroke-width="1.6"/>')
    d.raw(f'<path d="M{x-12},{y-22} ' + ' '.join(f'a3,4 0 1 1 5,0' for _ in range(5)) + '" fill="none" stroke="#111" stroke-width="1.1"/>')
    if lab_side == 'top': d.text(x, y - 62, str(n), size=18)
    else: d.text(x + 30, y - 32, str(n), size=18, anchor='start')

@reg(26)
def q26(med):
    d = D(330, 300); xl, xm, xr = 40, 140, 310; yt, y2, y56, yb = 100, 170, 245, 285
    for (x, y, n, side) in ((90, yt, 1, 'top'), (190, yt, 3, 'top'), (260, yt, 4, 'top'), (90, y2, 2, 'right'), (190, y56, 5, 'top'), (260, y56, 6, 'top')):
        bulb(d, x, y, n, side)
    for a, b, y in ((xl, 78, yt), (102, 178, yt), (202, 248, yt), (272, xr, yt), (xl, 78, y2), (102, xm, y2), (xm, 178, y56), (202, 248, y56), (272, xr, y56)):
        d.line(a, y, b, y, 1.6)
    d.line(xl, yt, xl, 210, 1.6); d.line(xl, 222, xl, yb, 1.6); d.line(xl, yb, xr, yb, 1.6)
    d.line(xl - 18, 210, xl + 18, 210, 2.2); d.line(xl - 9, 220, xl + 9, 220, 4.5); d.text(xl - 22, 222, 'V', size=18, anchor='end')
    d.line(xm, yt, xm, y56, 1.6); d.line(xr, yt, xr, yb, 1.6)
    for x, y in ((xm, yt), (xm, y2), (xl, y2), (xr, y56)): d.dot(x, y, 3.5)
    save(med, 26, 'diagram', d)

def circled(d, x, y, n, r=9):
    d.circle(x, y, r, sw=1.3); d.text(x, y + 5, str(n), size=14)

def opamp(d, xl, cy, left=False, top_in='+', w=70, h=70, supply=None, num=None):
    """741 op-amp. xl is the input edge, the tip is w away (to the left when left=True).
    Inputs sit h/5 above and below cy; returns (top input, bottom input, output) points."""
    sx = -1 if left else 1; tip = xl + sx * w
    d.poly([(xl, cy - h / 2), (xl, cy + h / 2), (tip, cy)], close=True, w=1.7, fill='white')
    yi, yj = cy - h / 5, cy + h / 5
    bot_in = '−' if top_in == '+' else '+'
    d.text(xl + sx * 9, yi + 6, top_in, size=17); d.text(xl + sx * 9, yj + 6, bot_in, size=17)
    d.text(xl + sx * 32, cy + 6, '741', size=15)
    xs = xl + sx * 26; dy = h / 2 * (1 - 26 / w)
    d.line(xs, cy - dy, xs, cy - dy - 16, 1.5); d.line(xs, cy + dy, xs, cy + dy + 16, 1.5)
    if supply:
        d.text(xs + 4, cy - dy - 20, '+' + supply, size=15)
        d.text(xs + 4, cy + dy + 32, '−' + supply, size=15, anchor='start')
        circled(d, xs - 6, cy + dy + 27, num)
    return (xl, yi), (xl, yj), (tip, cy)

@reg(27)
def q27(med):
    d = D(430, 330); xc = 230; ns = [55, 115, 175, 235, 295]
    d.line(xc, 30, xc, ns[0], 1.6); d.line(xc - 14, 30, xc + 14, 30, 1.6); d.text(xc + 18, 30, '8 V', size=15, anchor='start')
    for a, b in zip(ns, ns[1:]): vres(d, xc, a, b, it('R'), length=30)
    d.line(xc, ns[-1], xc, 305, 1.6); ground(d, xc, 305)
    for y in ns: d.dot(xc, y, 3.2)
    i1, j1, o1 = opamp(d, 300, 68, supply='15 V', num=1)
    d.line(xc, 55, 300, 55, 1.6) if False else None
    d.line(xc, ns[0], 280, ns[0], 1.6); d.line(280, ns[0], 280, i1[1], 1.6); d.line(280, i1[1], 300, i1[1], 1.6)
    d.line(xc, ns[1], 280, ns[1], 1.6) if False else None
    d.line(xc, 100, 270, 100, 1.6) if False else None
    # n1 to the - input of op-amp 1
    d.line(xc, ns[1], 270, ns[1], 1.6); d.line(270, ns[1], 270, j1[1], 1.6); d.line(270, j1[1], 300, j1[1], 1.6)
    d.line(o1[0], o1[1], o1[0] + 22, o1[1], 1.6); d.circle(o1[0] + 25, o1[1], 3, sw=1.3); d.text(o1[0] + 34, o1[1] + 6, it('V') + sub('1'), size=17, anchor='start')
    i3, j3, o3 = opamp(d, 165, 175, left=True, top_in='−', supply='8 V', num=3)
    d.line(xc, ns[1], 190, ns[1], 1.6); d.line(190, ns[1], 190, i3[1], 1.6); d.line(190, i3[1], 165, i3[1], 1.6)
    d.line(xc, ns[3], 190, ns[3], 1.6); d.line(190, ns[3], 190, j3[1], 1.6); d.line(190, j3[1], 165, j3[1], 1.6)
    d.line(o3[0], o3[1], o3[0] - 22, o3[1], 1.6); d.circle(o3[0] - 25, o3[1], 3, sw=1.3); d.text(o3[0] - 14, o3[1] + 24, it('V') + sub('3'), size=17)
    i2, j2, o2 = opamp(d, 300, 240, top_in='−', supply='10 V', num=2)
    d.line(xc, ns[2], 270, ns[2], 1.6); d.line(270, ns[2], 270, i2[1], 1.6); d.line(270, i2[1], 300, i2[1], 1.6)
    d.line(xc, ns[4], 280, ns[4], 1.6); d.line(280, ns[4], 280, j2[1], 1.6); d.line(280, j2[1], 300, j2[1], 1.6)
    d.line(o2[0], o2[1], o2[0] + 22, o2[1], 1.6); d.circle(o2[0] + 25, o2[1], 3, sw=1.3); d.text(o2[0] + 34, o2[1] + 6, it('V') + sub('2'), size=17, anchor='start')
    save(med, 27, 'diagram', d)

def support(d, x, y, w=30, h=36, cid='s'):
    d.raw(f'<clipPath id="{cid}"><polygon points="{x},{y} {x-w/2},{y+h} {x+w/2},{y+h}"/></clipPath><g clip-path="url(#{cid})">')
    for k in range(-40, 40, 6): d.line(x + k, y + h, x + k + h, y, 1)
    d.raw('</g>'); d.poly([(x, y), (x - w / 2, y + h), (x + w / 2, y + h)], close=True, w=1.6)

@reg(28)
def q28(med):
    d = D(460, 130); x0, u, y = 20, 84, 62
    d.rect(x0, y, 5 * u, 12, sw=1.6)
    support(d, x0 + u, y + 12, cid='s1'); support(d, x0 + 3 * u, y + 12, cid='s2')
    for xa in (x0, x0 + u, x0 + 3 * u): d.line(xa, 20, xa, 40, 1.2)
    d.arrow(x0 + u / 2, 30, x0, 30, 1.2, 9); d.arrow(x0 + u / 2, 30, x0 + u, 30, 1.2, 9)
    d.arrow(x0 + 2 * u, 30, x0 + u, 30, 1.2, 9); d.arrow(x0 + 2 * u, 30, x0 + 3 * u, 30, 1.2, 9)
    d.text(x0 + u / 2, 22, it('l'), size=18); d.text(x0 + 2 * u, 22, '2' + it('l'), size=18)
    save(med, 28, 'diagram', d)

def tube_fill(d, path, cid):
    d.raw(f'<clipPath id="{cid}"><path d="{path}"/></clipPath><g clip-path="url(#{cid})">')
    for j, yy in enumerate(range(0, 400, 7)):
        d.line(-((j % 2) * 7), yy, 700, yy, 0.9, '6 5')
    d.raw('</g>')

@reg(29)
def q29(med):
    d = D(400, 300); yb, pb = 238, 262   # outlet pipe: top and bottom walls
    pw = 14
    # outlet pipe
    tube_fill(d, f'M88,{yb} H385 V{pb} H88 Z', 'c29o')
    d.line(95, yb + 0, 95, pb, 1.6) if False else None
    d.line(88, pb, 380, pb, 1.6)
    d.arrow(345, 250, 390, 250, 1.4, 9)
    tanks = [(70, 120, 40, 140, 180, 'A'), (190, 240, 30, 85, 108, 'B'), (295, 350, 30, 45, 70, 'C')]
    for i, (x1, x2, ytop, ywat, ybot, lab) in enumerate(tanks):
        xm = (x1 + x2) / 2; px1, px2 = xm - pw / 2, xm + pw / 2
        tube_fill(d, f'M{x1},{ywat} H{x2} V{ybot} H{x1} Z M{px1},{ybot} H{px2} V{yb+2} H{px1} Z', f'c29{i}')
        d.line(x1, ywat, x2, ywat, 1.2)
        d.poly([(x1, ytop), (x1, ybot), (px1, ybot), (px1, yb if i else pb)], w=1.6)
        d.poly([(x2, ytop), (x2, ybot), (px2, ybot), (px2, yb)], w=1.6)
        d.text(xm, ytop - 8, it(lab), size=18)
    d.line(95, yb, 95, yb, 1)
    d.line(tanks[0][0] + 25 + 7, yb, 380, yb, 1.6) if False else None
    for xa, xb in ((102, 208), (222, 315.5), (329.5, 380)): d.line(xa, yb, xb, yb, 1.6)
    # valves: a short flap across each pipe
    for (x, y, lab) in ((95, 205, '1'), (215, 130, '2')):
        d.line(x - 6, y - 6, x + 5, y + 6, 2.6); d.text(x + 14, y + 8, it('V') + sub(lab), size=17, anchor='start')
    # enlarged view of the valve
    d.raw('<ellipse cx="45" cy="232" rx="30" ry="40" fill="none" stroke="#111" stroke-width="1.2" stroke-dasharray="5 4"/>')
    d.line(75, 220, 89, 200, 1.1, '5 4'); d.line(70, 260, 92, 212, 1.1, '5 4')
    d.line(30, 198, 30, 266, 1.4); d.line(60, 198, 60, 266, 1.4)
    d.raw('<path d="M34,240 L52,222 L56,228 L38,246 Z" fill="#111"/>'); d.arrow(48, 240, 56, 214, 1.4, 8)
    save(med, 29, 'diagram', d)

@reg(30)
def q30(med):
    d = D(270, 190); ox, oy = 30, 160
    gaxes(d, ox, oy, 190, 140, it('F'), 'Δ' + it('L'), zeros=False); d.text(ox - 4, oy + 22, '0', size=17)
    for ang, lab in ((52, '1'), (37, '2'), (24, '3')):
        a = math.radians(ang); L = 150 if ang > 40 else 165
        x2, y2 = ox + L * math.cos(a), oy - L * math.sin(a); d.line(ox, oy, x2, y2, 1.7)
        d.text(x2 + 4, y2 - 4, it('G') + sub(lab), size=17, anchor='start')
    save(med, 30, 'diagram', d)

@reg(33)
def q33(med):
    d = D(430, 170)
    top = 'M10,120 C80,95 160,40 230,35 C300,30 350,70 420,62'
    bot = 'C350,105 300,72 240,72 C170,72 90,150 10,165'
    tube_fill(d, top[0:] + ' L420,105 ' + bot + ' Z', 'c33')
    d.raw(f'<path d="{top}" fill="none" stroke="#111" stroke-width="1.7"/>')
    d.raw(f'<path d="M420,105 {bot}" fill="none" stroke="#111" stroke-width="1.7"/>')
    for x, y, lab in ((45, 148, 'X'), (238, 62, 'Y'), (395, 92, 'Z')):
        d.raw(f'<rect x="{x-9}" y="{y-16}" width="18" height="20" fill="white"/>'); d.text(x, y, it(lab), size=18)
    save(med, 33, 'diagram', d)

def spin(d, x, y):
    """Axis of rotation: a dashed vertical line through x with a curled arrow at y."""
    d.raw(f'<path d="M{x-12},{y} A12,5 0 0 0 {x+12},{y}" fill="none" stroke="#111" stroke-width="1.4"/>')
    d.arrowhead(x + 13, y - 6, -70, 9)

@reg(35)
def q35(med):
    d = D(560, 220); cy = 115; r = 55
    d.raw('<defs><pattern id="g35" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#bbb"/><circle cx="1" cy="1" r="0.8" fill="#666"/></pattern></defs>')
    xa, xb, xc = 90, 285, 470
    d.circle(xa, cy, r, sw=1.2, fill='url(#g35)')
    d.rect(xb - 55, cy - 22, 110, 44, sw=1.2, fill='url(#g35)')
    d.circle(xc, cy, r, sw=1.8, fill='none')
    for x, t in ((xa, cy - r), (xb, cy - 22), (xc, cy - r)):
        d.line(x, 20, x, 205, 1.3, '6 5'); spin(d, x, 32)
    for x0 in (xa, xb, xc):
        d.arrow(x0, cy, x0 + 55, cy, 1.3, 9); d.text(x0 + 32, cy - 8, it('r'), size=17)
    d.dot(xc, cy, 2.5)
    d.text(xa - r - 6, cy + 55, it('A'), size=19); d.text(xb - 50, cy + 45, it('B'), size=19); d.text(xc - r - 6, cy + 52, it('C'), size=19)
    save(med, 35, 'diagram', d)

def hatch_plate(d, x1, x2, y, h=8, cid='p'):
    d.raw(f'<clipPath id="{cid}"><rect x="{x1}" y="{y}" width="{x2-x1}" height="{h}"/></clipPath><g clip-path="url(#{cid})">')
    for x in range(int(x1) - 10, int(x2) + 10, 5): d.line(x, y + h, x + h, y, 0.9)
    d.raw('</g>'); d.rect(x1, y, x2 - x1, h, sw=1.4)

@reg(31)
def q31(med):
    d = D(420, 190); x1, x2 = 40, 360; yx, yz, yy = 30, 85, 140
    d.raw(f'<clipPath id="c31"><rect x="20" y="{yx+8}" width="360" height="{yy-yx-8}"/></clipPath><g clip-path="url(#c31)">')
    for j, yv in enumerate(range(yx + 16, yy, 9)):
        if abs(yv - yz) < 4: continue
        d.line(20 - (j % 2) * 8, yv, 400, yv, 1, '9 6')
    d.raw('</g>')
    hatch_plate(d, x1, x2, yx, cid='c31a'); hatch_plate(d, x1, x2, yy, cid='c31b')
    for y in (yx, yx + 8, yy, yy + 8):
        d.line(20, y, x1, y, 1, '3 3'); d.line(x2, y, 382, y, 1, '3 3')
    d.line(20, yz, 365, yz, 2)
    d.arrow(368, yz, 400, yz, 1.5, 10); d.text(404, yz + 6, it('v'), size=18, anchor='start')
    for y in (yz - 22, yz + 28):
        ntext(d, 190, y, W('oil', med), med, size=15)
    d.text(352, yx - 6, it('X'), size=17); d.text(352, yy + 30, it('Y'), size=17); d.raw(f'<rect x="364" y="{yz-22}" width="16" height="18" fill="white"/>'); d.text(372, yz - 8, it('Z'), size=17)
    d.arrow(170, 172, 140, 172, 1.5, 10); d.text(186, 168, it('v'), size=17); d.line(180, 174, 192, 174, 1.1); d.text(186, 189, '2', size=15)
    save(med, 31, 'diagram', d)
    def pw(pts):  # piecewise linear profile through (s, v) points, s from 0 (X) to 1 (Y)
        return lambda t: next(v0 + (v1 - v0) * (t - s0) / (s1 - s0) for (s0, v0), (s1, v1) in zip(pts, pts[1:]) if s0 <= t <= s1)
    prof = {1: pw([(0, 0), (.5, 1), (1, 0)]), 2: pw([(0, 0), (1, 1.15)]), 3: pw([(0, 0), (.5, 1), (1, 0)]),
            4: pw([(0, 1.05), (.5, 0), (.8, -.6), (1, 0)]), 5: pw([(0, 0), (.5, 1), (1, -.5)])}
    for k, f in prof.items():
        d = D(270, 140); x0, top, bot, u = 105, 20, 110, 105
        d.line(10, top, 240, top, 2.6); d.line(10, bot, 240, bot, 2.6); d.line(10, (top + bot) / 2, 240, (top + bot) / 2, 1.2)
        for lab, y in (('X', top), ('Z', (top + bot) / 2), ('Y', bot)): d.text(246, y + 6, it(lab), size=17, anchor='start')
        n = 14
        for i in range(1, n):
            t = i / n; y = top + t * (bot - top); v = f(t) * u * 0.75
            if abs(v) < 3: continue
            if k == 3 and t > 0.5:
                d.line(x0, y, x0 + v, y, 1); d.arrowhead(x0, y, 180, 6); continue
            d.line(x0, y, x0 + v, y, 1); d.arrowhead(x0 + v, y, 0 if v > 0 else 180, 7)
        if k != 4: d.line(x0, top, x0, bot, 0.6) if False else None
        save(med, 31, f'option-{k}', d)

@reg(34)
def q34(med):
    d = D(380, 210); cx, cy, rx, ry, th = 130, 120, 105, 32, 9
    d.raw(f'<path d="M{cx-rx},{cy} V{cy+th} A{rx},{ry} 0 0 0 {cx+rx},{cy+th} V{cy}" fill="white" stroke="#111" stroke-width="1.6"/>')
    d.raw(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="white" stroke="#111" stroke-width="1.6"/>')
    d.line(cx, 20, cx, cy, 1.3, '6 5'); d.line(cx, cy + ry + th, cx, 205, 1.3, '6 5'); d.dot(cx, cy, 2)
    spin(d, cx, 34)
    sx, sy = cx + rx - 6, cy + 14
    d.raw(f'<ellipse cx="{sx}" cy="{sy}" rx="5" ry="4" fill="#111"/>')
    for a in (-40, 0, 40): d.line(sx, sy, sx + 9 * math.cos(math.radians(a)), sy - 7 + 9 * math.sin(math.radians(a)), 1)
    d.raw(f'<path d="M{sx+56},{sy-38} C{sx+30},{sy-40} {sx+20},{sy-20} {sx+6},{sy-6}" fill="none" stroke="#111" stroke-width="1.3"/>'); d.arrowhead(sx + 6, sy - 6, 130, 9)
    ntext(d, sx + 60, sy - 33, W('spider', med), med, size=16, anchor='start')
    save(med, 34, 'diagram', d)
    spec = {1: ((60, 60), (90, 110)), 2: ((45, 45), (100, 80)), 3: ((55, 80), (82, 105)), 4: ((45, 85), (115, 115)), 5: ((55, 55), (85, 85))}
    for k, ((l0, l1), (w0, w1)) in spec.items():
        d = D(270, 190); ox, oy = 75, 165
        d.line(ox, oy + 8, ox, 22, 1.6); d.arrowhead(ox, 16, -90, 10); d.arrow(10, oy, 255, oy, 1.6, 10)
        d.text(ox - 6, 22, it('ω') + ', ' + it('L'), size=17, anchor='end'); d.text(ox, oy + 22, '0', size=16); d.text(250, oy + 22, it('t'), size=17)
        for (a, b), lab in (((l0, l1), 'L'), ((w0, w1), 'ω')):
            if a == b: d.line(12, a, 220, a, 1.8)
            else: d.raw(f'<path d="M12,{a} H{ox-5} Q{ox},{a} {ox},{(a+b)/2} Q{ox},{b} {ox+6},{b} H220" fill="none" stroke="#111" stroke-width="1.8"/>')
            yb = b
            d.raw(f'<path d="M205,{yb + (16 if lab == "ω" else -16)} Q195,{yb + (14 if lab == "ω" else -14)} 190,{yb + (5 if lab == "ω" else -5)}" fill="none" stroke="#111" stroke-width="1.2"/>')
            d.arrowhead(190, yb + (5 if lab == 'ω' else -5), -110 if lab == 'ω' else 110, 7)
            d.text(209, yb + (24 if lab == 'ω' else -14), it(lab), size=17, anchor='start')
        save(med, 34, f'option-{k}', d)

@reg(37)
def q37(med):
    T = {'N': '', 'R': ' scale(-1,-1)', 'V': ' scale(1,-1)', 'H': ' scale(-1,1)'}
    spec = {1: ('N', 'N', 'R', 'R', True), 2: ('N', 'N', 'V', 'V', True), 3: ('N', 'N', 'V', 'V', False),
            4: ('V', 'V', 'H', 'H', True), 5: ('H', 'H', 'H', 'H', False)}
    for k, (a, b, c, e, shrink) in spec.items():
        d = D(400, 70); x = 10
        sizes = (26, 44, 44, 26 if shrink else 44) if k != 5 else (44, 44, 44, 44)
        if k == 3: sizes = (26, 44, 44, 44)
        for i, (form, sz) in enumerate(zip((a, b, c, e), sizes)):
            w = sz * 1.0; cx = x + w / 2
            d.raw(f'<g transform="translate({cx:.1f},50){T[form]}">'); d.text(0, (0 if form in ('N', 'H') else sz * 0.7) - (0 if form in ('N', 'H') else 0), '23', size=sz, bold=True)
            d.raw('</g>')
            x += w + 6
            if i == 0 or i == 2: d.text(x - 4, 50, '.', size=26); x += 4
            if i == 1: d.text(x + 30, 50, '........', size=20); x += 70
        d.text(x + 4, 50, '...', size=22)
        save(med, 37, f'option-{k}', d)

@reg(38)
def q38(med):
    d = D(380, 290); S = lambda x, y: ((x - 20) * 0.5, (y - 70) * 0.5)
    def L(pts, w=1.7, dash=None): d.poly([S(*p) for p in pts], w=w, dash=dash)
    L([(383, 85), (85, 610), (690, 610), (397, 85), (397, 205), (580, 535), (205, 535), (383, 205), (383, 85)])
    n = (525, 298); m = math.hypot(*n); n = (n[0] / m, n[1] / m)
    for (x, y) in ((190, 372), (300, 372)):
        L([(x - 85 * n[0], y - 85 * n[1]), (x + 95 * n[0], y + 95 * n[1])], 1.1, '6 4')
    d.arrow(*S(95, 438), *S(150, 400), 1.5, 9); L([(140, 407), (190, 372)], 1.5)
    d.arrow(*S(190, 372), *S(255, 372), 1.5, 9); L([(250, 372), (300, 372)], 1.5)
    for (x, y, lab) in ((432, 308, 'X'), (442, 372, 'Y'), (440, 412, 'Z')):
        d.arrow(*S(300, 372), *S(x, y), 1.5, 9); xx, yy = S(x, y); d.text(xx + 4, yy + 8, it(lab), size=17, anchor='start')
    x, y = S(95, 438); d.text(x - 6, y + 12, it('P'), size=17, anchor='end')
    x, y = S(190, 372); d.text(x - 10, y - 6, it('Q'), size=17, anchor='end')
    x, y = S(392, 500); ntext(d, x, y, W('cavity', med), med, size=15)
    x, y = S(392, 585); ntext(d, x, y, W('glass', med), med, size=15)
    save(med, 38, 'diagram', d)

@reg(40)
def q40(med):
    d = D(690, 190)
    d.raw('<defs><pattern id="h40" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#111" stroke-width="0.9"/></pattern></defs>')
    hat = lambda x, y, w, h: d.raw(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#h40)" stroke="#111" stroke-width="1.2"/>')
    blk = lambda x, y, w, h: d.raw(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#111"/>')
    hat(10, 15, 315, 150)
    d.raw('<rect x="22" y="27" width="96" height="126" fill="white" stroke="#111" stroke-width="1.2"/>')
    d.raw('<rect x="208" y="27" width="105" height="126" fill="white" stroke="#111" stroke-width="1.2"/>')
    for i, y in enumerate((27, 74, 121)):
        blk(118, y, 90, 32)
        d.raw(f'<rect x="150" y="{y+3}" width="24" height="25" fill="white"/>'); d.text(162, y + 22, it('k') + sub(str(i + 1)), size=16)
    hat(118, 59, 90, 15); hat(118, 106, 90, 15)
    # neck and the 0 degree reservoir
    hat(323, 62, 94, 56); hat(415, 15, 110, 150); blk(313, 74, 114, 32)
    d.raw('<rect x="358" y="77" width="24" height="25" fill="white"/>'); d.text(370, 96, it('k') + sub('1'), size=16)
    d.raw('<rect x="427" y="27" width="86" height="126" fill="white" stroke="#111" stroke-width="1.2"/>')
    d.text(70, 96, '100 °C', size=17); d.text(260, 70, it('A'), size=18); d.text(260, 100, it('θ') + ' °C', size=17); d.text(470, 96, '0 °C', size=17)
    hat(540, 40, 18, 18); blk(540, 70, 18, 18)
    ntext(d, 564, 55, W('insul', med), med, size=15, anchor='start'); ntext(d, 564, 85, W('rods', med), med, size=15, anchor='start')
    save(med, 40, 'diagram', d)

def inside(px, py, c): return math.hypot(px - c[0], py - c[1]) < c[2] - 0.01
def arcs(d, c, keep, w=1.7):
    """Draw the parts of circle c=(x, y, r) whose points pass keep(x, y)."""
    seg = []
    for i in range(361):
        a = math.radians(i); x, y = c[0] + c[2] * math.cos(a), c[1] + c[2] * math.sin(a)
        if keep(x, y): seg.append((x, y))
        else:
            if len(seg) > 1: d.poly(seg, w=w)
            seg = []
    if len(seg) > 1: d.poly(seg, w=w)
def chord(d, c1, c2, w=1.7):
    (x1, y1, r1), (x2, y2, r2) = c1, c2; D_ = math.hypot(x2 - x1, y2 - y1)
    a = (r1 * r1 - r2 * r2 + D_ * D_) / (2 * D_); h = math.sqrt(max(r1 * r1 - a * a, 0))
    ux, uy = (x2 - x1) / D_, (y2 - y1) / D_; mx, my = x1 + a * ux, y1 + a * uy
    d.line(mx - h * uy, my + h * ux, mx + h * uy, my - h * ux, w)

@reg(22)
def q22(med):
    def outer(cs, c): arcs_keep = lambda x, y: not any(inside(x, y, o) for o in cs if o is not c); return arcs_keep
    for k in range(1, 6):
        d = D(170, 190)
        if k == 1:
            A, B = (70, 80, 55), (118, 130, 38); cs = [A, B]
            for c in cs: arcs(d, c, outer(cs, c))
            chord(d, A, B)
        elif k == 2:
            A, B = (70, 92, 55), (142, 72, 20); d.circle(*A, sw=1.7, fill='none'); d.circle(*B, sw=1.7, fill='none')
        elif k == 3:
            A, B, C = (85, 72, 55), (62, 140, 28), (108, 140, 28); cs = [A, B, C]
            for c in cs: arcs(d, c, outer(cs, c))
            for c in (B, C): arcs(d, c, lambda x, y: inside(x, y, A))
            chord(d, B, C)
        elif k == 4:
            A = (85, 80, 55); d.circle(*A, sw=1.7, fill='none')
            for x in (59, 85, 111): d.circle(x, 80 + math.sqrt((55 + 13) ** 2 - (x - 85) ** 2) - 6 if x != 85 else 147, 13, sw=1.7, fill='none')
        else:
            A, B, C = (100, 55, 48), (68, 118, 32), (45, 165, 20); cs = [A, B, C]
            for c in cs: arcs(d, c, outer(cs, c))
            arcs(d, A, lambda x, y: inside(x, y, B)); arcs(d, B, lambda x, y: inside(x, y, C))
        save(med, 22, f'option-{k}', d)

def smooth(d, pts, w=1.8):
    """Catmull-Rom curve through screen points."""
    p = f'M{pts[0][0]:.1f},{pts[0][1]:.1f}'
    for i in range(len(pts) - 1):
        p0 = pts[i - 1] if i else pts[i]; p1, p2 = pts[i], pts[i + 1]; p3 = pts[i + 2] if i + 2 < len(pts) else p2
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6); c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        p += f' C{c1[0]:.1f},{c1[1]:.1f} {c2[0]:.1f},{c2[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}'
    d.raw(f'<path d="{p}" fill="none" stroke="#111" stroke-width="{w}"/>')

@reg(41)
def q41(med):
    d = D(300, 330); cx, cy, R = 150, 225, 95; by, br = 118, 13; top = 30
    d.raw(f'<clipPath id="c41"><circle cx="{cx}" cy="{cy}" r="{R-1}"/><rect x="{cx-7}" y="{by}" width="14" height="20"/><rect x="{cx-br}" y="{by}" width="{2*br}" height="{br}"/></clipPath><g clip-path="url(#c41)">')
    for j, y in enumerate(range(by + 2, cy + R, 7)): d.line(cx - R - (j % 2) * 6, y, cx + R, y, 0.9, '7 4')
    d.raw('</g>')
    # outline: big sphere, short neck, small bulb, tapering tube
    a0 = math.degrees(math.asin(7 / R))
    d.raw(f'<path d="M{cx-7},{cy-R*math.cos(math.radians(a0)):.1f} A{R},{R} 0 1 0 {cx+7},{cy-R*math.cos(math.radians(a0)):.1f}" fill="none" stroke="#111" stroke-width="1.8"/>')
    yn = cy - R * math.cos(math.radians(a0))
    d.line(cx - 7, yn, cx - 7, by + 10, 1.6); d.line(cx + 7, yn, cx + 7, by + 10, 1.6)
    d.raw(f'<path d="M{cx-7},{by+10} A{br},{br} 0 1 1 {cx+7},{by+10}" fill="none" stroke="#111" stroke-width="1.6"/>')
    yt = by - math.sqrt(br * br - 9)
    d.raw(f'<path d="M{cx-3},{yt:.1f} C{cx-3},{yt-30:.1f} {cx-2},{top+20} {cx-2},{top} M{cx+3},{yt:.1f} C{cx+3},{yt-30:.1f} {cx+2},{top+20} {cx+2},{top}" fill="none" stroke="#111" stroke-width="1.4"/>')
    d.line(cx - br, by, cx + br, by, 1.2)
    d.line(20, yn, 280, yn, 1.2, '6 4'); d.text(16, yn + 6, it('X'), size=17, anchor='end'); d.text(284, yn + 6, it('Y'), size=17, anchor='start')
    d.raw(f'<rect x="{cx-58}" y="{top}" width="56" height="{yt-top-6:.1f}" fill="none" stroke="#111" stroke-width="1.1" stroke-dasharray="4 3"/>')
    dim(d, cx - 46, top, yt - 6); d.text(cx - 34, (top + yt) / 2 + 6, it('l'), size=18, anchor='start')
    d.line(cx, by, cx + br * 0.7, by - br * 0.7, 1); d.text(cx + 3, by - 2, it('r'), size=12, anchor='start')
    save(med, 41, 'diagram', d)
    shapes = {1: [(0, 1), (.3, 1.1), (.55, 1.35), (.72, 2), (.86, 3.4)],
              2: [(0, 1), (.3, 1.08), (.55, 1.4), (.72, 1.95), (.86, 3.4)],
              3: [(0, 1), (.18, .55), (.3, .45), (.42, .8), (.52, 1.05), (.62, 1.3), (.72, 2.1), (.86, 3.5)],
              4: [(0, 1), (.15, .55), (.27, .45), (.4, .9), (.52, 1.2), (.64, 1.55), (.75, 2.4), (.86, 3.6)],
              5: [(0, 1), (.15, .55), (.27, .45), (.42, .75), (.58, 1.5), (.7, 1.9), (.74, 2.2), (.8, 3.4)]}
    for k, pts in shapes.items():
        d = D(260, 200); ox, oy, u = 62, 170, 36
        gaxes(d, ox, oy, 150, 155, it('h'), it('θ') + ' (°C)', zeros=False, size=17); d.text(ox - 8, oy + 6, '0', size=16, anchor='end')
        for v, lab in ((1, it('r')), (2, '2' + it('r')), (3.4, '2' + it('r') + '+' + it('l'))):
            d.line(ox - 4, oy - v * u, ox + 3, oy - v * u, 1.2); d.text(ox - 6, oy - v * u + 6, lab, size=16, anchor='end')
        sp = [(ox + x * 150, oy - y * u) for x, y in pts]
        if k == 1: d.raw(''); smooth(d, sp[:4]); d.line(*sp[3], *sp[4], 1.8)
        elif k == 5: smooth(d, sp[:7]); d.line(*sp[6], *sp[7], 1.8)
        else: smooth(d, sp)
        save(med, 41, f'option-{k}', d)

def term(d, x, y, lab, side):
    d.dot(x, y, 3.2); d.text(x + (8 if side > 0 else -8), y - 6, it(lab), size=16, anchor='start' if side > 0 else 'end')

@reg(42)
def q42(med):
    d = D(260, 190); xc, xa, yt, yb = 110, 220, 30, 150
    d.line(60, yt, xc, yt, 1.6); d.line(60, yb, xc, yb, 1.6); d.line(60, yt, 60, 82, 1.6); d.line(60, 98, 60, yb, 1.6)
    d.line(48, 84, 72, 84, 2.2); d.line(54, 94, 66, 94, 4.2); d.text(44, 96, '2 V', size=16, anchor='end')
    d.raw(f'<rect x="{xc+10}" y="{yt-6}" width="{xa-xc-20}" height="{yb-yt+12}" fill="none" stroke="#111" stroke-width="1.3" stroke-dasharray="6 4"/>')
    term(d, xc, yt, 'c', -1); term(d, xc, yb, 'd', -1); term(d, xa, yt, 'a', 1); term(d, xa, yb, 'b', 1)
    d.line(xa - 14, yt, xa, yt, 1.6); d.line(xa - 14, yb, xa, yb, 1.6)
    caption(d, 165, 182, 'a', med)
    save(med, 42, 'diagram', d)
    K = '1 kΩ'
    for k in range(1, 6):
        d = D(230, 150); xc, xa, yt, yb = 30, 200, 25, 120
        d.raw(f'<rect x="{xc+12}" y="{yt-8}" width="{xa-xc-24}" height="{yb-yt+16}" fill="none" stroke="#111" stroke-width="1.2" stroke-dasharray="6 4"/>')
        d.line(8, yt, xc, yt, 1.5); d.line(8, yb, xc, yb, 1.5)
        term(d, xc, yt, 'c', -1); term(d, xc, yb, 'd', -1); term(d, xa, yt, 'a', 1); term(d, xa, yb, 'b', 1)
        d.line(xc, yt, xa, yt, 1.5)
        def rv(x, y1, y2, lab_left=False):
            d.resistor(x, y1, x, y2, n=6, amp=5, length=28)
            d.text(x - 8 if lab_left else x + 8, (y1 + y2) / 2 + 5, K, size=14, anchor='end' if lab_left else 'start')
        def rh(x1, x2, y):
            d.resistor(x1, y, x2, y, n=6, amp=4, length=26); d.text((x1 + x2) / 2, y - 9, K, size=14)
        m = 112
        if k == 1: rv(m, yt, yb); rh(xc, m, yb); rh(m, xa, yb)
        elif k == 2: rv(m, yt, yb); d.line(xc, yb, m, yb, 1.5); rh(m, xa, yb)
        elif k == 3: rv(m, yt, yb); rh(xc, m, yb); d.line(m, yb, xa, yb, 1.5)
        elif k == 4: rv(62, yt, yb); rv(118, yt, yb); d.line(xc, yb, 140, yb, 1.5); rh(140, xa, yb)
        else:
            d.resistor(m, yt, m, (yt + yb) / 2, n=6, amp=5, length=26); d.resistor(m, (yt + yb) / 2, m, yb, n=6, amp=5, length=26)
            d.text(m - 8, yt + 30, K, size=14, anchor='end'); d.text(m - 8, yb - 16, K, size=14, anchor='end')
            d.line(xc, yb, m, yb, 1.5); rh(m, xa, yb)
        if k in (1, 2, 4): d.dot(m if k != 4 else 140, yb, 0.1)
        save(med, 42, f'option-{k}', d)

@reg(43)
def q43(med):
    d = D(430, 300); bx1, bx2, by1, by2 = 15, 175, 35, 290
    d.raw(f'<rect x="{bx1}" y="{by1}" width="{bx2-bx1}" height="{by2-by1}" fill="none" stroke="#111" stroke-width="1.2" stroke-dasharray="5 4"/>')
    ntext(d, (bx1 + bx2) / 2 + 20, 24, W('vsrc', med), med, size=15)
    xl, xp, yt, ym, yb = 75, 135, 75, 200, 265
    d.line(xl, yt, xp, yt, 1.6); d.line(xl, yt, xl, 112, 1.6); d.line(xl, 122, xl, ym, 1.6)
    d.line(xl - 13, 113, xl + 13, 113, 2.2); d.line(xl - 7, 121, xl + 7, 121, 4.2); d.text(xl - 18, 124, '15 V', size=16, anchor='end')
    d.resistor(xp, yt, xp, ym, n=8, amp=6, length=50); d.text(xp - 12, 148, it('P'), size=17, anchor='end')
    d.line(xl, ym, xp, ym, 1.6); d.line(xp, ym, 155, ym, 1.6); d.line(155, ym, 155, ym + 8, 1.6); ground(d, 155, ym + 8)
    d.line(xl, ym, xl, 226, 1.6); d.line(xl, 236, xl, yb, 1.6)
    d.line(xl - 7, 227, xl + 7, 227, 4.2); d.line(xl - 13, 235, xl + 13, 235, 2.2); d.text(xl - 18, 238, '5 V', size=16, anchor='end')  # scan: + plate at the bottom, Y is +5 V
    xX = 200
    d.arrow(xX - 3, 137, xp + 8, 137, 1.5, 9)
    d.line(xl, yb, xX - 4, yb, 1.6); d.circle(xX, yb, 4, sw=1.3); d.text(xX + 4, yb - 8, it('Y'), size=16, anchor='start')
    d.circle(xX, 137, 4, sw=1.3); d.text(xX + 2, 158, it('X'), size=16, anchor='start'); d.text(xX - 6, 128, it('V') + sub('X'), size=15, anchor='end')
    d.line(xX, 133, xX, 55, 1.6); xr, xd = 335, 395
    hres(d, xX, xr, 55, None, length=30); d.text((xX + xr) / 2, 42, '1 kΩ', size=16)
    d.line(xr, 55, xr, 100, 1.6); d.line(xr, 100, xd, 100, 1.6); d.line(xr, 185, xd, 185, 1.6); d.line(xr, 185, xr, yb, 1.6); d.line(xr, yb, xX + 4, yb, 1.6)
    d.resistor(xr, 100, xr, 185, n=6, amp=6, length=32); d.text(xr - 12, 148, '1 kΩ', size=16, anchor='end')
    d.line(xd, 100, xd, 130, 1.6); d.line(xd, 156, xd, 185, 1.6)
    d.poly([(xd - 12, 156), (xd + 12, 156), (xd, 132)], close=True, w=1.6, fill='white'); d.line(xd - 12, 131, xd + 12, 131, 1.8)
    d.text(xd + 18, 150, it('D'), size=17, anchor='start')
    save(med, 43, 'diagram', d)
    spec = {1: [(0, 5, 2), (5, 15, 1)], 2: [(0, 5, 1), (5, 15, 2)], 3: [(0, 10, 2), (10, 15, 1)], 4: [(0, 10, 1), (10, 15, 2)], 5: [(0, 15, 2)]}
    for k, segs in spec.items():
        d = D(250, 180); ox, oy, ux, uy = 40, 150, 10, 50
        d.arrow(ox, oy, ox, 15, 1.6, 10); d.arrow(ox, oy, ox + 190, oy, 1.6, 10)
        d.text(ox - 4, 14, it('R') + '(kΩ)', size=15, anchor='end' if False else 'start'); d.text(ox + 186, oy + 22, it('V') + sub('X') + '(V)', size=15)
        d.text(ox - 10, oy + 20, '0', size=15)
        for v in (1, 2): d.line(ox - 4, oy - v * uy, ox + 4, oy - v * uy, 1.2); d.text(ox - 8, oy - v * uy + 5, str(v), size=15, anchor='end')
        for v in (5, 10, 15): d.line(ox + v * ux, oy - 4, ox + v * ux, oy + 4, 1.2); d.text(ox + v * ux, oy + 20, str(v), size=15)
        for i, (a, b, v) in enumerate(segs):
            d.line(ox + a * ux, oy - v * uy, ox + b * ux, oy - v * uy, 1.8)
            if i: d.line(ox + a * ux, oy - segs[0][2] * uy, ox + a * ux, oy - v * uy, 1.3, '4 3')
        save(med, 43, f'option-{k}', d)

def puller(d, x, y, side):
    """A stick figure leaning back as it pulls the rope at (x, y); side=-1 for the left team."""
    hip = (x + side * 12, y + 22); sh = (x + side * 26, y - 22); head = (x + side * 31, y - 31)
    d.circle(*head, 8, sw=1.5); d.line(*sh, *hip, 1.8)
    d.line(*sh, x, y, 1.5); d.line(sh[0] - side * 3, sh[1] + 6, x - side * 6, y, 1.5)
    d.poly([hip, (x - side * 4, y + 44), (x - side * 22, y + 66)], w=1.7)
    d.poly([hip, (hip[0] - side * 2, y + 46), (x - side * 2, y + 68)], w=1.7)

@reg(46)
def q46(med):
    d = D(640, 160); y = 70
    d.line(15, y, 625, y, 1.8)
    for i in range(5):
        puller(d, 60 + i * 50, y, -1); puller(d, 380 + i * 50, y, 1)
    d.arrow(285, 22, 262, y - 2, 1.2, 8); d.text(290, 22, it('P'), size=18, anchor='start')
    d.arrow(355, 22, 376, y - 2, 1.2, 8); d.text(350, 22, it('Q'), size=18, anchor='end')
    d.line(320, y - 5, 320, y + 5, 1.6); d.text(320, y - 12, it('O'), size=18)
    save(med, 46, 'diagram', d)

def beaker(d, x, y, w, h):
    d.raw(f'<path d="M{x-6},{y-8} Q{x},{y-8} {x},{y} V{y+h} H{x+w} V{y} Q{x+w},{y-8} {x+w+6},{y-8}" fill="none" stroke="#111" stroke-width="1.7"/>')

@reg(44)
def q44(med):
    d = D(470, 330); W_ = 150; yt, yb = 50, 290; wl = 150
    for i, x in enumerate((25, 265)):
        oil = i == 1; ws = wl - 32 if oil else wl   # meniscus height in the tube
        beaker(d, x, 80, W_, yb - 80)
        water(d, x + 2, wl, W_ - 4, yb - wl - 2, f'c44{i}', (8, 5), 9); d.line(x, wl, x + W_, wl, 1.4)
        if oil:
            d.raw(f'<defs><pattern id="o44" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="0.8" fill="#111"/></pattern></defs>')
            d.raw(f'<rect x="{x+2}" y="{wl-32}" width="{W_-4}" height="32" fill="url(#o44)"/>'); d.line(x, wl - 32, x + W_, wl - 32, 1.3)
        tx = x + W_ / 2; t1, t2 = tx - 9, tx + 9
        top = (wl - 32 - 45) if not oil else (wl - 32 - 80)
        top = wl - 45 - 40 if not oil else wl - 45 - 72
        d.raw(f'<rect x="{t1}" y="{top}" width="18" height="{yb-14-top}" fill="white" stroke="#111" stroke-width="1.5"/>')
        hm = wl - 45 if not oil else wl - 77
        water(d, t1 + 1, hm, 16, yb - 15 - hm, f'c44t{i}', (5, 3), 7)
        d.raw(f'<path d="M{t1},{hm-4} Q{tx},{hm+6} {t2},{hm-4}" fill="white" stroke="#111" stroke-width="1.2"/>')
        for xx in (t1, t2): d.line(xx, top - 14, xx, top, 1.3, '3 3')
        if not oil:
            dim(d, t2 + 14, hm, wl); d.text(t2 + 22, (hm + wl) / 2 + 6, it('h') + sub('0'), size=17, anchor='start')
            d.raw(f'<rect x="{x+18}" y="214" width="46" height="22" fill="white"/>'); ntext(d, x + 40, 230, W('water', med), med, size=15)
        else:
            dim(d, t2 + 14, hm, wl); d.text(t2 + 20, (hm + wl) / 2 - 10, it('H'), size=17, anchor='start')
            dim(d, x + W_ + 14, wl - 32, wl); d.text(x + W_ + 20, wl - 10, it('h'), size=17, anchor='start')
            d.raw(f'<rect x="{x+3}" y="{wl-27}" width="62" height="22" fill="white"/>'); ntext(d, x + 34, wl - 11, W('oil', med), med, size=13)
            d.raw(f'<rect x="{x+18}" y="214" width="46" height="22" fill="white"/>'); ntext(d, x + 40, 230, W('water', med), med, size=15)
        caption(d, x + W_ / 2, 318, 'ab'[i], med)
    save(med, 44, 'diagram', d)
    for k in range(1, 6):
        d = D(200, 170); ox, oy = 35, 140; h0 = 80
        gaxes(d, ox, oy, 150, 120, it('H'), it('h'), zeros=False, size=17); d.text(ox - 6, oy + 18, '0', size=16, anchor='end')
        d.text(ox - 6, h0 + 6, it('h') + sub('0'), size=16, anchor='end')
        if k == 1: d.line(ox, h0, ox + 130, h0, 1.8)
        elif k == 2: curve(d, lambda x: h0 - 58 * (1 - math.exp(-(x - ox) / 45)), ox, ox + 130)
        elif k == 3: curve(d, lambda x: h0 - 4 * (math.exp((x - ox) / 45) - 1), ox, ox + 130)
        elif k == 4: d.line(ox, h0, ox + 140, h0 - 50, 1.8)
        else: d.poly([(ox, h0), (ox + 60, h0 - 35), (ox + 115, oy)], w=1.8)
        save(med, 44, f'option-{k}', d)

@reg(47)
def q47(med):
    d = D(470, 190); y0, s, m = 45, 75, 22
    d.raw('<defs><pattern id="h47" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="4" stroke="#111" stroke-width="1"/></pattern></defs>')
    met = lambda x, y: d.raw(f'<rect x="{x}" y="{y}" width="{m}" height="{m}" fill="url(#h47)" stroke="#111" stroke-width="1.2"/>')
    for i, x in enumerate((20, 130, 240)):
        d.rect(x, y0, s, s, sw=1.6, fill='white')
        cx = x + (s - m) / 2
        if i == 0: met(cx, y0 - m)
        elif i == 1: met(cx, y0 + s)
        else: met(cx, y0 + 2)
        d.text(x + s / 2, 172, f'({"ABC"[i]})', size=17)
    d.rect(345, 50, 18, 18, sw=1.3); met(345, 85)
    ntext(d, 370, 65, W('wood', med), med, size=15, anchor='start'); ntext(d, 370, 101, W('metal', med), med, size=15, anchor='start')
    save(med, 47, 'diagram', d)

@reg(48)
def q48(med):
    d = D(300, 260); ox, oy, r = 130, 160, 85
    d.line(ox, oy, ox, 30, 1.2, '5 4'); d.line(ox, oy, 270, oy, 1.2, '5 4')
    d.text(ox, 24, it('Y'), size=17); d.text(276, oy + 6, it('X'), size=17, anchor='start')
    for a in (0, 30, 60, 90, 120, 150, 180, 210, 330):
        d.dot(ox + r * math.cos(math.radians(a)), oy - r * math.sin(math.radians(a)), 5)
    d.dot(ox, oy, 5); d.text(ox, oy + 24, it('O'), size=17)
    d.line(ox, oy, ox + r * math.cos(math.radians(30)), oy - r * math.sin(math.radians(30)), 1.2, '4 3')
    d.raw(f'<path d="M{ox+26},{oy} A26,26 0 0 0 {ox+26*math.cos(math.radians(30)):.1f},{oy-26*math.sin(math.radians(30)):.1f}" fill="none" stroke="#111" stroke-width="1.1"/>')
    d.text(ox + 32, oy - 4, '30°', size=14, anchor='start'); d.text(ox + 34, oy - 30, it('r'), size=16)
    d.text(ox + r * math.cos(math.radians(210)), oy + 72, it('A'), size=17); d.text(ox + r * math.cos(math.radians(330)), oy + 72, it('B'), size=17)
    save(med, 48, 'diagram', d)

def wheel(d, x, y, rx, ry):
    d.raw(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="white" stroke="#111" stroke-width="1.6"/>')
    d.raw(f'<ellipse cx="{x}" cy="{y}" rx="{rx*0.45:.1f}" ry="{ry*0.45:.1f}" fill="none" stroke="#111" stroke-width="1.2"/>')

@reg(49)
def q49(med):
    d = D(640, 300)
    # (a) the toy car, front three-quarter view
    d.poly([(30, 150), (30, 200), (130, 210), (130, 160)], close=True, w=1.6, fill='white')       # front
    d.poly([(130, 160), (130, 210), (200, 175), (200, 125)], close=True, w=1.6, fill='white')     # side
    d.poly([(30, 150), (60, 85), (160, 95), (200, 125), (130, 160)], close=True, w=1.6, fill='white')
    d.poly([(48, 140), (66, 100), (150, 108), (128, 150)], close=True, w=1.3)
    for i in range(5): d.line(58, 178 + i * 5, 102, 182 + i * 5, 1)
    d.circle(45, 172, 7, sw=1.3); d.circle(118, 180, 7, sw=1.3)
    wheel(d, 175, 165, 13, 20); wheel(d, 120, 222, 15, 22); wheel(d, 40, 214, 12, 18)
    d.line(40, 214, 120, 222, 2.2)
    for x, y, lab, ex in ((40, 214, 'P', 22), (120, 222, 'Q', 120)):
        d.raw(f'<path d="M{ex},{258} C{ex-2},{245} {x-4},{y+28} {x},{y+16}" fill="none" stroke="#111" stroke-width="1.2"/>'); d.arrowhead(x, y + 16, -80, 8)
        d.text(ex - 6, 274, it(lab), size=17)
    caption(d, 110, 295, 'a', med)
    # (b) the sinusoidal road seen in perspective, with the axes at O
    road = lambda dy: 'M215,{:.0f} C290,{:.0f} 300,{:.0f} 350,{:.0f} S450,{:.0f} 480,{:.0f} S560,{:.0f} 630,{:.0f}'
    d.raw('<path d="M215,70 C270,55 290,95 330,125 C370,155 400,110 450,115 C500,120 510,170 545,190 C570,205 600,195 630,190" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.raw('<path d="M215,95 C255,85 280,135 320,160 C360,182 400,145 440,150 C480,155 500,215 540,235 C565,248 595,245 620,243" fill="none" stroke="#111" stroke-width="1.6"/>')
    ox, oy = 330, 145
    for (x2, y2, lab) in ((360, 55, 'z'), (440, 100, 'y'), (450, 210, 'x')):
        d.line(ox, oy, x2, y2, 1.3, '6 4'); d.arrowhead(x2, y2, math.degrees(math.atan2(y2 - oy, x2 - ox)), 9)
        d.text(x2 + 6, y2 + (0 if lab != 'x' else 14), it(lab), size=17, anchor='start')
    d.text(ox - 8, oy + 14, it('O'), size=17, anchor='end')
    d.arrow(380, 70, 392, 38, 1.4, 9); d.text(398, 44, it('B'), size=18, anchor='start')
    # small car on the road
    cx, cy = 520, 190
    d.poly([(cx - 14, cy + 6), (cx - 4, cy - 14), (cx + 14, cy - 10), (cx + 18, cy + 8), (cx + 2, cy + 14)], close=True, w=1.4, fill='white')
    d.circle(cx - 12, cy + 12, 5, sw=1.2); d.circle(cx + 12, cy + 16, 5, sw=1.2)
    d.raw(f'<path d="M{cx+50},{cy-10} C{cx+40},{cy+10} {cx+30},{cy+16} {cx+18},{cy+14}" fill="none" stroke="#111" stroke-width="1.2"/>'); d.text(cx + 54, cy - 12, it('Q'), size=17, anchor='start')
    d.raw(f'<path d="M{cx+8},{cy+66} C{cx+6},{cy+46} {cx+10},{cy+30} {cx+12},{cy+22}" fill="none" stroke="#111" stroke-width="1.2"/>'); d.text(cx + 6, cy + 84, it('P'), size=17)
    # axes inset, top right
    ix, iy = 560, 50
    for (x2, y2, lab) in ((570, 10, 'z'), (610, 30, 'y'), (615, 70, 'x')):
        d.arrow(ix, iy, x2, y2, 1.3, 8); d.text(x2 + 4, y2 + 6, it(lab), size=16, anchor='start')
    d.text(ix - 6, iy + 10, it('O'), size=15, anchor='end')
    caption(d, 470, 295, 'b', med)
    save(med, 49, 'diagram', d)
    A = 30
    for k in range(1, 6):
        d = D(240, 170); ox, oy = 25, 100 if k in (1, 2) else 140; P = 55
        top = 15; d.arrow(ox, 165 if k in (1, 2) else 150, ox, top, 1.5, 10); d.arrow(ox, oy, 225, oy, 1.5, 10)
        d.text(ox + 4, 14, it('e'), size=17, anchor='start'); d.text(ox - 6, oy + 6, '0', size=15, anchor='end'); d.text(228, oy + 6, it('t'), size=17, anchor='start')
        c = {2: 22, 3: -35, 4: 0, 5: -35}.get(k, 0)
        def f(t):
            u = (t - ox) / P * math.pi
            if k == 1: return oy - A * math.sin(u * 0.5 * 2 / 2 * 2 / 2 * 2)
            if k == 2: return oy + c + A * abs(math.sin(u))
            if k in (3, 4): return oy + c - A * abs(math.sin(u))
            return oy + c - A * (1 - abs(math.sin(u)))
        if k == 1:
            curve(d, lambda x: oy - A * math.sin((x - ox) / (2 * P) * 2 * math.pi), ox, ox + 2.75 * P)
            curve(d, lambda x: oy - A * math.sin((x - ox) / (2 * P) * 2 * math.pi), ox + 2.75 * P, ox + 3.1 * P, n=8, dash='4 3')
        else:
            curve(d, f, ox, ox + 3 * P, n=150); curve(d, f, ox + 3 * P, ox + 3.35 * P, n=10, dash='4 3')
            if k != 4: d.line(ox, oy + c, 215, oy + c, 1.1, '5 4')
        save(med, 49, f'option-{k}', d)

@reg(50)
def q50(med):
    d = D(620, 256)
    d.raw('<rect x="20" y="15" width="300" height="150" rx="22" fill="none" stroke="#111" stroke-width="1.6"/>')
    xs = (70, 140, 210, 280); y1, y2, yo = 25, 140, 60
    for i, x in enumerate(xs):
        lab = 'ABCD'[i]
        if i == 0: d.line(x, y1, x, y2, 2.4)
        else: d.line(x, y1, x, yo - 6, 2.4); d.line(x, yo + 6, x, y2, 2.4)
        d.text(x + 5, y1 + 14, it(lab), size=17, anchor='start')
        d.raw(f'<path d="M{x},{y2} Q{x},{y2+12} {x-8},{y2+12} V200" fill="none" stroke="#111" stroke-width="1.5"/>')
        if i == 0: ground(d, x - 8, 200)
        else: d.dot(x - 8, 200, 3); d.text(x - 8, 222, it('V') + sub(lab), size=16)
    d.line(70, yo, 280, yo, 1.2, '5 4'); d.dot(70, yo, 3); d.text(76, yo + 18, it('O'), size=16, anchor='start')
    caption(d, 170, 248, 'a', med)
    ox, oy = 390, 100
    d.arrow(ox, 180, ox, 20, 1.5, 10); d.arrow(ox - 10, oy, 600, oy, 1.5, 10)
    d.text(ox - 6, 26, it('v'), size=17, anchor='end'); d.text(ox - 6, oy + 18, '0', size=15, anchor='end'); d.text(604, oy + 6, it('t'), size=17, anchor='start')
    d.poly([(ox, oy), (ox + 40, oy - 45), (ox + 115, oy - 25), (ox + 128, oy + 25), (ox + 175, oy + 48), (ox + 205, oy)], w=1.8)
    caption(d, 490, 210, 'b', med)
    save(med, 50, 'diagram', d)

if __name__ == '__main__':
    med = sys.argv[1]; qs = [int(q) for q in sys.argv[2:]] or sorted(R)
    for q in qs: R[q](med)
