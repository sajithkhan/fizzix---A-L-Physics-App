"""Generator for the redrawn 2024 Paper I diagrams (ADR-0038).

Each function draws one question's pictures, measured against the scan, and writes them
under ../2024/<medium>/qNN/. Run:  python3 -I tools/draw_2024.py ta 5 7
"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from svglib import *
from shape import outline_native
from draw_2026 import ceiling, spring, hermite, ground, ntext, FAM, caption
from draw_2025 import gaxes, curve, dim, crosses, charge, nand, ray_circle, mid_arrow

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '2024')
R = {}
WORDS = {
    'wire': {'ta': 'கம்பி', 'si': 'කම්බිය'},
    'young': {'ta': 'திரவியத்தின் யங்கின் மட்டு', 'si': 'ද්රව්යයේ යං මාපාංකය'},
    'diameter': {'ta': 'விட்டம்', 'si': 'විෂ්කම්භය'},
    'temp': {'ta': 'வெப்பநிலை', 'si': 'උෂ්ණත්වය'},
    'dist': {'ta': 'தூரம்', 'si': 'දුර'},
    'lagged': {'ta': 'இழுகிடப்பட்டுள்ளது', 'si': 'අවුරා ඇත'},
    'copper_rod': {'ta': ['செப்புச்', 'சட்டம்'], 'si': ['තඹ', 'දණ්ඩ']},
    'air': {'ta': 'வளி', 'si': 'වාතය'},
}
def W(k, med): return WORDS[k][med]
def save(med, q, name, d):
    p = f'{OUT}/{med}/q{q:02d}'; os.makedirs(p, exist_ok=True)
    open(f'{p}/{name}.svg', 'w').write(outline_native(d.svg()))
def reg(q):
    def f(fn): R[q] = fn; return fn
    return f

def hatch_ground(d, x1, x2, y, step=10, h=9):
    d.line(x1, y, x2, y, 1.8)
    for x in range(int(x1) + 2, int(x2), step): d.line(x, y + h, x + h, y, 1.1)

def spline(d, knots, sx, sy, ox, oy, w=1.9):
    """Piecewise Hermite curve through (t, s, slope) knots, drawn in graph units."""
    pts = []
    for (t0, s0, m0), (t1, s1, m1) in zip(knots, knots[1:]):
        if t1 == t0: continue
        f = hermite(s0, m0, s1, m1, t0, t1)
        pts += [(ox + (t0 + (t1 - t0) * i / 40) * sx, oy - f(t0 + (t1 - t0) * i / 40) * sy) for i in range(41)]
    d.poly(pts, w=w)

@reg(5)
def q5(med):
    d = D(300, 110)
    d.line(10, 95, 290, 95, 1.8)
    d.raw('<rect x="135" y="15" width="140" height="80" fill="#555" stroke="#111" stroke-width="1.6"/>')
    d.dot(30, 48, 7); d.arrow(50, 48, 110, 48, 2, 13)
    save(med, 5, 'diagram', d)

@reg(7)
def q7(med):
    u, ox, oy = 42, 45, 120
    d = D(250, 200)
    for k in range(1, 5): d.line(ox + k * u, 15, ox + k * u, 195, 1.1, '4 3')
    d.arrow(ox, oy, ox, 12, 1.8, 11); d.arrow(ox, oy, ox + 4 * u + 35, oy, 1.8, 11)
    d.text(ox - 8, 22, it('v'), size=19, anchor='end'); d.text(ox + 4 * u + 30, oy + 26, it('t'), size=19)
    d.text(ox - 6, oy + 2, '0', size=18, anchor='end'); d.text(ox + 8, oy + 22, '0', size=18)
    d.poly([(ox, oy), (ox + u, oy - 50), (ox + 2 * u, oy - 50), (ox + 4 * u, oy + 50)], w=2)
    save(med, 7, 'diagram', d)
    K = {
        1: [(0, 0, 0), (1, 0.45, 0.9), (2, 1.7, 1.3), (2, 1.7, -1.2), (3, 1.05, 0), (4, 0.6, -0.8)],
        2: [(0, 0, 1.8), (1, 1.0, 0), (2, 1.0, 0), (3, 0, -2.0), (3, 0, 0), (4, 1.0, 2.0)],
        3: [(0, 0, 0), (1, 0.5, 1), (2, 1.5, 1), (3, 2.0, 0), (4, 1.5, -1)],
        4: [(0, 0, 1.3), (1, 0.85, 0.6), (2, 1.4, 0.6), (3, 1.65, 0), (4, 1.45, -0.5)],
        5: [(0, 0, 0), (1, 0.4, 0.8), (2, 1.25, 0.9), (2.95, 2.0, 0), (4, 0, -6)],
    }
    for n, kn in K.items():
        d = D(260, 200); oy2 = 170; sy = 62
        for k in range(1, 5): d.line(ox + k * u, oy2, ox + k * u, 22, 1.1, '4 3')
        gaxes(d, ox, oy2, 4 * u + 40, 155, it('s'), it('t'))
        spline(d, kn, u, sy, ox, oy2)
        save(med, 7, f'option-{n}', d)

@reg(12)
def q12(med):
    d = D(330, 200); cx, cy, r = 150, 100, 45
    d.raw(f'<circle cx="{cx}" cy="{cy}" r="{2*r}" fill="#555"/>')
    d.raw(f'<circle cx="{cx-r}" cy="{cy}" r="{r}" fill="white"/>')
    d.arrow(20, cy, 300, cy, 1.6, 12); d.text(300, cy + 26, it('x'), size=20)
    for k, (lab, x) in enumerate((('A', -1), ('B', -0.5), ('C', 0), ('D', 0.35), ('E', 0.75))):
        X = cx + x * r; d.dot(X, cy, 3.5)
        d.raw(f'<text x="{X + (5 if x == 0 else 0)}" y="{cy+24}" font-family="Liberation Serif, Times New Roman, serif" font-size="18" font-style="italic" text-anchor="middle" fill="{"#111" if x < 0 else "white"}">{lab}</text>')
    d.line(cx - 2 * r + 2, cy - 22, cx - 2, cy - 22, 1.3); d.arrowhead(cx - 2 * r + 1, cy - 22, 180, 9); d.arrowhead(cx - 1, cy - 22, 0, 9)
    d.raw(f'<rect x="{cx-r-12}" y="{cy-34}" width="24" height="22" fill="white"/>')
    d.text(cx - r, cy - 16, f'2{it("r")}', size=18)
    save(med, 12, 'diagram', d)

@reg(16)
def q16(med):
    d = D(380, 150); g = 120
    hatch_ground(d, 70, 370, g)
    d.rect(110, 30, 160, 90, sw=1.8); d.rect(270, 30, 90, 90, sw=1.8)
    d.text(190, 70, it('A'), size=19); d.text(190, 96, '10 kg', size=19)
    d.text(315, 70, it('B'), size=19); d.text(315, 96, '5 kg', size=19)
    d.raw('<polygon points="40,70 86,70 86,60 106,77 86,94 86,84 40,84" fill="#111"/>')
    d.text(62, 52, '100 N', size=18)
    save(med, 16, 'diagram', d)

@reg(18)
def q18(med):
    d = D(440, 250); L, x2, xa, xb, x5, T, B = 85, 195, 260, 370, 315, 45, 225; jy = 150
    d.line(L, T, xb, T); d.resistor(105, T, 175, T, n=6, amp=5, length=30)
    d.text(140, T - 14, '50 Ω', size=17); d.text(140, T + 26, f'{it("R")}{sub("1")}', size=17)
    d.line(L, T, L, 118); d.line(L, 146, L, B); d.cell(L, 132, horizontal=False)
    d.text(L - 20, 138, '6·0 V', size=17, anchor='end')
    d.line(L, B, x5, B); d.line(x5, B, x5, jy)
    d.line(x2, T, x2, B); d.resistor(x2, 100, x2, 180, n=6, amp=5, length=30)
    d.text(x2 - 10, 146, f'{it("R")}{sub("2")}', size=17, anchor='end'); d.text(x2 + 9, 146, '50 Ω', size=17, anchor='start')
    d.line(xa, T, xa, jy); d.resistor(xa, T, xa, jy, n=6, amp=5, length=30)
    d.line(xb, T, xb, jy); d.resistor(xb, T, xb, jy, n=6, amp=5, length=30)
    d.line(xa, jy, xb, jy)
    d.text(xa - 9, 104, f'{it("R")}{sub("3")}', size=17, anchor='end'); d.text(xa + 9, 104, '60 Ω', size=17, anchor='start')
    d.text(xb - 9, 104, f'{it("R")}{sub("4")}', size=17, anchor='end'); d.text(xb + 9, 104, '30 Ω', size=17, anchor='start')
    d.resistor(x5, jy, x5, B, n=6, amp=5, length=30)
    d.text(x5 - 9, 196, f'{it("R")}{sub("5")}', size=17, anchor='end'); d.text(x5 + 9, 196, '30 Ω', size=17, anchor='start')
    save(med, 18, 'diagram', d)

@reg(19)
def q19(med):
    d = D(200, 330); x = 90
    ceiling(d, 50, 140, 22)
    d.line(x, 22, x, 262, 1.6)
    d.raw(f'<path d="M{x},262 c 8,3 8,10 0,12 c -8,2 -8,9 0,12" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.line(x, 286, x, 292, 1.6)
    d.poly([(x - 12, 292), (x + 12, 292), (x + 20, 318), (x - 20, 318)], w=1.4, close=True, fill='#111')
    d.text(x + 30, 316, '2·0 kg', size=17, anchor='start'); d.text(x + 10, 160, '2·5 kg', size=17, anchor='start')
    d.arrow(x + 24, 292, x + 24, 266, 2.4, 9)
    dim(d, x - 30, 24, 300); d.raw(f'<rect x="{x-56}" y="166" width="40" height="22" fill="white"/>'); d.text(x - 36, 183, '5 m', size=17)
    save(med, 19, 'diagram', d)

@reg(20)
def q20(med):
    fam = FAM[med]
    cols = [120, 300, 200]; hh, rh = 56, 34; x0, y0 = 6, 6
    d = D(sum(cols) + 12, hh + rh * 4 + 12)
    d.rect(x0, y0, sum(cols), hh + rh * 4, sw=1.8)
    for i in range(0, 4): d.line(x0, y0 + hh + i * rh, x0 + sum(cols), y0 + hh + i * rh, 1.4)
    for j in (1, 2): d.line(x0 + sum(cols[:j]), y0, x0 + sum(cols[:j]), y0 + hh + 4 * rh, 1.4)
    cx = [x0 + sum(cols[:j]) + cols[j] / 2 for j in range(3)]
    d.text(cx[0], y0 + 34, W('wire', med), size=16, family=fam)
    d.text(cx[1], y0 + 23, W('young', med), size=16, family=fam)
    d.text(cx[1], y0 + 47, f'(×10{sup("11")} N m{sup("−2")})', size=17)
    d.text(cx[2], y0 + 23, W('diameter', med), size=16, family=fam)
    d.text(cx[2], y0 + 47, '(mm)', size=17)
    for i, (w_, y, dd) in enumerate((('A', '2·0', '1·0'), ('B', '2·0', '2·0'), ('C', '1·0', '1·0'), ('D', '1·0', '2·0'))):
        yy = y0 + hh + i * rh + 24
        d.text(cx[0], yy, it(w_), size=19); d.text(cx[1], yy, y, size=19); d.text(cx[2], yy, dd, size=19)
    save(med, 20, 'diagram', d)

@reg(22)
def q22(med):
    ox, oy, R0, L = 45, 160, 85, 230
    for n in range(1, 6):
        d = D(300, 200); gaxes(d, ox, oy, L, 145, it('V'), it('r'))
        dec = lambda x, top: oy - top * ((R0 - ox) / (x - ox + 1e-9))
        if n == 1:
            d.line(ox, oy, R0, oy, 2.6); d.line(R0, oy, R0, oy - 110, 1.8)
            curve(d, lambda x: oy - 110 * ((R0 - ox) / (x - ox)) ** 2.2, R0, ox + 205)
        if n == 2:
            d.line(ox, oy - 110, R0, oy - 110, 1.8); curve(d, lambda x: oy - 110 * ((R0 - ox) / (x - ox)) ** 1.6, R0, ox + 205)
        if n == 3:
            d.line(ox, oy, R0 + 20, oy - 110, 1.8); curve(d, lambda x: oy - 110 * ((R0 + 20 - ox) / (x - ox)) ** 1.8, R0 + 20, ox + 205)
        if n == 4: curve(d, lambda x: oy - 6 - 125 * ((x - ox) / 175) ** 2.6, ox, ox + 175)
        if n == 5: curve(d, lambda x: oy - 6 - 125 * math.exp(-(x - ox - 4) / 32), ox + 4, ox + 205)
        save(med, 22, f'option-{n}', d)

def bubble(d, x, y, r, lab):
    t = x - r - 40  # tap centre
    d.line(t - 46, y - 4, x - r * 0.99, y - 4, 1.4); d.line(t - 46, y + 4, x - r * 0.99, y + 4, 1.4)
    d.poly([(t - 9, y - 12), (t + 9, y - 12), (t + 5, y + 14), (t - 5, y + 14)], close=True, w=1.4, fill='white')
    d.rect(t - 4, y - 22, 8, 10, sw=1.2); d.raw(f'<rect x="{t-13}" y="{y-34}" width="26" height="13" rx="6" fill="white" stroke="#111" stroke-width="1.3"/>')
    d.circle(x, y, r, sw=1.5, fill='none')
    a = math.radians(-45); d.arrow(x, y, x + r * math.cos(a), y - r * math.sin(a), 1.3, 8)
    d.text(x + r * 0.62, y + r * 0.25, lab, size=16, anchor='start')

@reg(23)
def q23(med):
    d = D(560, 160)
    bubble(d, 145, 80, 34, it('r'))
    ntext(d, 236, 86, W('air', med), med, size=15, anchor='end')
    d.raw('<polygon points="242,76 260,76 260,70 272,81 260,92 260,86 242,86" fill="#111"/>')
    bubble(d, 470, 80, 72, '2' + it('r'))
    save(med, 23, 'diagram', d)

@reg(24)
def q24(med):
    cx, oy, w, h = 140, 165, 115, 150
    for n in range(1, 6):
        d = D(290, 200)
        d.arrow(cx - w, oy, cx + w + 10, oy, 1.8, 11); d.arrow(cx, oy + 18, cx, oy - h, 1.8, 11)
        d.text(cx - 8, oy - h + 6, it('P'), size=19, anchor='end'); d.text(cx + w + 16, oy + 24, it('I'), size=19)
        d.text(cx - 6, oy - 4, '0', size=17, anchor='end'); d.text(cx + 2, oy + 22, '0', size=17, anchor='start')
        f = {1: lambda x: oy - 1.15 * abs(x - cx),
             2: lambda x: oy - 128 * math.sqrt(abs(x - cx) / 95),
             3: lambda x: oy - 125 * ((x - cx) / 95) ** 2,
             4: lambda x: oy - 125 * (1 - ((x - cx) / 105) ** 2),
             5: lambda x: oy - 70}[n]
        a = 105 if n == 4 else 95 if n != 5 else 100
        curve(d, f, cx - a, cx + a, n=200)
        save(med, 24, f'option-{n}', d)

@reg(26)
def q26(med):
    d = D(380, 240); L, Rr, T, M = 40, 340, 40, 130
    d.line(L, T, 80, T); d.cell(85, T); d.line(90, T, 175, T)
    d.text(85, T - 20, '2 V', size=17)
    d.line(175, T, 200, T - 12, 1.8); d.line(203, T, 230, T)
    d.resistor(230, T, 300, T, n=6, amp=5, length=34); d.line(300, T, Rr, T)
    d.text(265, T - 14, it('R'), size=18)
    d.line(L, T, L, M); d.line(Rr, T, Rr, M); d.line(L, M, Rr, M, 2.6)
    d.dot(L, M, 5); d.dot(Rr, M, 5)
    d.text(L - 10, M + 6, it('A'), size=19, anchor='end'); d.text(Rr + 10, M + 6, it('B'), size=19, anchor='start')
    by, jx = 195, 160
    d.raw(f'<path d="M{L},{M} Q{L+2},{by} {L+40},{by}" fill="none" stroke="#111" stroke-width="2"/>')
    d.line(L + 40, by, 75, by); d.cell(80, by); d.line(85, by, 104, by)
    d.meter(118, by, it('G'), r=14)
    d.raw(f'<path d="M132,{by} L{jx-12},{by} Q{jx},{by} {jx},{by-14} L{jx},{M+10}" fill="none" stroke="#111" stroke-width="2"/>')
    d.arrowhead(jx, M + 2, -90, 9)
    d.text(80, by + 32, '10 mV', size=17)
    save(med, 26, 'diagram', d)

@reg(32)
def q32(med):
    d = D(280, 300); xl, xr, T = 70, 170, 30; by = 140
    d.line(xl, T, xr, T); d.text(xr + 10, T + 6, '+ 10 V', size=17, anchor='start')
    d.line(xl, T, xl, 262); d.resistor(xl, T + 10, xl, by - 10, n=6, amp=6, length=34)
    d.resistor(xl, by + 30, xl, 250, n=6, amp=6, length=34)
    d.text(xl - 12, 92, '50 kΩ', size=17, anchor='end'); d.text(xl - 12, 220, '50 kΩ', size=17, anchor='end')
    ground(d, xl, 262)
    bx = 140
    d.line(xl, by, bx, by); d.line(bx, by - 18, bx, by + 18, 2.4)
    d.line(xr, T, xr, by - 30); d.resistor(xr, T + 5, xr, by - 40, n=6, amp=6, length=30)
    d.text(xr + 12, 80, '1 kΩ', size=17, anchor='start')
    d.line(bx, by - 8, xr, by - 30, 1.8); d.line(bx, by + 8, xr, by + 30, 1.8)
    d.arrowhead(xr - 4, by + 27, math.degrees(math.atan2(22, 30)), 10)
    d.line(xr, by + 30, xr, 262); d.resistor(xr, by + 40, xr, 250, n=6, amp=6, length=34)
    d.text(xr + 12, 222, '2 kΩ', size=17, anchor='start'); ground(d, xr, 262)
    d.text(xr + 6, by - 30, it('C'), size=18, anchor='start'); d.text(xr + 6, by + 42, it('E'), size=18, anchor='start')
    d.text(bx - 6, by + 24, it('B'), size=18, anchor='end')
    save(med, 32, 'diagram', d)

@reg(34)
def q34(med):
    d = D(380, 230); L, Rr, T, M, B = 30, 330, 50, 95, 180
    d.line(L, T, Rr, T); d.line(L, T, L, M); d.line(L, M, 265, M); d.line(85, B, Rr, B)
    for i, x0 in enumerate((40, 100, 160, 220)):
        d.resistor(x0, T, x0 + 55, T, n=6, amp=5, length=30)
        d.text(x0 + 27, T - 16, f'{it("R")}{sub(str(i + 1))}', size=18)
    for i, x in enumerate((85, 145, 205, 265)):
        d.line(x, M, x, B); d.resistor(x, M, x, B, n=6, amp=6, length=40)
        d.text(x, B + 28, f'{it("R")}{sub(str(i + 1))}′', size=18)
    d.line(Rr, T, Rr, 110); d.line(Rr, 120, Rr, B); d.cell(Rr, 115, horizontal=False)
    save(med, 34, 'diagram', d)

@reg(35)
def q35(med):
    d = D(460, 170)
    for ox, lab in ((10, 'E'), (240, 'B')):
        for y in (25, 75, 125): d.arrow(ox, y, ox + 200, y, 1.5, 11)
        d.text(ox + 172, 118, it(lab), size=19)
    d.dot(110, 75, 5); d.arrow(110, 75, 70, 75, 2.6, 12)
    d.text(110, 62, f'{it("e")}{sup("−")}', size=18, anchor='start'); d.text(70, 98, it('v'), size=19)
    d.dot(340, 75, 5); d.arrow(340, 75, 340, 38, 2.6, 12)
    d.text(328, 46, it('v'), size=19, anchor='end'); d.text(340, 100, f'{it("e")}{sup("−")}', size=18)
    ntext(d, 110, 158, caption(1, med), med, size=16); ntext(d, 340, 158, caption(2, med), med, size=16)
    save(med, 35, 'diagram', d)

@reg(37)
def q37(med):
    d = D(420, 200); Lx, Rx, by = 40, 290, 150; ax, ay = (Lx + Rx) / 2, by - (Rx - Lx) / 2
    for k, y in enumerate((162, 174, 186)):
        for x in range(10 + (k % 2) * 12, 410, 24): d.line(x, y, x + 12, y, 1.0)
    d.line(10, by, 410, by, 1.4)
    d.poly([(Lx, by), (ax, ay), (Rx, by)], w=1.8)
    s_ = 10; u = (1 / math.sqrt(2)); d.poly([(ax - s_ * u, ay + s_ * u), (ax, ay + 2 * s_ * u), (ax + s_ * u, ay + s_ * u)], w=1.3)
    t = 0.62; px, py = ax + t * (Rx - ax), ay + t * (by - ay)
    d.arrow(380, py, px + 2, py, 1.6, 0.1); d.line(380, py, px, py, 1.6); d.arrowhead(340, py, 180, 11)
    nx, ny = u, -u
    d.line(px - 75 * nx, py - 75 * ny, px + 60 * nx, py + 60 * ny, 1.1, '4 3')
    qx, qy = Lx + 35, by
    d.line(px, py, qx, qy, 1.6); d.arrowhead((px + qx) / 2, (py + qy) / 2, math.degrees(math.atan2(qy - py, qx - px)), 11)
    d.line(qx, by - 22, qx, by + 22, 1.1, '4 3')
    d.arrow(qx, by, qx - 30, by, 1.6, 10)
    a1 = math.atan2(qy - py, qx - px); a2 = math.atan2(-ny, -nx)
    rr = 34
    d.raw(f'<path d="M{px+rr*math.cos(a2):.1f},{py+rr*math.sin(a2):.1f} A{rr},{rr} 0 0 0 {px+rr*math.cos(a1):.1f},{py+rr*math.sin(a1):.1f}" fill="none" stroke="#111" stroke-width="1.2"/>')
    d.text(px - 46, py + 10, '30°', size=15)
    d.raw(f'<path d="M{Rx-30},{by} A30,30 0 0 1 {Rx-30*u:.1f},{by-30*u:.1f}" fill="none" stroke="#111" stroke-width="1.2"/>')
    d.text(Rx - 42, by - 8, '45°', size=15)
    save(med, 37, 'diagram', d)

@reg(38)
def q38(med):
    d = D(330, 330); L, Rr, g = 100, 190, 285; tt, wt = 20, 50
    d.line(L, tt, L, 140, 1.6); d.line(Rr, tt, Rr, 140, 1.6); d.line(L, wt, Rr, wt, 1.3)
    for y in range(wt + 8, 140, 8): d.line(L + 3, y, Rr - 3, y, 0.8, '5 3')
    d.raw(f'<path d="M{L},{g} V140 H{Rr} V{g} H{Rr-12} V152 H{L+12} V{g} Z" fill="#111"/>')
    d.line(40, g, 320, g, 1.6)
    dim(d, L - 20, wt, 140); d.text(L - 30, 100, it('y'), size=19, anchor='end')
    dim(d, L - 20, 140, g); d.text(L - 30, 218, it('h'), size=19, anchor='end')
    pts = [(Rr + t, 138 + (g - 138) * (t / 125) ** 2) for t in range(0, 126, 5)]
    d.poly(pts, w=1.3, dash='5 4')
    d.line(Rr, g + 18, Rr + 125, g + 18, 1.3); d.arrowhead(Rr, g + 18, 180, 9); d.arrowhead(Rr + 125, g + 18, 0, 9)
    d.raw(f'<rect x="{Rr+52}" y="{g+6}" width="20" height="24" fill="white"/>'); d.text(Rr + 62, g + 24, it('d'), size=19)
    save(med, 38, 'diagram', d)

@reg(39)
def q39(med):
    d = D(300, 330); cx, cy, r = 150, 190, 55
    for i in range(8):
        for j in range(7):
            x, y = 22 + i * 37, 70 + j * 38
            d.raw(f'<circle cx="{x}" cy="{y}" r="4.5" fill="white" stroke="#555" stroke-width="1"/>'); d.dot(x, y, 1.4)
    for x, y, w, h in ((cx - 30, cy - 2 * r - 52, 60, 24), (cx - 28, cy - 2 * r - 26, 20, 22), (cx - 28, cy - r - 26, 20, 22),
                       (cx - 22, cy - r + 8, 44, 22), (cx + 52, cy + 34, 26, 22), (cx + 2, cy + 30, 14, 22)):
        d.raw(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="white"/>')
    for R_, lab in ((r, 'A'), (2 * r, 'B')):
        d.circle(cx, cy, R_, sw=1.8, fill='none'); d.dot(cx, cy - R_, 5)
        a = math.radians(-10); d.arrowhead(cx + R_ * math.cos(a), cy - R_ * math.sin(a), 100, 12)
        d.text(cx - 9, cy - R_ - 8, it(lab), size=19, anchor='end')
    d.text(cx, cy - r + 25, f'{it("m")}{sub("1")},{it("q")}', size=17)
    d.text(cx, cy - 2 * r - 33, f'{it("m")}{sub("2")},2{it("q")}', size=17)
    d.arrow(cx, cy, cx + r * math.cos(math.radians(-60)), cy + r * math.sin(math.radians(60)), 1.3, 9)
    d.arrow(cx, cy, cx + 2 * r * math.cos(math.radians(-18)), cy + 2 * r * math.sin(math.radians(18)), 1.3, 9)
    d.text(cx + 9, cy + 46, it('r'), size=18); d.text(cx + 65, cy + 51, '2' + it('r'), size=18)
    save(med, 39, 'diagram', d)

def and_gate(d, x, y, w=44, h=46):
    r = h / 2
    d.raw(f'<path d="M{x},{y-r} L{x+w-r},{y-r} A{r},{r} 0 0 1 {x+w-r},{y+r} L{x},{y+r} Z" fill="white" stroke="#111" stroke-width="1.8"/>')
    return (x + w, y)

def or_gate(d, x, y, w=56, h=50):
    r = h / 2
    d.raw(f'<path d="M{x},{y-r} Q{x+w*0.6},{y-r} {x+w},{y} Q{x+w*0.6},{y+r} {x},{y+r} Q{x+w*0.3},{y} {x},{y-r} Z" fill="white" stroke="#111" stroke-width="1.8"/>')
    return (x + w, y)

@reg(40)
def q40(med):
    d = D(450, 210); ya, yb, yc = 30, 85, 185; g1y, g2y, gx = 57, 158, 250
    for y, lab in ((ya, 'A'), (yb, 'B'), (yc, 'C')):
        d.dot(42, y, 4.5); d.text(30, y + 7, it(lab), size=19, anchor='end')
    d.line(42, ya, gx, ya, 1.6)
    d.line(42, yb, 140, yb, 1.6); d.poly([(140, yb - 10), (140, yb + 10), (158, yb)], close=True, w=1.5, fill='white')
    d.circle(162, yb, 4, sw=1.4); d.line(166, yb, gx, yb, 1.6)
    d.dot(80, yb, 3.5); d.line(80, yb, 80, g2y - 15, 1.6); d.line(80, g2y - 15, gx, g2y - 15, 1.6)
    d.line(42, yc, gx, yc, 1.6)
    o1 = and_gate(d, gx, g1y, h=58); o2 = and_gate(d, gx, g2y, h=58)
    gy = 107
    d.poly([o1, (315, o1[1]), (315, gy - 12), (342, gy - 12)], w=1.6)
    d.poly([o2, (315, o2[1]), (315, gy + 12), (342, gy + 12)], w=1.6)
    o3 = or_gate(d, 336, gy)
    d.line(o3[0], gy, 425, gy, 1.6); d.dot(425, gy, 4.5); d.text(432, gy + 7, it('F'), size=19, anchor='start')
    save(med, 40, 'diagram', d)

@reg(41)
def q41(med):
    d = D(330, 380); rx = 110; t1, t2 = 70, 270; bx, by = 290, 170
    d.line(rx, 5, rx, 375, 1.0, '4 4')
    d.raw(f'<rect x="{rx-8}" y="15" width="16" height="320" fill="white" stroke="#111" stroke-width="1.5"/>')
    d.raw(f'<ellipse cx="{rx}" cy="15" rx="8" ry="3.5" fill="white" stroke="#111" stroke-width="1.3"/>')
    d.raw(f'<ellipse cx="{rx}" cy="335" rx="8" ry="3.5" fill="white" stroke="#111" stroke-width="1.3"/>')
    d.line(rx, 15, rx, 335, 1.0, '4 4')
    d.raw(f'<path d="M{rx-10},312 C{rx-48},314 {rx-48},330 {rx-6},332" fill="none" stroke="#888" stroke-width="7"/>')
    d.arrowhead(rx + 2, 332, 2, 14)
    for y in (t1, t2):
        d.line(rx + 8, y, bx, by, 1.6)
        d.arrowhead(rx + 8 + (bx - rx - 8) * 0.25, y + (by - y) * 0.25, math.degrees(math.atan2(by - y, bx - rx - 8)), 10)
    d.dot(bx, by, 6)
    d.line(rx + 8, by, bx, by, 1.1, '4 3')
    d.arrow(bx, by, bx, by + 50, 1.8, 11); d.text(bx + 4, by + 70, f'{it("m")}{it("g")}', size=18, anchor='start')
    a = math.atan2(t1 - by, rx + 8 - bx)
    d.arrow(bx - 6, by - 4, bx - 6 + 32 * math.cos(a), by - 4 + 32 * math.sin(a), 1.6, 9); d.text(bx - 22, by - 26, f'2{it("T")}', size=17)
    a2 = math.atan2(t2 - by, rx + 8 - bx)
    d.arrow(bx - 6, by + 4, bx - 6 + 32 * math.cos(a2), by + 4 + 32 * math.sin(a2), 1.6, 9); d.text(bx - 36, by + 48, it('T'), size=17)
    d.raw(f'<path d="M{bx-48},{by} A48,48 0 0 1 {bx+48*math.cos(a):.1f},{by+48*math.sin(a):.1f}" fill="none" stroke="#111" stroke-width="1.2"/>')
    d.text(bx - 70, by - 6, '30°', size=15)
    d.text(190, by + 24, '√3 m', size=17)
    dim(d, 40, t1, t2); d.raw(f'<rect x="22" y="{by-14}" width="40" height="24" fill="white"/>'); d.text(42, by + 6, '2 m', size=17)
    ux, uy = (bx - rx) / math.hypot(bx - rx, by - t1), (by - t1) / math.hypot(bx - rx, by - t1)
    ox_, oy_ = uy * 44, -ux * 44
    p1 = (rx + 8 + ox_, t1 + oy_); p2 = (bx + ox_, by + oy_)
    d.line(*p1, *p2, 1.2); d.arrowhead(*p1, math.degrees(math.atan2(-uy, -ux)), 9); d.arrowhead(*p2, math.degrees(math.atan2(uy, ux)), 9)
    d.text((p1[0] + p2[0]) / 2 + 12, (p1[1] + p2[1]) / 2 - 8, '2 m', size=17)
    save(med, 41, 'diagram', d)

@reg(42)
def q42(med):
    d = D(420, 150); y = 75
    ground(d, 30, y + 6); d.line(30, y, 30, y + 6, 1.6)
    d.line(30, y, 100, y, 1.6)
    d.line(100, 25, 100, 125, 2.2); d.line(130, 25, 130, 125, 2.2)
    for yy in range(32, 122, 9):
        d.text(108, yy + 4, '+', size=10); d.line(126, yy, 130, yy, 1.0)
    d.text(115, 18, it('q'), size=18); d.text(115, 145, it('X'), size=18)
    d.line(130, y, 205, y, 1.6); d.line(205, y, 228, y - 12, 1.6); d.line(232, y, 270, y, 1.6)
    d.text(222, y - 22, it('K'), size=18)
    d.line(270, 30, 270, 120, 2.2); d.line(300, 30, 300, 120, 2.2); d.text(285, 145, it('Y'), size=18)
    d.line(300, y, 380, y, 1.6); d.line(380, y, 380, y + 6, 1.6); ground(d, 380, y + 6)
    save(med, 42, 'diagram', d)

@reg(45)
def q45(med):
    d = D(260, 330); wx = 50; ax, bx, ty, by_ = 130, 220, 100, 240
    d.line(wx, 50, wx, 300, 1.8); d.line(wx, 10, wx, 50, 1.2, '4 4'); d.line(wx, 300, wx, 325, 1.2, '4 4')
    d.arrowhead(wx, 170, -90, 12); d.text(wx - 10, 176, it('I'), size=19, anchor='end')
    d.rect(ax, ty, bx - ax, by_ - ty, sw=1.8)
    d.arrowhead(ax, 170, -90, 12); d.text(ax + 10, 176, it('i'), size=19, anchor='start')
    d.text(ax - 6, ty - 6, it('A'), size=18, anchor='end'); d.text(bx + 4, ty - 6, it('B'), size=18, anchor='start')
    d.text(ax - 4, by_ + 22, it('D'), size=18, anchor='end'); d.text(bx + 4, by_ + 22, it('C'), size=18, anchor='start')
    d.text(bx + 8, 176, it('b'), size=18, anchor='start'); d.text((ax + bx) / 2, by_ + 22, it('a'), size=18)
    d.raw(f'<polygon points="{ax+22},{ty-22} {ax+56},{ty-22} {ax+56},{ty-28} {ax+70},{ty-18} {ax+56},{ty-8} {ax+56},{ty-14} {ax+22},{ty-14}" fill="#888" stroke="#111" stroke-width="1"/>')
    d.line(wx, 232, ax, 232, 1.2); d.arrowhead(wx, 232, 180, 9); d.arrowhead(ax, 232, 0, 9)
    d.raw(f'<rect x="{(wx+ax)/2-9}" y="220" width="18" height="22" fill="white"/>'); d.text((wx + ax) / 2, 238, it('r'), size=18)
    save(med, 45, 'diagram', d)

@reg(46)
def q46(med):
    d = D(440, 300); ox, oy, sx, sy = 50, 240, 60, 55
    X = lambda v: ox + (v - 7) * sx; Y = lambda p: oy - (p - 3) * sy
    for v in range(8, 13): d.line(X(v), oy, X(v), Y(6.5), 1.0, '4 3'); d.text(X(v), oy + 22, str(v), size=17)
    for p_ in (4, 5, 6): d.line(ox, Y(p_), X(12.5), Y(p_), 1.0, '4 3'); d.text(ox - 10, Y(p_) + 6, str(p_), size=17, anchor='end')
    d.arrow(ox, oy, ox, Y(6.5) - 15, 1.8, 11); d.arrow(ox, oy, X(12.6), oy, 1.8, 11)
    d.text(ox - 24, Y(6.5) - 22, f'{it("P")} (×10{sup("5")} N m{sup("−2")})', size=16, anchor='start')
    d.text(X(12.6) + 20, oy + 48, f'{it("V")} (×10{sup("−3")} m{sup("3")})', size=16, anchor='end')
    a, b, c = (X(8), Y(6)), (X(12), Y(4)), (X(9), Y(4))
    curve(d, lambda x: Y(48 / ((x - ox) / sx + 7)), a[0], b[0])
    d.line(*b, *c, 1.8); d.line(*c, *a, 1.8)
    d.arrowhead(X(10), Y(4.8), 35, 11); d.arrowhead(X(10.4), Y(4), 180, 11)
    d.arrowhead(X(8.5), Y(5.0), math.degrees(math.atan2(a[1] - c[1], a[0] - c[0])), 11)
    d.text(a[0] - 6, a[1] - 6, it('a'), size=18, anchor='end'); d.text(b[0] + 6, b[1] + 20, it('b'), size=18, anchor='start'); d.text(c[0] - 4, c[1] + 20, it('c'), size=18, anchor='end')
    save(med, 46, 'diagram', d)

def wavy(d, x1, x2, y1, y2):
    for y in range(int(y1), int(y2), 4):
        pts = [(x, y + 2 * math.sin((x - x1) / 2.2)) for x in range(int(x1), int(x2) + 1, 2)]
        d.poly(pts, w=0.8)

@reg(47)
def q47(med):
    fam = FAM[med]
    d = D(470, 230); L, M, Rr, t, b = 120, 240, 360, 85, 115
    d.poly([(10, 60), (L, 60), (L, 140), (10, 140)], w=1.6); d.poly([(460, 60), (Rr, 60), (Rr, 140), (460, 140)], w=1.6)
    wavy(d, L, M, 62, t); wavy(d, L, M, b, 138)
    d.raw(f'<rect x="{L}" y="{t}" width="{Rr-L}" height="{b-t}" fill="#777" stroke="#111" stroke-width="1.6"/>')
    d.text(L - 8, 108, f'{it("θ")}{sub("1")}', size=19, anchor='end'); d.text(Rr + 8, 108, f'{it("θ")}{sub("2")}', size=19, anchor='start')
    for x1, x2 in ((L, M), (M, Rr)):
        d.line(x1, 30, x2, 30, 1.2); d.arrowhead(x1, 30, 180, 9); d.arrowhead(x2, 30, 0, 9)
        d.raw(f'<rect x="{(x1+x2)/2-16}" y="12" width="32" height="34" fill="white"/>'); frac_half(d, (x1 + x2) / 2, 30)
    d.text(L, 162, it('X'), size=19); d.text(Rr, 162, it('Y'), size=19)
    d.line(200, 128, 225, 165, 1.3); ntext(d, 210, 186, W('lagged', med), med, size=15)
    d.line(300, 103, 330, 160, 1.3)
    for i, w in enumerate(W('copper_rod', med)): ntext(d, 330, 182 + i * 20, w, med, size=15)
    save(med, 47, 'diagram', d)
    ox, oy, u, t1, t2 = 40, 180, 85, 70, 150
    for n in range(1, 6):
        d = D(330, 230)
        d.arrow(ox, oy, ox, 40, 1.8, 11); d.arrow(ox, oy, ox + 2 * u + 45, oy, 1.8, 11)
        ntext(d, ox - 30, 30, W('temp', med), med, size=15, anchor='start')
        ntext(d, ox + 2 * u + 52, oy + 24, W('dist', med), med, size=15, anchor='start')
        d.text(ox - 6, t1 + 6, f'{it("θ")}{sub("1")}', size=18, anchor='end'); d.text(ox - 6, t2 + 6, f'{it("θ")}{sub("2")}', size=18, anchor='end')
        d.text(ox - 4, oy + 24, it('X'), size=18); d.text(ox + 2 * u, oy + 24, it('Y'), size=18)
        frac_half(d, ox + u / 2, oy + 24); frac_half(d, ox + 1.5 * u, oy + 24)
        d.line(ox + u, oy, ox + u, t1, 1.1, '4 3')
        d.line(ox, t2, ox + 2 * u, t2, 1.1, '4 3'); d.line(ox + 2 * u, oy, ox + 2 * u, t2, 1.1, '4 3')
        X2 = ox + 2 * u
        if n == 1:
            d.line(ox, t1, ox + u, t1, 1.8); curve(d, lambda x: t2 - (t2 - t1) * ((X2 - x) / u) ** 2.2, ox + u, X2)
        if n == 2:
            d.line(ox, t1, ox + u, t1, 1.8); curve(d, lambda x: t1 + (t2 - t1) * (1 - math.sqrt(max(0, 1 - ((x - ox - u) / u) ** 2))), ox + u, X2, n=200)
        if n == 3: d.poly([(ox, t1 + 5), (ox + u, t1 + 30), (X2, t2)], w=1.8)
        if n == 4:
            d.line(ox, t1 + 5, ox + u, t1 + 52, 1.8); curve(d, lambda x: t2 - (t2 - t1 - 52 + 5) * ((X2 - x) / u) ** 1.6 + 0 * x, ox + u, X2)
        if n == 5:
            d.line(ox, t1 + 5, ox + u, t1 + 25, 1.8); curve(d, lambda x: t1 + 25 + (t2 - t1 - 25) * ((x - ox - u) / u) ** 1.8, ox + u, X2)
        save(med, 47, f'option-{n}', d)

def frac_half(d, x, y):
    d.text(x - 4, y - 9, '1', size=12); d.line(x - 9, y - 5, x + 1, y - 5, 1.0); d.text(x - 4, y + 7, '2', size=12)
    d.text(x + 6, y, it('l'), size=18)

@reg(48)
def q48(med):
    d = D(320, 350); L, Rr, B = 70, 210, 310; s = 70  # 2h wide, so the ray at 45° just clears the far wall
    d.line(L, 120, L, B, 1.6); d.line(Rr, B - 3 * s, Rr, B, 1.6); d.line(L, B, Rr, B, 1.6)
    d.raw(f'<rect x="{L}" y="{B-s}" width="5" height="{s}" fill="#555"/>')
    ex, ey = L + 2 + 200, B - s - 200
    d.line(L + 2, B - s, ex, ey, 1.4)
    d.arrowhead(L + 2 + 90, B - s - 90, -45, 11)
    d.raw(f'<path d="M{ex+2},{ey-12} Q{ex+16},{ey-6} {ex+14},{ey+10} Q{ex+2},{ey+2} {ex+2},{ey-12} Z" fill="white" stroke="#111" stroke-width="1.4"/>'); d.dot(ex + 8, ey - 1, 2.5)
    dim(d, L - 22, B - s, B); d.text(L - 30, B - s / 2 + 6, it('h'), size=18, anchor='end')
    dim(d, Rr + 22, B - 3 * s, B); d.text(Rr + 30, B - 1.5 * s + 6, '3' + it('h'), size=18, anchor='start')
    d.line(L, B + 20, Rr, B + 20, 1.2); d.arrowhead(L, B + 20, 180, 9); d.arrowhead(Rr, B + 20, 0, 9)
    d.raw(f'<rect x="{(L+Rr)/2-16}" y="{B+8}" width="32" height="24" fill="white"/>'); d.text((L + Rr) / 2, B + 27, '2' + it('h'), size=18)
    save(med, 48, 'diagram', d)

@reg(49)
def q49(med):
    d = D(380, 270); tx, ty = 175, 120
    d.poly([(tx, ty - 55), (tx, ty + 55), (tx + 95, ty)], close=True, w=1.8, fill='white')
    d.text(tx + 14, ty - 22, '+', size=22); d.text(tx + 14, ty + 34, '−', size=22)
    d.line(tx + 50, ty - 30, tx + 50, ty - 70, 1.6); d.text(tx + 50, ty - 78, f'+{it("V")}{sub("CC")} = +5 V', size=17)
    d.line(tx + 50, ty + 30, tx + 50, ty + 70, 1.6); d.text(tx + 50, ty + 92, f'−{it("V")}{sub("CC")} = −5 V', size=17)
    d.poly([(40, 72), (40, ty - 25), (tx, ty - 25)], w=1.6); d.text(40, 64, '+1·5 V', size=17)
    d.poly([(tx, ty + 25), (40, ty + 25), (40, ty + 50)], w=1.6); d.dot(40, ty + 52, 3.5)
    d.text(40, ty + 82, f'{it("V")}{sub("in")}', size=18)
    d.dot(40, ty + 102, 3.5); d.line(40, ty + 102, 40, ty + 120, 1.6); ground(d, 40, ty + 120)
    d.poly([(tx + 95, ty), (330, ty), (330, ty + 30)], w=1.6); d.dot(330, ty + 32, 3.5)
    d.text(318, ty + 64, f'{it("V")}{sub("o")}', size=18, anchor='start')
    d.dot(330, ty + 102, 3.5); d.line(330, ty + 102, 330, ty + 120, 1.6); ground(d, 330, ty + 120)
    save(med, 49, 'diagram', d)
    ox, oy, sx, sy = 50, 115, 150, 15   # t: 0..2 s, V: -6..6
    X = lambda t: ox + t * sx; Y = lambda v: oy - v * sy
    vin = lambda t: -2.5 + 10 * (t % 1) if (t % 1) <= 0.5 else 2.5 - 10 * ((t % 1) - 0.5)
    lv = {1: (2.5, -2.5), 3: (5, 0), 4: (5, -5), 5: (-5, 5)}
    for n in range(1, 6):
        d = D(390, 230)
        for k in range(17): d.line(X(k / 8), Y(6), X(k / 8), Y(-6), 0.6)
        for v in range(-6, 7): d.line(X(0), Y(v), X(2), Y(v), 0.6)
        d.line(X(0), Y(-6), X(0), Y(6.6), 1.6); d.arrow(X(0), Y(-6), X(2) + 30, Y(-6), 1.6, 10)
        d.text(X(2) + 34, Y(-6) + 18, it('t'), size=18)
        for v in range(-6, 7, 2): d.text(X(0) - 6, Y(v) + 5, str(v).replace('-', '−'), size=12, anchor='end')
        for t in (0, 0.5, 1, 1.5, 2): d.text(X(t), Y(-6) + 18, f'{t:.2f}'.replace('.', '·'), size=12)
        d.raw(f'<text x="16" y="{oy}" font-family="Liberation Serif, Times New Roman, serif" font-size="13" text-anchor="middle" transform="rotate(-90 16 {oy})" fill="#111">Volt</text>')
        d.line(X(0), Y(1.5), X(2), Y(1.5), 1.0, '1.5 2')
        d.poly([(X(t), Y(vin(t))) for t in (0, 0.5, 1, 1.5, 2)], w=2)
        if n == 2:
            d.poly([(X(t), Y(2 * vin(t))) for t in (0, 0.5, 1, 1.5, 2)], w=1.8, dash='7 5')
        else:
            hi, lo = lv[n]; pts = []
            for t0, t1, v in ((0, 0.4, hi), (0.4, 0.6, lo), (0.6, 1.4, hi), (1.4, 1.6, lo), (1.6, 2, hi)):
                pts += [(X(t0), Y(v)), (X(t1), Y(v))]
            d.poly(pts, w=1.8, dash='7 5')
        d.text(X(0.12), Y(4.2) + 4, f'{it("V")}{sub("o")}', size=15)
        d.arrow(X(0.12) + 12, Y(4.2) + 4, X(0.33), Y(3.3) + 2, 1.1, 7)
        d.text(X(0.06), Y(0.8) + 4, f'{it("V")}{sub("in")}', size=15)
        d.arrow(X(0.06) + 2, Y(0.8) + 8, X(0.14), Y(vin(0.14)) + 2, 1.1, 7)
        save(med, 49, f'option-{n}', d)

@reg(50)
def q50(med):
    d = D(520, 190); g = 165; s = 110
    hatch_ground(d, 15, 505, g)
    R0 = s / (2 * math.sqrt(2)) * 1.0
    c = 260
    for x0, sgn in ((c - 2 * s, 1), (c, 1)):
        apex = (x0 + s, g - s)
        d.poly([(x0, g), apex, (x0 + 2 * s, g)], w=1.8)
        u = 1 / math.sqrt(2); k = 10
        d.poly([(apex[0] - k * u, apex[1] + k * u), (apex[0], apex[1] + 2 * k * u), (apex[0] + k * u, apex[1] + k * u)], w=1.2)
        d.text(x0 + s, g - 32, it('m'), size=19)
        for ax_, dirn in ((x0, 1), (x0 + 2 * s, -1)):
            r = 30
            a2 = -45 if dirn == 1 else -135
            d.raw(f'<path d="M{ax_+dirn*r},{g} A{r},{r} 0 0 {0 if dirn == 1 else 1} {ax_+r*math.cos(math.radians(a2)):.1f},{g+r*math.sin(math.radians(a2)):.1f}" fill="none" stroke="#111" stroke-width="1.2"/>')
    d.text(c - 2 * s + 32, g - 8, '45°', size=15, anchor='start'); d.text(c + 32, g - 8, '45°', size=15, anchor='start')
    rr = s * math.sqrt(2) / 2 * 0.62
    cy = g - rr * math.sqrt(2)
    d.circle(c, cy, rr, sw=1.8); d.text(c, cy + 7, it('M'), size=20)
    save(med, 50, 'diagram', d)

if __name__ == '__main__':
    qs = [int(a) for a in sys.argv[2:]] or sorted(R)
    for q in qs: R[q](sys.argv[1])
