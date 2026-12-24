"""Generator for the 2016 Paper I pictures, read by hand (ADR-0039).

The questions are in content/papers/2016.json; each function here draws one question's
diagram and picture options, measured against the scan, under ../2016/<medium>/qNN/.
Question 34 was voided by the official key ("All") and is not drawn.
Run:  python3 -I tools/draw_2016.py ta 10 12
"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from svglib import *
from shape import outline_native
from draw_2026 import ntext, FAM, ground
from draw_2025 import gaxes, curve, dim, charge
from draw_2024 import hatch_ground, or_gate, and_gate
from draw_2023 import truth_table
from draw_2022 import res_lab, mid_head
from draw_2019 import mixed, water
from draw_2018 import vres, hres, xor_gate
from draw_2017 import transistor, diode, cell_lab, cell_v

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '2016')
R = {}
WORDS = {
    'fig': {'ta': 'உரு', 'si': 'රූපය'},
}
def W(k, med): return WORDS[k][med]
def save(med, q, name, d):
    p = f'{OUT}/{med}/q{q:02d}'; os.makedirs(p, exist_ok=True)
    open(f'{p}/{name}.svg', 'w').write(outline_native(d.svg()))
def reg(q):
    def f(fn): R[q] = fn; return fn
    return f
def opt_lab(d, x, y, k, size=17): d.text(x, y, f'({k})', size=size)
def lab_arrow(d, x1, y1, x2, y2, size=8):
    """Thin leader from a label at (x1, y1) to a point (x2, y2) with a small head."""
    d.arrow(x1, y1, x2, y2, 1.1, size)

@reg(7)
def q7(med):
    d = D(330, 190); L, T, B, Rx, J = 22, 40, 172, 305, 245
    d.line(L, T, 80, T, 1.6); d.meter(95, T, it('A'))
    d.line(110, T, J, T, 1.6); hres(d, 150, 230, T, None, length=30); d.text(190, T - 14, '20 Ω', size=17)
    d.line(J, T, Rx, T, 1.6); d.line(Rx, T, Rx, 100, 1.6); d.meter(Rx, 115, it('V')); d.line(Rx, 130, Rx, B, 1.6)
    vres(d, J, T, B, None); d.text(J - 12, 112, '1 kΩ', size=17, anchor='end')
    d.line(L, B, Rx, B, 1.6); d.line(L, T, L, 118, 1.6); d.line(L, 132, L, B, 1.6)
    d.cell(L, 125, horizontal=False, long=30, short=14)
    d.arrowhead(58, T, 0, 10); d.text(44, T + 26, it('I'), size=18)
    save(med, 7, 'diagram', d)

@reg(10)
def q10(med):
    d = D(640, 150)
    truth_table_2(d, 14, 20)
    # P: NOT gate
    y = 55; d.line(170, y, 200, y, 1.6); d.dot(170, y, 3); d.text(162, y + 6, it('A'), size=18, anchor='end')
    d.poly([(200, y - 24), (200, y + 24), (240, y)], close=True, w=1.8, fill='white'); d.circle(245, y, 5, sw=1.6)
    d.line(250, y, 275, y, 1.6); d.dot(275, y, 3); d.text(282, y + 6, it('F'), size=18, anchor='start')
    d.text(222, 120, '(P)', size=17)
    # Q: AND gate, one input at +5 V
    x = 390; d.line(x - 28, y - 14, x, y - 14, 1.6); d.dot(x - 28, y - 14, 3); d.text(x - 34, y - 9, it('A'), size=18, anchor='end')
    d.line(x - 28, y + 14, x, y + 14, 1.6); d.dot(x - 28, y + 14, 3); d.text(x - 8, y + 44, '+5 V', size=16, anchor='end')
    o = and_gate(d, x, y, w=46, h=52); d.line(o[0], y, o[0] + 26, y, 1.6); d.dot(o[0] + 26, y, 3); d.text(o[0] + 33, y + 6, it('F'), size=18, anchor='start')
    d.text(x + 22, 120, '(Q)', size=17)
    # R: XOR gate, one input at +5 V
    x = 545; d.line(x - 28, y - 14, x + 6, y - 14, 1.6); d.dot(x - 28, y - 14, 3); d.text(x - 34, y - 9, it('A'), size=18, anchor='end')
    d.line(x - 28, y + 14, x + 6, y + 14, 1.6); d.dot(x - 28, y + 14, 3); d.text(x - 8, y + 44, '+5 V', size=16, anchor='end')
    o = xor_gate(d, x, y, w=48, h=50); d.line(o[0], y, o[0] + 22, y, 1.6); d.dot(o[0] + 22, y, 3); d.text(o[0] + 28, y + 6, it('F'), size=18, anchor='start')
    d.text(x + 24, 120, '(R)', size=17)
    save(med, 10, 'diagram', d)

def truth_table_2(d, x0, y0, c=36, r=30):
    rows = (('A', 'F'), ('0', '1'), ('1', '0'))
    d.rect(x0, y0, 2 * c, 3 * r, sw=1.6)
    for i in (1, 2): d.line(x0, y0 + i * r, x0 + 2 * c, y0 + i * r, 1.2)
    d.line(x0 + c, y0, x0 + c, y0 + 3 * r, 1.2)
    for i, row in enumerate(rows):
        for j, t in enumerate(row): d.text(x0 + j * c + c / 2, y0 + i * r + 22, it(t) if i == 0 else t, size=19)

@reg(11)
def q11(med):
    d = D(390, 190); top, bot, y = 14, 168, 92
    def ends(xc):
        d.line(xc, top + 4, xc, y - 22, 1.6); d.dot(xc, top + 4, 3.2)
        d.line(xc, y + 22, xc, bot, 1.6); d.dot(xc, bot, 3.2); d.text(xc - 10, bot + 4, '−', size=18, anchor='end')
    # (A) npn, emitter arrow out
    bx = 40; c, e = transistor(d, bx, y); d.line(c[0], c[1], c[0], c[1], 1); ends(c[0])
    d.line(8, y, bx, y, 1.6); d.dot(8, y, 3.2); d.text(10, y - 12, '+', size=18)
    # (B) pnp: arrow into the base on the emitter
    bx = 170; d.line(bx, y - 15, bx, y + 15, 2.4); d.line(bx, y - 7, bx + 22, y - 22, 1.6); d.line(bx, y + 7, bx + 22, y + 22, 1.6)
    d.arrowhead(bx + 4, y + 9, math.degrees(math.atan2(-15, -22)), 9); ends(bx + 22)
    d.line(138, y, bx, y, 1.6); d.dot(138, y, 3.2); d.text(140, y - 12, '+', size=18)
    # (C) n-channel JFET, gate arrow pointing in
    bx = 320; d.line(bx, y - 26, bx, y + 26, 2.4); d.line(bx, y - 18, bx + 30, y - 18, 1.6); d.line(bx, y + 18, bx + 30, y + 18, 1.6)
    d.line(bx + 30, top + 4, bx + 30, y - 18, 1.6); d.dot(bx + 30, top + 4, 3.2)
    d.line(bx + 30, y + 18, bx + 30, bot, 1.6); d.dot(bx + 30, bot, 3.2); d.text(bx + 20, bot + 4, '−', size=18, anchor='end')
    d.line(268, y, bx, y, 1.6); d.arrowhead(bx - 1, y, 0, 9); d.dot(268, y, 3.2); d.text(270, y - 12, '+', size=18)
    for x, k in ((60, 'A'), (190, 'B'), (335, 'C')): d.text(x, bot + 22 if False else 188, f'({k})', size=16)
    d.h = 196
    save(med, 11, 'diagram', d)

@reg(14)
def q14(med):
    d = D(360, 220); wy = 132
    d.rect(4, 4, 352, 212, sw=1.4)
    water(d, 6, wy, 348, 208 - wy, 'c14', dash=(8, 9), gap=12)
    d.line(6, wy, 354, wy, 1.0, '7 6')
    def leaf(x0, y0, x1, y1, bulge):
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2; L = math.hypot(x1 - x0, y1 - y0)
        nx, ny = -(y1 - y0) / L, (x1 - x0) / L
        p1 = (mx + nx * bulge, my + ny * bulge); p2 = (mx - nx * bulge * 0.35, my - ny * bulge * 0.35)
        d.raw(f'<path d="M{x0},{y0} Q{p1[0]:.1f},{p1[1]:.1f} {x1},{y1} Q{p2[0]:.1f},{p2[1]:.1f} {x0},{y0} Z" fill="white" stroke="#111" stroke-width="1.5"/>')
    for x in range(150, 182, 5): d.line(x, 132, x + (x - 165) * 0.3, 104, 1.0)
    for (x0, y0, x1, y1, b) in ((150, 108, 62, 34, 52), (160, 104, 150, 16, 54), (172, 104, 214, 12, 54),
                                (180, 108, 262, 44, 50), (176, 112, 220, 58, 44), (186, 118, 296, 100, 54)):
        leaf(x0, y0, x1, y1, b)
    for x in range(264, 282, 4): d.line(x, 130, x + (x - 272) * 0.3, 112, 1.0)
    for (x0, y0, x1, y1, b) in ((264, 112, 236, 50, 32), (272, 110, 290, 40, 34), (278, 114, 326, 84, 32), (280, 120, 338, 118, 30)):
        leaf(x0, y0, x1, y1, b)
    d.raw('<ellipse cx="165" cy="140" rx="24" ry="14" fill="white" stroke="#111" stroke-width="1.4"/>')
    d.raw('<ellipse cx="272" cy="134" rx="14" ry="9" fill="white" stroke="#111" stroke-width="1.3"/>')
    import random; rnd = random.Random(14)
    for cx, n, spread, depth in ((165, 14, 80, 64), (272, 8, 50, 52)):
        for i in range(n):
            x0 = cx - 18 + 36 * i / (n - 1); x1 = cx - spread / 2 + spread * i / (n - 1) + rnd.uniform(-6, 6)
            y1 = 146 + depth * rnd.uniform(0.6, 1.0)
            d.raw(f'<path d="M{x0:.1f},148 Q{(x0+x1)/2+rnd.uniform(-8,8):.1f},{(148+y1)/2:.1f} {x1:.1f},{y1:.1f}" fill="none" stroke="#111" stroke-width="1.0"/>')
    save(med, 14, 'diagram', d)

@reg(15)
def q15(med):
    # vectors (dx, dy, start offset) measured on the scan; y grows downwards
    sets = {1: [(0, -1, 0, -6), (-1, 0, -6, 0), (-0.7, 0.7, 0, 8), (0, 1, 0, 8)],
            2: [(0, -1, 0, -10), (0, 1, 0, 10), (0, 1, 14, 10), (1, 0, 14, 0)],
            3: [(-0.8, -0.62, 0, 0), (-0.18, -0.98, 0, 0), (0.62, -0.78, 12, 0), (1, 0, 14, 0)],
            4: [(0, -1, 0, -10), (0, 1, 0, 10), (0, 1, 14, 10), (0.8, 0.6, 18, 12)],
            5: [(-0.78, 0.62, 0, 0), (0, 1, 0, 8), (0.86, 0.5, 8, 8), (1, 0, 8, -10)]}
    for k, vs in sets.items():
        d = D(170, 170); cx, cy, L = 85, 80, 62
        for dx, dy, ox, oy in vs:
            x1, y1 = cx + ox, cy + oy; d.arrow(x1, y1, x1 + dx * L, y1 + dy * L, 1.5, 11)
        save(med, 15, f'option-{k}', d)

@reg(16)
def q16(med):
    d = D(230, 200); ox, oy = 34, 168
    d.arrow(ox, oy, ox, 12, 1.6, 10); d.arrow(ox, oy, 214, oy, 1.6, 10)
    d.text(ox - 6, 22, it('d'), size=18, anchor='end'); d.text(214, oy + 6, it('t'), size=18, anchor='start')
    d.text(ox + 4, oy + 22, '(0, 0)', size=15); t0 = 176
    d.line(t0, 34, t0, oy, 1.2, '5 4'); d.text(t0, oy + 22, it('t') + sub('0'), size=17)
    d.line(ox, oy, t0, 34, 1.7); d.line(ox, 108, t0, 74, 1.7)
    d.text(t0 + 6, 34, it('A'), size=18, anchor='start'); d.text(t0 + 6, 76, it('B'), size=18, anchor='start')
    save(med, 16, 'diagram', d)

@reg(19)
def q19(med):
    specs = {1: [((0, 0), (1, 0.70), 'Al', 0.55, 'up'), ((0, 0), (1, 0.40), 'Cu', 0.8, 'down')],
             2: [((0, 0), (0.62, 0.92), 'Cu', 0.6, 'up'), ((0, 0), (1, 0.66), 'Al', 0.75, 'down')],
             3: [((0, 0), (1, 0.62), None, 0, '')],
             4: [((0, 0.36), (1, 0.66), 'Al', 0.75, 'down'), ((0, 0.22), (0.8, 0.84), 'Cu', 0.6, 'up')],
             5: [((0, 0.42), (1, 0.84), 'Cu', 0.4, 'up'), ((0, 0.22), (1, 0.44), 'Al', 0.6, 'down')]}
    for k, lines in specs.items():
        d = D(200, 190); ox, oy, w, h = 34, 156, 140, 130
        d.arrow(ox, oy, ox, oy - h - 10, 1.6, 10); d.arrow(ox, oy, ox + w + 16, oy, 1.6, 10)
        d.text(ox - 4, oy - h - 2, it('l') + sub('Al'), size=16, anchor='end'); d.text(ox - 4, oy - h + 18, it('l') + sub('Cu'), size=16, anchor='end')
        d.text(ox + w + 18, oy + 6, it('θ'), size=18, anchor='start'); d.text(ox - 2, oy + 22, '(0, 0)', size=15)
        P = lambda u, v: (ox + u * w, oy - v * h)
        for (a, b, lab, f, side) in lines:
            d.line(*P(*a), *P(*b), 1.7)
            if lab:
                px, py = P(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)
                lx, ly = (px - 22, py - 30) if side == 'up' else (px + 18, py + 32)
                lab_arrow(d, lx + (6 if side == 'up' else -2), ly + (4 if side == 'up' else -16), px, py)
                d.text(lx, ly, lab, size=17, anchor='middle')
        if k == 3:
            px, py = P(0.6, 0.372); lab_arrow(d, px - 12, py + 26, px - 2, py + 4); d.text(px - 16, py + 44, 'Al', size=17)
            px, py = P(0.8, 0.496); lab_arrow(d, px + 14, py + 24, px + 2, py + 4); d.text(px + 20, py + 42, 'Cu', size=17)
        save(med, 19, f'option-{k}', d)

@reg(21)
def q21(med):
    d = D(170, 170); x, y, s, k = 14, 44, 112, 30
    d.poly([(x, y), (x + k, y - k), (x + s + k, y - k), (x + s + k, y + s - k), (x + s, y + s)], w=1.6, fill='white', close=True)
    d.rect(x, y, s, s, sw=1.6, fill='white'); d.line(x + s, y, x + s + k, y - k, 1.6)
    cx, cy, r = x + s / 2, y + s / 2, 20
    d.raw(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#555" stroke="#111" stroke-width="1.6"/>')
    save(med, 21, 'diagram', d)

@reg(22)
def q22(med):
    d = D(200, 200); ox, oy = 30, 172
    d.arrow(ox, oy, ox, 14, 1.6, 10); d.arrow(ox, oy, 188, oy, 1.6, 10)
    d.text(ox - 6, 24, it('P'), size=18, anchor='end'); d.text(188, oy + 22, it('V'), size=18, anchor='end')
    d.text(ox - 8, oy + 4, '0', size=16, anchor='end'); d.text(ox, oy + 20, '0', size=16)
    xa, xb, yt, yb = 74, 144, 52, 140
    d.rect(xa, yt, xb - xa, yb - yt, sw=1.6)
    mid_head(d, xa, yb, xa, yt, 0.55); mid_head(d, xb, yb, xb, yt, 0.55)
    mid_head(d, xa, yt, xb, yt, 0.6); mid_head(d, xa, yb, xb, yb, 0.6)
    d.text(xa - 8, yt + 2, it('c'), size=18, anchor='end'); d.text(xb + 6, yt + 2, it('b'), size=18, anchor='start')
    d.text(xa - 8, yb + 2, it('a'), size=18, anchor='end'); d.text(xb + 6, yb + 4, it('d'), size=18, anchor='start')
    save(med, 22, 'diagram', d)

def cap_x(d, x, y, gap=7, h=26):
    """Capacitor on a horizontal wire at x (plates vertical)."""
    d.raw(f'<rect x="{x-gap/2}" y="{y-3}" width="{gap}" height="6" fill="white"/>')
    d.line(x - gap / 2, y - h / 2, x - gap / 2, y + h / 2, 2.0); d.line(x + gap / 2, y - h / 2, x + gap / 2, y + h / 2, 2.0)
def cap_y(d, x, y, gap=7, w=26):
    d.raw(f'<rect x="{x-3}" y="{y-gap/2}" width="6" height="{gap}" fill="white"/>')
    d.line(x - w / 2, y - gap / 2, x + w / 2, y - gap / 2, 2.0); d.line(x - w / 2, y + gap / 2, x + w / 2, y + gap / 2, 2.0)

@reg(24)
def q24(med):
    d = D(300, 250); L, Rr, J, t, m, b = 50, 250, 150, 70, 150, 222
    d.line(L, t, Rr, t, 1.6); d.line(L, m, Rr, m, 1.6); d.line(L, t, L, m, 1.6); d.line(Rr, t, Rr, m, 1.6)
    d.line(J, t, J, m, 1.6)
    cap_x(d, 95, t); cap_x(d, 205, t); cap_y(d, J, 112); cap_x(d, 95, m); cap_x(d, 205, m)
    d.line(L, 110, 32, 110, 1.6); d.line(32, 110, 32, b, 1.6); d.line(Rr, 110, 268, 110, 1.6); d.line(268, 110, 268, b, 1.6)
    d.line(32, b, 268, b, 1.6); d.cell(J, b, long=30, short=15); d.text(J + 14, b + 22, it('V'), size=17)
    for (x, y, a) in ((85, t - 18, 'end'), (216, t - 18, 'start'), (J + 18, 134, 'start'), (95, m + 30, 'middle'), (205, m + 30, 'middle')):
        d.text(x, y, it('C'), size=17, anchor=a)
    d.raw(f'<path d="M95,{t} C95,6 205,6 205,{t} C205,98 182,112 {J},112 C118,112 95,98 95,{t} Z" fill="none" stroke="#111" stroke-width="1.3" stroke-dasharray="6 5"/>')
    d.arrow(16, 96, 104, 96, 1.2, 9); d.text(12, 102, it('S'), size=18, anchor='end')
    d.w = 300
    save(med, 24, 'diagram', d)

@reg(25)
def q25(med):
    d = D(270, 170); x1, x2, xt, t, b = 80, 190, 250, 20, 150
    d.line(x1, t, xt, t, 1.6); d.line(x1, b, xt, b, 1.6); d.circle(xt, t, 4, sw=1.4); d.circle(xt, b, 4, sw=1.4)
    for x, lab, side in ((x1, ('3.2 V', '0.5 Ω'), -1), (x2, ('3 V', '0.5 Ω'), 1)):
        d.line(x, t, x, b, 1.6); cell_v(d, x, 86)
        a = 'end' if side < 0 else 'start'
        d.text(x + side * 18, 84, lab[0], size=16, anchor=a); d.text(x + side * 18, 104, lab[1], size=16, anchor=a)
    save(med, 25, 'diagram', d)

@reg(27)
def q27(med):
    d = D(300, 180)
    labs = [(98, 40), (220, 40), (114, 114), (194, 90), (150, 38)]
    for y in range(14, 176, 18):
        for x in range(14, 296, 18):
            if all(math.hypot(x - lx, y - ly) > 13 for lx, ly in labs): d.text(x, y + 5, '×', size=13)
    O = (150, 54); A = (16, 54); B = (286, 54); C = (62, 162); Dp = (238, 162)
    d.line(*A, *B, 2.2); d.line(*C, *O, 2.2); d.line(*O, *Dp, 2.2)
    mid_head(d, *A, *O, 0.6, 13); mid_head(d, *O, *B, 0.5, 13); mid_head(d, *C, *O, 0.45, 13); mid_head(d, *O, *Dp, 0.55, 13)
    for (x, y, t, a) in ((10, 60, 'A', 'end'), (290, 60, 'B', 'start'), (150, 44, 'O', 'middle'), (56, 176, 'C', 'end'), (244, 176, 'D', 'start'),
                         (98, 46, 'I', 'middle'), (220, 46, 'I', 'middle'), (110, 120, 'I', 'start'), (190, 96, 'I', 'start')):
        d.raw(f'<rect x="{x-(15 if a=="end" else 0 if a=="start" else 8)}" y="{y-16}" width="16" height="21" fill="white"/>')
        d.text(x, y, it(t), size=18, anchor=a)
    d.raw('<rect x="0" y="0" width="1" height="1" fill="white"/>')
    save(med, 27, 'diagram', d)

def gnd_at(d, x, y):
    d.line(x, y, x, y + 14, 1.4); d.line(x - 9, y + 14, x + 9, y + 14, 1.5); d.line(x - 6, y + 18, x + 6, y + 18, 1.3); d.line(x - 3, y + 22, x + 3, y + 22, 1.2)
def diode_v(d, x, y, down=True, s=9):
    d.raw(f'<rect x="{x-s}" y="{y-s}" width="{2*s}" height="{2*s}" fill="white"/>')
    if down: d.poly([(x - s, y - s), (x + s, y - s), (x, y + s * 0.8)], close=True, w=1.4, fill='white'); d.line(x - s, y + s * 0.8, x + s, y + s * 0.8, 1.8)
    else: d.poly([(x - s, y + s), (x + s, y + s), (x, y - s * 0.8)], close=True, w=1.4, fill='white'); d.line(x - s, y - s * 0.8, x + s, y - s * 0.8, 1.8)

@reg(28)
def q28(med):
    d = D(660, 300)
    def frame(x0, y0, k):
        ya, yb = y0, y0 + 62
        for yy, lab in ((ya, 'A'), (yb, 'B')):
            d.circle(x0, yy, 3, sw=1.3); d.circle(x0 + 230, yy, 3, sw=1.3); d.text(x0 - 6, yy + 6, it(lab), size=17, anchor='end')
        d.line(x0 + 3, yb, x0 + 227, yb, 1.5); gnd_at(d, x0 + 170, yb); d.text(x0 + 110, yb + 30, f'({k})', size=16)
        return ya, yb
    ya, yb = frame(30, 24, 'P'); d.line(33, ya, 257, ya, 1.5); diode(d, 90, ya, True); diode(d, 190, ya, False)
    ya, yb = frame(320, 24, 'Q'); d.line(323, ya, 547, ya, 1.5); diode(d, 380, ya, True); diode(d, 480, ya, True)
    ya, yb = frame(30, 170, 'R'); d.line(33, ya, 110, ya, 1.5); d.line(170, ya, 257, ya, 1.5)
    d.line(110, ya, 170, ya, 1.5); d.line(110, ya, 110, ya + 22, 1.5); d.line(170, ya, 170, ya + 22, 1.5); d.line(110, ya + 22, 170, ya + 22, 1.5)
    diode(d, 140, ya, True); diode(d, 140, ya + 22, False); d.dot(110, ya, 2.6); d.dot(170, ya, 2.6)
    ya, yb = frame(320, 170, 'S'); d.line(323, ya, 547, ya, 1.5)
    for x, dn in ((380, True), (480, False)): d.line(x, ya, x, yb, 1.5); diode_v(d, x, (ya + yb) / 2, dn)
    # waveform (a)
    ox, oy = 585, 110; d.arrow(ox, 260, ox, 14, 1.5, 9); d.arrow(ox, oy, 656, oy, 1.5, 9)
    d.text(ox - 6, 24, it('v'), size=17, anchor='end'); d.text(ox - 6, oy + 6, '0', size=16, anchor='end'); d.text(656, oy + 24, it('t'), size=17, anchor='end')
    curve(d, lambda x: oy - 70 * math.sin((x - ox) / 60 * 2 * math.pi), ox, ox + 66, w=1.6)
    d.text(ox + 30, 284, '(a)', size=16)
    save(med, 28, 'diagram', d)

def person(d, x, yb, h=74):
    """Simple standing child, feet at (x, yb)."""
    hr = h * 0.08; hy = yb - h + hr
    d.circle(x, hy, hr, sw=1.4)
    d.raw(f'<path d="M{x-8},{hy+hr+3} L{x+8},{hy+hr+3} L{x+7},{yb-h*0.42} L{x-7},{yb-h*0.42} Z" fill="white" stroke="#111" stroke-width="1.4"/>')
    d.line(x - 9, hy + hr + 4, x - 11, yb - h * 0.4, 1.4); d.line(x + 9, hy + hr + 4, x + 11, yb - h * 0.4, 1.4)
    d.line(x - 4, yb - h * 0.42, x - 3, yb, 1.6); d.line(x + 4, yb - h * 0.42, x + 3, yb, 1.6)

@reg(29)
def q29(med):
    d = D(380, 150); y = 96
    d.rect(10, y, 360, 6, sw=1.4, fill='white')
    person(d, 110, y); person(d, 270, y)
    d.poly([(178, 126), (190, y + 7), (202, 126)], w=1.8); d.text(190, y - 8, it('O'), size=18)
    d.text(110, y + 30, it('m') + sub('1'), size=18); d.text(270, y + 30, it('m') + sub('2'), size=18)
    save(med, 29, 'diagram', d)

@reg(30)
def q30(med):
    d = D(420, 230); gy = 200
    hatch_ground(d, 10, 410, gy, step=10, h=8)
    d.raw(f'<path d="M150,{gy} C260,{gy} 330,140 400,30" fill="none" stroke="#111" stroke-width="1.8"/>')
    r = 32; cx = 70; d.circle(cx, gy - r, r, sw=1.6); d.line(cx, gy - r, cx + 26, gy - r - 18, 1.3); d.text(cx + 18, gy - r - 20, it('r'), size=16)
    d.arrow(cx, gy - r, cx + 46, gy - r, 1.4, 10); d.text(cx + 40, gy - r + 22, it('v'), size=17)
    d.raw(f'<path d="M{cx-26},{gy-r-38} A44,44 0 0 1 {cx+36},{gy-r-30}" fill="none" stroke="#111" stroke-width="1.3"/>'); d.arrowhead(cx + 38, gy - r - 27, 50, 9)
    # disc at its highest point on the curve
    bz = lambda u: ((1-u)**3*150 + 3*(1-u)**2*u*260 + 3*(1-u)*u*u*330 + u**3*400, (1-u)**3*gy + 3*(1-u)**2*u*gy + 3*(1-u)*u*u*140 + u**3*30)
    u = 0.78; (px, py), (qx, qy) = bz(u), bz(u + 0.01); tl = math.hypot(qx - px, qy - py); nx, ny = (qy - py) / tl, -(qx - px) / tl
    if nx > 0: nx, ny = -nx, -ny
    cx2, cy2 = px + nx * r, py + ny * r; d.circle(cx2, cy2, r, sw=1.6); d.dot(cx2, cy2, 2.4)
    d.line(cx2, cy2, 405, cy2, 1.1, '5 4'); d.line(cx + 46, gy - r, 400, gy - r, 1.1, '5 4')
    dim(d, 400, cy2, gy - r); d.text(392, (cy2 + gy - r) / 2 + 6, it('h'), size=18, anchor='end')
    save(med, 30, 'diagram', d)

@reg(33)
def q33(med):
    d = D(360, 200); Q = (80, 170); P = (40, 108); Rr = (330, 22)
    def plank(a, b, t=8, side=1):
        L = math.hypot(b[0] - a[0], b[1] - a[1]); nx, ny = -(b[1] - a[1]) / L * side, (b[0] - a[0]) / L * side
        pts = [a, b, (b[0] + nx * t, b[1] + ny * t), (a[0] + nx * t, a[1] + ny * t)]
        d.poly(pts, close=True, w=1.5, fill='white')
        n = int(L / 9)
        for i in range(1, n):
            u = i / n; x, y = a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u
            d.line(x + nx * t, y + ny * t, x + (b[0] - a[0]) / L * 6, y + (b[1] - a[1]) / L * 6, 1.0)
    plank(Q, P, side=1); plank(Q, Rr, side=1)
    hatch_ground(d, 6, 354, 178, step=10, h=8)
    X = (52, 126); Y = (282, 50); d.line(*X, *Y, 1.6)
    pts = {'A': 0.22, 'B': 0.43, 'C': 0.62, 'D': 0.79, 'E': 0.9}
    for k, u in pts.items():
        x, y = X[0] + (Y[0] - X[0]) * u, X[1] + (Y[1] - X[1]) * u; d.dot(x, y, 2.6); d.text(x, y - 8, it(k), size=17)
    d.text(36, 106, it('P'), size=18, anchor='end'); d.text(44, 140, it('X'), size=18, anchor='end')
    d.text(80, 196, it('Q'), size=18); d.text(338, 26, it('R'), size=18, anchor='start'); d.text(286, 68, it('Y'), size=18, anchor='start')
    # right-angle mark at Q
    u1 = ((P[0] - Q[0]) / 71.6, (P[1] - Q[1]) / 71.6); u2 = ((Rr[0] - Q[0]) / 290, (Rr[1] - Q[1]) / 290)
    a = (Q[0] + u1[0] * 16, Q[1] + u1[1] * 16); b = (Q[0] + u2[0] * 16, Q[1] + u2[1] * 16)
    d.poly([a, (a[0] + u2[0] * 16, a[1] + u2[1] * 16), b], w=1.1)
    save(med, 33, 'diagram', d)

@reg(35)
def q35(med):
    d = D(250, 150)
    d.rect(20, 76, 170, 30, sw=1.6, fill='white'); d.raw('<circle cx="105" cy="58" r="18" fill="#444" stroke="#111" stroke-width="1.4"/>')
    d.arrow(225, 75, 225, 10, 1.5, 10); d.arrow(225, 75, 225, 140, 1.5, 10)
    save(med, 35, 'diagram', d)

@reg(37)
def q37(med):
    d = D(230, 292); A = (110, 18); C = (110, 262); B = (232 - 0, 140)
    B = (110 + 122, 140); d.poly([A, B, C], close=True, w=1.8)
    yi, yo = 96, 184; xr = 110 + (yi - 18); 
    d.line(20, yi, xr, yi, 1.5); d.arrowhead(56, yi, 0, 11)
    d.line(xr, yi, xr, yo, 1.5); d.arrowhead(xr, (yi + yo) / 2 + 6, 90, 11)
    d.line(xr, yo, 20, yo, 1.5); d.arrowhead(40, yo, 180, 11)
    d.text(A[0], A[1] - 4, it('A'), size=18); d.text(C[0], C[1] + 20, it('C'), size=18); d.text(B[0] + 14, B[1] + 6, it('B'), size=18, anchor='start')
    d.raw(f'<path d="M110,48 A30,30 0 0 0 131,39" fill="none" stroke="#111" stroke-width="1.2"/>'); d.text(122, 62, '45°', size=14)
    d.raw(f'<path d="M110,232 A30,30 0 0 1 131,241" fill="none" stroke="#111" stroke-width="1.2"/>'); d.text(122, 228, '45°', size=14)
    s = 10; d.poly([(B[0] - s * 0.707, B[1] - s * 0.707), (B[0] - s * 1.414, B[1]), (B[0] - s * 0.707, B[1] + s * 0.707)], w=1.2)
    d.w = 260
    save(med, 37, 'diagram', d)

@reg(39)
def q39(med):
    d = D(260, 250); A = (130, 70); B = (40, 226); C = (220, 226); P = (130, 22)
    d.poly([A, B, C], close=True, w=1.6); d.line(130, 30, 130, 226, 1.2, '5 4')
    d.dot(*P, 4); d.dot(*B, 4); d.dot(*C, 4)
    d.text(122, 22, '+' + it('q'), size=18, anchor='end'); d.text(140, 26, it('P'), size=18, anchor='start')
    d.text(138, 70, it('A'), size=18, anchor='start')
    d.text(34, 216, '+' + it('q'), size=18, anchor='end'); d.text(40, 246, it('B'), size=18)
    d.text(228, 216, '+' + it('q'), size=18, anchor='start'); d.text(222, 246, it('C'), size=18)
    d.text(76, 150, it('a'), size=17, anchor='end'); d.text(184, 150, it('a'), size=17, anchor='start'); d.text(130, 244, it('a'), size=17)
    d.raw('<path d="M196,226 A24,24 0 0 1 208,205" fill="none" stroke="#111" stroke-width="1.2"/>'); d.text(184, 218, '60°', size=14)
    save(med, 39, 'diagram', d)

@reg(40)
def q40(med):
    d = D(300, 250); L, top, bot = 20, 16, 230; Tp = (190, 16); Lf = (110, 120); Rt = (270, 120); Bt = (190, 214)
    d.line(L, top, 190, top, 1.6); d.line(190, top, 190, 36, 1.6); d.line(L, bot, 190, bot, 1.6); d.line(190, bot, 190, Bt[1], 1.6)
    d.line(L, top, L, 100, 1.6); d.line(L, 116, L, bot, 1.6); d.cell(L, 108, horizontal=False, long=28, short=14)
    d.text(L + 18, 104, '8 V', size=17, anchor='start')
    T = (190, 36)
    res_lab(d, Lf, T, side=-1, lab=it('R'), off=18); res_lab(d, T, Rt, side=-1, lab='6' + it('R'), off=18)
    res_lab(d, Bt, Lf, side=-1, lab=it('R'), off=18); res_lab(d, Rt, Bt, side=-1, lab='2' + it('R'), off=18)
    d.line(Lf[0], Lf[1], Rt[0], Rt[1], 1.6); d.cell(150, 120, long=28, short=14); d.text(150, 150, '2 V', size=17)
    save(med, 40, 'diagram', d)

@reg(41)
def q41(med):
    d = D(420, 190); x0, x1, top, bot = 14, 120, 14, 150
    p1t, p1b, p2t, p2b = 118, 140, 124, 134
    d.raw(f'<path d="M{x0},{top} L{x0},{bot-6} Q{x0},{bot} {x0+6},{bot} L{x1-6},{bot} Q{x1},{bot} {x1},{p1b}" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.line(x1, top, x1, p1t, 1.6)
    d.line(x1, p1t, 240, p1t, 1.6); d.line(x1, p1b, 240, p1b, 1.6)
    d.line(240, p1t, 250, p2t, 1.6); d.line(240, p1b, 250, p2b, 1.6); d.line(250, p2t, 400, p2t, 1.6); d.line(250, p2b, 400, p2b, 1.6)
    water(d, x0 + 1, 30, x1 - x0 - 2, bot - 31, 'c41a', dash=(6, 5), gap=8)
    water(d, x1, p1t + 2, 120, p1b - p1t - 3, 'c41b', dash=(6, 5), gap=7); water(d, 250, p2t + 2, 150, p2b - p2t - 3, 'c41c', dash=(6, 5), gap=6)
    d.arrow(150, 100, 190, 100, 1.3, 9); d.text(196, 104, it('v') + sub('1'), size=17, anchor='start')
    d.arrow(290, 108, 330, 108, 1.3, 9); d.text(336, 112, it('v') + sub('2'), size=17, anchor='start')
    for a, b, k in ((x1, 244, '1'), (248, 400, '2')):
        d.arrow((a + b) / 2, 168, a, 168, 1.2, 8); d.arrow((a + b) / 2, 168, b, 168, 1.2, 8)
        d.text((a + b) / 2, 160, 'Δ' + it('P') + sub(k), size=17)
    save(med, 41, 'diagram', d)

@reg(42)
def q42(med):
    d = D(200, 180); ox, oy = 30, 150
    d.arrow(ox, oy, ox, 12, 1.6, 10); d.arrow(ox, oy, 186, oy, 1.6, 10)
    d.text(ox - 6, 22, it('P'), size=18, anchor='end'); d.text(ox - 8, oy + 4, '0', size=16, anchor='end'); d.text(ox, oy + 20, '0', size=16)
    d.text(182, oy + 16, '1', size=16); d.line(176, oy + 21, 188, oy + 21, 1.1); d.text(182, oy + 38, it('V'), size=16)
    d.line(ox + 20, oy - 20, 150, 40, 1.7)
    d.h = 196
    save(med, 42, 'diagram', d)

@reg(43)
def q43(med):
    d = D(350, 230); t, b, xa, xb, xl, xr = 16, 196, 130, 200, 30, 300
    d.line(xl, t, xa, t, 1.6); d.line(xb, t, xr, t, 1.6); d.line(xl, b, xr, b, 1.6)
    d.line(xl, t, xl, 110, 1.6); d.line(xl, 124, xl, b, 1.6); d.cell(xl, 117, horizontal=False, long=30, short=14); d.text(xl - 2, 98, '4 V', size=17, anchor='end')
    d.line(xr, t, xr, 70, 1.6); d.line(xr, 84, xr, b, 1.6); d.cell(xr, 77, horizontal=False, long=30, short=14); d.text(xr + 20, 84, '6 V', size=17, anchor='start')
    for x, lo in ((xa, "R′"), (xb, 'R')):
        d.resistor(x, t, x, 96, n=6, amp=6, length=36); d.resistor(x, 96, x, b, n=6, amp=6, length=36)
        d.dot(x, 96, 3.4)
    d.text(xa - 12, 62, it('R'), size=18, anchor='end'); d.text(xb + 12, 62, it('R'), size=18, anchor='start')
    d.text(xa - 12, 150, it('R') + '′', size=18, anchor='end'); d.text(xb + 12, 150, it('R'), size=18, anchor='start')
    d.text(xa - 8, 102, it('A'), size=18, anchor='end'); d.text(xb + 8, 102, it('B'), size=18, anchor='start')
    d.arrow(xa - 18, 168, xa + 20, 124, 1.4, 10)
    gx = (xa + xb) / 2; d.line(gx, b, gx, b + 14, 1.6); ground(d, gx, b + 14)
    d.h = 222
    save(med, 43, 'diagram', d)
    fs = {1: (lambda x: 4 * x / (1 + x) - 3, 1, (-4, 2)), 2: (lambda x: 3 - 4 * x / (1 + x), -1, (-2, 4)),
          3: (lambda x: 4 * x / (1 + x), 4, (-1, 5)), 4: (lambda x: 1 - 4 * math.exp(-x / 1.45), 1, (-4, 2)),
          5: (lambda x: 5 * x / (x + 2) - 3, 2, (-3, 4))}
    for k, (f, asym, (lo, hi)) in fs.items():
        u, v = 17, 22; W_ = 15 * u
        d = D(340, 74 + (hi - lo) * v); ox = 56; oy = 36 + hi * v
        d.arrow(ox, 36 + (hi - lo) * v + 6, ox, 10, 1.5, 9); d.arrow(ox, oy, ox + W_ + 16, oy, 1.5, 9)
        d.text(ox - 6, 18, it('V') + sub(it('AB')), size=15, anchor='end')
        for j in range(lo, hi + 1):
            y = oy - j * v; d.line(ox - 4, y, ox, y, 1.2)
            if j: d.text(ox - 7, y + 5, ('−' if j < 0 else '') + str(abs(j)), size=14, anchor='end')
        d.text(ox - 6, oy + 5, '(0, 0)', size=13, anchor='end')
        for i in range(1, 16):
            x = ox + i * u; d.line(x, oy - 3, x, oy + 3, 1.0)
            if i % 3 == 0 and i < 15: d.text(x, oy + (-8 if k == 2 else 18), f'{i}' + it('R') if i > 3 else '3' + it('R'), size=14)
        d.text(ox + W_ + 16, oy + (-8 if k == 2 else 18), it('R') + '′', size=15, anchor='end')
        d.line(ox, oy - asym * v, ox + W_, oy - asym * v, 1.1, '6 5')
        curve(d, lambda x: oy - f((x - ox) / u) * v, ox, ox + W_ - 4, n=120, w=1.6)
        save(med, 43, f'option-{k}', d)

@reg(44)
def q44(med):
    d = D(420, 220)
    def rooms(x0, labs):
        d.poly([(x0, 10), (x0 + 96, 10), (x0 + 96, 112), (x0 + 186, 112), (x0 + 186, 186), (x0 + 96, 186), (x0 + 96, 204), (x0, 204)], close=True, w=1.6)
        d.text(x0 + 6, 28, it('A'), size=17, anchor='start'); d.text(x0 + 6, 132, it('B'), size=17, anchor='start'); d.text(x0 + 178, 132, it('C'), size=17, anchor='end')
    rooms(10, True)
    d.line(10, 112, 106, 112, 1.6); d.line(106, 112, 106, 186, 1.6)
    d.text(20, 66, it('V') + sub(it('A')), size=16, anchor='start'); d.text(62, 66, it('S') + sub(it('A')), size=16, anchor='start')
    d.text(20, 170, it('V') + sub(it('B')), size=16, anchor='start'); d.text(62, 170, it('S') + sub(it('B')), size=16, anchor='start')
    d.text(120, 170, it('V') + sub(it('C')), size=16, anchor='start'); d.text(158, 170, it('S') + sub(it('C')), size=16, anchor='start')
    d.text(105, 218, '(a)', size=16)
    x0 = 224; rooms(x0, True)
    d.line(x0, 112, x0 + 72, 112, 1.6); d.line(x0 + 72, 112, x0 + 72, 92, 2.6)
    d.line(x0 + 96, 150, x0 + 96, 186, 1.6); d.line(x0 + 96, 150, x0 + 116, 150, 2.6)
    d.text(x0 + 95, 218, '(b)', size=16)
    d.h = 224
    save(med, 44, 'diagram', d)

@reg(46)
def q46(med):
    d = D(270, 210); gy = 180
    hatch_ground(d, 10, 120, gy, step=9, h=8); d.rect(40, 146, 60, 34, sw=1.6, fill='white')
    dim(d, 28, 146, gy); d.text(20, 168, it('L'), size=17, anchor='end')
    d.raw('<path d="M110,118 Q86,118 82,142" fill="none" stroke="#111" stroke-width="1.1"/>'); d.arrowhead(82, 144, 100, 8); d.text(116, 122, it('A'), size=17, anchor='start')
    hatch_ground(d, 150, 262, gy, step=9, h=8)
    for i in range(4): d.rect(176, gy - 40 * (i + 1), 60, 40, sw=1.6, fill='white')
    d.text(70, 204, '(a)', size=16); d.text(206, 204, '(b)', size=16)
    save(med, 46, 'diagram', d)

def frac(d, x, y, num, den, size=13):
    d.text(x, y - 3, num, size=size); d.line(x - size * 0.55, y, x + size * 0.55, y, 0.9); d.text(x, y + size - 1, den, size=size)

@reg(47)
def q47(med):
    d = D(300, 130); gy = 100
    hatch_ground(d, 70, 290, gy, step=9, h=8); d.rect(100, 30, 90, 70, sw=1.6, fill='white'); d.rect(190, 30, 90, 70, sw=1.6, fill='white')
    d.text(145, 72, '2' + it('m'), size=18); d.text(235, 72, it('m'), size=18)
    d.arrow(30, 62, 100, 62, 1.4, 9); d.text(80, 54, it('F'), size=17)
    d.text(190, 124, '(a)', size=16)
    save(med, 47, 'diagram', d)
    opts = {1: None, 2: (it('F'), '3'), 3: (it('F'), '2'), 4: (it('F'), '2'), 5: ('2' + it('F'), '3')}
    for k, fr in opts.items():
        d = D(340, 270); y0, y1, cy = 90, 160, 125; ax, bx = 100, 220
        d.rect(ax - 40, y0, 80, 70, sw=1.4); d.rect(bx - 40, y0, 80, 70, sw=1.4)
        d.arrow(4, cy, ax - 40, cy, 1.3, 9); d.text(26, cy - 8, it('F'), size=16)
        d.arrow(ax, cy, ax, 18, 1.3, 9); d.text(ax - 6, 22, it('R'), size=16, anchor='end')
        d.arrow(ax, cy, ax, 240, 1.3, 9); d.text(ax, 262, '2' + it('mg'), size=16); d.dot(ax, cy, 2.4)
        d.arrow(bx, cy, bx, y0 + 6, 1.3, 8); frac(d, bx + 12, y0 + 18, it('R'), '2')
        d.arrow(bx, cy, bx, 196, 1.3, 9); d.text(bx, 216, it('mg'), size=16); d.dot(bx, cy, 2.4)
        if k == 1: d.arrow(bx + 40, cy, bx + 92, cy, 1.3, 9); d.text(bx + 96, cy + 5, it('F'), size=16, anchor='start')
        elif fr:
            if k != 4: d.arrow(ax + 40, cy, ax + 2, cy, 1.3, 9); frac(d, ax + 26, cy - 16, *fr)
            d.arrow(bx - 40, cy, bx - 2, cy, 1.3, 9); frac(d, bx - 26, cy - 16, *fr)
        save(med, 47, f'option-{k}', d)

@reg(48)
def q48(med):
    d = D(380, 230); X0, X1, Y0, Y1 = 70, 300, 20, 210
    d.rect(X0, Y0, X1 - X0, Y1 - Y0, sw=1.0)
    d.raw(f'<rect x="{X0}" y="{Y0}" width="{X1-X0}" height="{Y1-Y0}" fill="none" stroke="#111" stroke-width="1.1" stroke-dasharray="4 4"/>')
    loops = [(30, 1), (165, 2), (290, 3)]
    for y in range(Y0 + 10, Y1, 16):
        for x in range(X0 + 8, X1, 16): d.text(x, y + 5, '×', size=12)
    for x, n in loops:
        d.rect(x, 82, 64, 72, sw=1.6)
        d.text(x + 18, 124, str(n), size=18, anchor='middle'); d.arrow(x + 30, 118, x + 60, 118, 1.3, 8); d.text(x + 72 if n == 3 else x + 60, 124, it('v'), size=16, anchor='start')
        for (px, py, t) in ((x - 4, 82, 'A'), (x + 68, 82, 'B'), (x - 4, 168, 'D'), (x + 68, 168, 'C')):
            a = 'end' if px < x else 'start'; d.raw(f'<rect x="{px-14 if a=="end" else px}" y="{py-14}" width="14" height="18" fill="white"/>')
            d.text(px, py, it(t), size=16, anchor=a)
    d.text(X0 - 4, 16, it('P'), size=17, anchor='end'); d.text(X1 + 4, 16, it('S'), size=17, anchor='start')
    d.text(X0 - 4, Y1 + 18, it('Q'), size=17, anchor='end'); d.text(X1 + 4, Y1 + 18, it('R'), size=17, anchor='start')
    d.h = 232
    save(med, 48, 'diagram', d)

def wire_x(d, x, y, r=8):
    d.circle(x, y, r, sw=1.4); s = r * 0.6; d.line(x - s, y - s, x + s, y + s, 1.3); d.line(x - s, y + s, x + s, y - s, 1.3)

@reg(49)
def q49(med):
    d = D(290, 300); u = 44; ox, oy = 130, 160
    for i in range(-3, 4): d.line(ox + i * u, 30, ox + i * u, 290, 0.8)
    for j in range(-3, 3): d.line(ox - 3 * u - 10, oy + j * u, ox + 3 * u + 10, oy + j * u, 0.8)
    d.arrow(ox, 290, ox, 18, 1.6, 10); d.arrow(ox - 3 * u - 10, oy, ox + 3 * u + 28, oy, 1.6, 10)
    d.text(ox, 14, it('y'), size=18); d.text(ox + 3 * u + 30, oy + 6, it('x'), size=18, anchor='start')
    d.circle(ox, oy - 2 * u, 3, sw=1.2); d.text(ox - 6, oy - 2 * u + 6, it('y') + sub('0'), size=17, anchor='end')
    d.circle(ox + 2 * u, oy, 3, sw=1.2); d.text(ox + 2 * u + 6, oy + 20, it('x') + sub('0'), size=17, anchor='start')
    wire_x(d, ox - u, oy); d.text(ox - u - 10, oy - 6, it('A'), size=17, anchor='end')
    wire_x(d, ox, oy + u); d.text(ox - 10, oy + u + 12, it('B'), size=17, anchor='end')
    wire_x(d, ox, oy + 2 * u); d.text(ox - 10, oy + 2 * u + 12, it('C'), size=17, anchor='end')
    d.text(ox - 6, oy + 22, it('O'), size=17, anchor='end')
    save(med, 49, 'diagram', d)

@reg(50)
def q50(med):
    d = D(170, 260); x = 80; y0 = 90
    d.arrow(x, 250, x, 14, 1.8, 10); d.text(x + 8, 22, it('y'), size=18, anchor='start')
    d.line(x, 214, x, 250, 1.6, '2 5')
    d.raw(f'<path d="M{x-4},{y0-22} C{x-40},{y0-30} {x-48},{y0+4} {x-36},{y0+26} C{x-46},{y0+40} {x-20},{y0+46} {x-6},{y0+36}" fill="none" stroke="#111" stroke-width="1.2"/>')
    d.circle(x - 10, y0, 10, sw=1.4)
    d.line(x, y0, x + 16, y0, 1.4); d.text(x + 20, y0 + 6, it('y') + ' = 0', size=17, anchor='start')
    d.arrow(x - 10, y0 + 10, x - 10, y0 + 50, 1.3, 9); d.text(x - 14, y0 + 64, it('v') + sub('0'), size=16, anchor='end')
    save(med, 50, 'diagram', d)

if __name__ == '__main__':
    med = sys.argv[1]; qs = [int(a) for a in sys.argv[2:]] or sorted(R)
    for q in qs: R[q](med)
