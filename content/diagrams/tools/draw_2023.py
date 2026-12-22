"""Generator for the redrawn 2023 (2024 exam) Paper I diagrams (ADR-0038).

Each function draws one question's pictures, measured against the scan, and writes them
under ../2023/<medium>/qNN/. Run:  python3 -I tools/draw_2023.py ta 9 20
"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from svglib import *
from shape import outline_native
from draw_2026 import ceiling, spring, hermite, ground, ntext, FAM
from draw_2025 import gaxes, curve, dim, crosses, nand
from draw_2024 import hatch_ground, and_gate

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '2023')
R = {}
WORDS = {
    'tap': {'ta': 'திருகுபிடி', 'si': 'කරාමය'},
    'length': {'ta': 'நீளம்', 'si': 'දිග'},
}
def W(k, med): return WORDS[k][med]
def save(med, q, name, d):
    p = f'{OUT}/{med}/q{q:02d}'; os.makedirs(p, exist_ok=True)
    open(f'{p}/{name}.svg', 'w').write(outline_native(d.svg()))
def reg(q):
    def f(fn): R[q] = fn; return fn
    return f

def five_graphs(med, q, ylab, xlab, second):
    """Q9 and Q20: through 0, second shape, intercept or falling line, rising curve, 1/x."""
    ox, oy, w, h = 45, 165, 230, 145; L = ox + 185
    for n in range(1, 6):
        d = D(310, 200); gaxes(d, ox, oy, w, h, ylab, xlab)
        shape = {1: 'origin', 2: second[0], 3: second[1], 4: 'rise', 5: 'inverse'}[n]
        if shape == 'origin': d.line(ox, oy, L, oy - 95, 1.8)
        if shape == 'intercept': d.line(ox, oy - 40, L, oy - 120, 1.8)
        if shape == 'falling': d.line(ox, oy - 120, L - 20, oy, 1.8)
        if shape == 'offset': d.line(ox + 30, oy, L, oy - 95, 1.8)
        if shape == 'rise': curve(d, lambda x: oy - 2 - 125 * ((x - ox) / 170) ** 2.4, ox, ox + 170)
        if shape == 'inverse': curve(d, lambda x: oy - 8 - 120 * (12 / (x - ox + 12)) ** 1.3, ox + 6, L)
        save(med, q, f'option-{n}', d)

@reg(9)
def q9(med): five_graphs(med, 9, it('ρ'), it('T'), ('intercept', 'falling'))

@reg(20)
def q20(med): five_graphs(med, 20, it('m'), it('V'), ('offset', 'intercept'))

@reg(22)
def q22(med):
    d = D(330, 178); cx, cy, r = 160, 150, 140
    d.raw(f'<path d="M{cx-r},{cy} A{r},{r} 0 0 1 {cx+r},{cy} Z" fill="#ddd" stroke="#111" stroke-width="1.8"/>')
    for lab, f in (('A', 0), ('B', 0.16), ('C', 0.42), ('D', 0.66), ('E', 0.9)):
        y = cy - f * r; d.dot(cx, y, 3)
        d.text(cx + 8, y + (20 if lab == 'A' else 7), it(lab), size=18, anchor='middle' if lab == 'A' else 'start')
    save(med, 22, 'diagram', d)

@reg(23)
def q23(med):
    d = D(360, 210); x, r = 180, 42
    d.line(x, 10, x, 200, 1.8); d.arrowhead(x, 98, -90, 13); d.text(x + 10, 116, it('I'), size=19, anchor='start')
    for cx, lab, dx, anc in ((75, 'A', -r - 8, 'end'), (285, 'B', r + 8, 'start')):
        d.circle(cx, 105, r, sw=1.8, fill='none'); d.text(cx + dx, 112, it(lab), size=19, anchor=anc)
    save(med, 23, 'diagram', d)

def cabin(d, x, y):
    """A small gondola hanging from the rim point (x, y)."""
    d.line(x, y, x, y + 4, 1.2)
    d.raw(f'<path d="M{x-9},{y+5} Q{x},{y-1} {x+9},{y+5} Z" fill="white" stroke="#111" stroke-width="1.2"/>')
    d.raw(f'<rect x="{x-9}" y="{y+5}" width="18" height="12" rx="3" fill="white" stroke="#111" stroke-width="1.2"/>')
    d.line(x - 9, y + 11, x + 9, y + 11, 0.9); d.line(x - 3, y + 5, x - 3, y + 11, 0.9); d.line(x + 3, y + 5, x + 3, y + 11, 0.9)

@reg(24)
def q24(med):
    d = D(330, 260); cx, cy, r = 120, 125, 80
    d.line(cx - 6, cy, cx - 42, 250, 1.6); d.line(cx + 6, cy, cx + 42, 250, 1.6)
    d.line(cx - 2, cy, cx - 30, 250, 1.6); d.line(cx + 2, cy, cx + 30, 250, 1.6)
    d.line(cx - 55, 250, cx + 55, 250, 1.6)
    for k in range(12):
        a = math.radians(k * 30); d.line(cx, cy, cx + r * math.cos(a), cy - r * math.sin(a), 1.0)
    d.circle(cx, cy, r, sw=2.4, fill='none'); d.circle(cx, cy, 8, sw=1.4); d.circle(cx, cy, 3, sw=1.2)
    for k in range(12):
        a = math.radians(90 - k * 30); cabin(d, cx + r * math.cos(a), cy - r * math.sin(a) - 3)
    d.raw(f'<path d="M{cx-r*math.cos(math.radians(55))-6:.1f},{cy-(r+18)*math.sin(math.radians(55)):.1f} A{r+20},{r+20} 0 0 1 {cx-22},{cy-r-20}" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.arrowhead(cx - 20, cy - r - 20, 2, 12)
    d.text(cx, cy - r - 18, it('P'), size=19)
    d.text(cx + r + 20, cy + 14, it('Q'), size=19, anchor='start')
    d.text(cx, 246, it('R'), size=19)
    d.text(cx - r - 20, cy + 14, it('S'), size=19, anchor='end')
    sx = 285
    for k, rr in enumerate((8, 15, 22, 29)):
        a = math.radians(50)
        d.raw(f'<path d="M{sx-rr*math.cos(a):.1f},{cy-rr*math.sin(a):.1f} A{rr},{rr} 0 0 0 {sx-rr*math.cos(a):.1f},{cy+rr*math.sin(a):.1f}" fill="none" stroke="#111" stroke-width="1.4"/>')
    d.dot(sx, cy, 3); d.text(sx + 8, cy + 24, it('X'), size=19, anchor='start')
    save(med, 24, 'diagram', d)

@reg(29)
def q29(med):
    d = D(490, 250); x1, x2, x3, x4 = 140, 230, 320, 410; y1, y2, y3, y4, y5 = 30, 80, 125, 180, 225
    rlab = lambda x, y: d.text(x, y - 12, it('R'), size=17)
    d.dot(42, y3, 4); d.text(32, y3 + 7, it('A'), size=19, anchor='end')
    d.resistor(42, y3, x1, y3, n=6, amp=5, length=30); rlab(91, y3)
    d.line(x1, y1, x1, y5); d.line(x2, y1, x2, y5); d.line(x3, y1, x3, y5); d.line(x4, y1, x4, y5)
    for xa, xb in ((x1, x2), (x2, x3), (x3, x4)):
        for y in (y1, y5): d.resistor(xa, y, xb, y, n=6, amp=5, length=30); rlab((xa + xb) / 2, y)
    d.resistor(x2, y3, x3, y3, n=6, amp=5, length=30); rlab((x2 + x3) / 2, y3)
    for y in (y2, y4): d.resistor(x3, y, x4, y, n=6, amp=5, length=30); rlab((x3 + x4) / 2, y)
    d.line(x4, y3, 470, y3); d.dot(470, y3, 4); d.text(478, y3 + 7, it('B'), size=19, anchor='start')
    save(med, 29, 'diagram', d)

@reg(30)
def q30(med):
    d = D(450, 170); s = 130; h = s * math.sqrt(3) / 2; b, t = 160, 160 - h; g = 8
    up = lambda x0: [(x0, b), (x0 + s / 2, t), (x0 + s, b)]
    P = up(40)
    Q = [(40 + s / 2 + g * 1.15, t), (40 + s / 2 + g * 1.15 + s, t), (40 + s + g * 1.15, b)]
    Rr = up(40 + s + g * 2.3)
    for tri, lab, dy in ((P, 'P', 0.62), (Q, 'Q', 0.38), (Rr, 'R', 0.62)):
        d.poly(tri, close=True, w=1.8)
        cx = sum(p[0] for p in tri) / 3; d.text(cx, t + dy * h + 7, it(lab), size=19)
    ex, ey = 40 + s / 2 - 0.55 * s / 2, t + 0.55 * h
    d.line(5, ey + 35, ex, ey, 1.6); d.arrowhead(5 + (ex - 5) * 0.55, ey + 35 - 35 * 0.55, math.degrees(math.atan2(-35, ex - 5)), 11)
    save(med, 30, 'diagram', d)

Q32 = {  # (t, v) corners in graph units; a vertical pair means a bounce
    1: [(0, 0), (45, -85), (45, 62), (110, -62), (110, 46), (158, -46), (158, 33), (193, -33), (193, 20), (214, -20)],
    3: [(0, 0), (20, -85), (20, 62), (68, -62), (68, 52), (108, -52), (108, 43), (143, -43), (143, 33), (172, -33), (172, 20), (182, 0)],
    4: [(0, 0), (22, -85)] + [p for k in range(4) for p in ((22 + 44 * k, 85), (66 + 44 * k, -85))] + [(198, 85), (220, 0)],
    5: [(0, 0), (8, -85), (32, 60), (55, -58), (77, 44), (99, -44), (121, 31), (143, -30), (165, 18), (185, -14), (198, 0)],
}
def _q32_2():
    pts, t = [], 0
    for a in (85, 72, 61, 52, 44, 37, 31, 26, 22, 18, 15):
        pts += [(t, 0), (t + a / 2.2, -a)]; t += a / 2.2
    return pts + [(t, 0)]
Q32[2] = _q32_2()

@reg(32)
def q32(med):
    ox, oy = 40, 115
    for n in range(1, 6):
        d = D(310, 230)
        d.line(ox, 215, ox, 22, 1.8); d.arrowhead(ox, 14, -90, 11); d.arrow(ox, oy, ox + 255, oy, 1.8, 11)
        d.text(ox - 8, 22, it('v'), size=19, anchor='end'); d.text(ox + 262, oy + 7, it('t'), size=19, anchor='start')
        d.text(ox - 5, oy - 4, '0', size=16, anchor='end'); d.text(ox - 5, oy + 16, '0', size=16, anchor='end')
        d.poly([(ox + t, oy - v) for t, v in Q32[n]], w=1.6)
        save(med, 32, f'option-{n}', d)

@reg(33)
def q33(med):
    d = D(360, 260); bx, top, bot = 40, 20, 240; px1, px2 = 105, 345; yt, yb = 75, 185
    d.poly([(bx, 100), (bx, top), (225, top), (225, yt)], w=1.6)
    d.poly([(bx, 160), (bx, bot), (225, bot), (225, yb)], w=1.6)
    for i, y in enumerate((106, 118, 130, 142, 154)):
        d.line(bx - (15 if i % 2 == 0 else 8), y, bx + (15 if i % 2 == 0 else 8), y, 2.0 if i % 2 == 0 else 4.0)
    d.line(px1, yt, px2, yt, 3.2); d.line(px1, yb, px2, yb, 3.2)
    for x, lab, top_, side in ((175, 'Y', it('m'), -1), (265, 'X', '2' + it('m'), 1)):
        d.raw(f'<circle cx="{x}" cy="130" r="5" fill="#bbb" stroke="#111" stroke-width="1.2"/>')
        d.text(x, 113, top_, size=17); d.text(x + side * 9, 145, it(lab), size=18, anchor='start' if side > 0 else 'end')
    save(med, 33, 'diagram', d)

@reg(34)
def q34(med):
    d = D(430, 190); y = 110; ra, rb, xa, xb = 42, 64, 75, 330; tw = 5
    xa2, xb2 = xa + math.sqrt(ra * ra - tw * tw), xb - math.sqrt(rb * rb - tw * tw)
    d.line(xa2, y - tw, xb2, y - tw, 1.6); d.line(xa2, y + tw, xb2, y + tw, 1.6)
    aa, ab = math.degrees(math.asin(tw / ra)), math.degrees(math.asin(tw / rb))
    def arc(cx, r, a0, a1):
        p0 = (cx + r * math.cos(math.radians(a0)), y - r * math.sin(math.radians(a0)))
        p1 = (cx + r * math.cos(math.radians(a1)), y - r * math.sin(math.radians(a1)))
        d.raw(f'<path d="M{p0[0]:.1f},{p0[1]:.1f} A{r},{r} 0 1 0 {p1[0]:.1f},{p1[1]:.1f}" fill="none" stroke="#111" stroke-width="1.8"/>')
    arc(xa, ra, aa, -aa); arc(xb, rb, 180 + ab, 180 - ab)
    tx = 200
    d.poly([(tx - 9, y - 16), (tx + 9, y - 16), (tx + 6, y + 14), (tx - 6, y + 14)], close=True, w=1.4, fill='white')
    d.raw(f'<ellipse cx="{tx}" cy="{y-21}" rx="18" ry="8" fill="white" stroke="#111" stroke-width="1.4"/>')
    ntext(d, tx, y - 42, W('tap', med), med, size=16)
    d.text(xa - ra - 10, y + 7, it('A'), size=19, anchor='end'); d.text(xb + rb + 10, y + 7, it('B'), size=19, anchor='start')
    save(med, 34, 'diagram', d)

@reg(36)
def q36(med):
    d = D(330, 170); x0, s, cy = 60, 80, 105; rs = (34, 18, 7)
    pts_t = []; pts_b = []
    for k, r in enumerate(rs):
        a, b = x0 + k * s, x0 + (k + 1) * s
        pts_t += [(a + (6 if k else 0), cy - r), (b, cy - r)]; pts_b += [(a + (6 if k else 0), cy + r), (b, cy + r)]
    d.poly(pts_t, w=1.6); d.poly(pts_b, w=1.6)
    d.raw(f'<path d="M{x0+3*s},{cy-rs[2]} A4,{rs[2]} 0 0 1 {x0+3*s},{cy+rs[2]}" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.raw(f'<ellipse cx="{x0}" cy="{cy}" rx="9" ry="{rs[0]}" fill="white" stroke="#111" stroke-width="1.6"/>')
    for k, r in enumerate(rs):
        a, b = x0 + k * s + 10, x0 + (k + 1) * s - 4
        crosses(d, a, cy - r, b, cy - r, -1, step=15, r=3.4, off=9); crosses(d, a, cy + r, b, cy + r, 1, step=15, r=3.4, off=9)
    for k in range(3):
        a, b = x0 + k * s + 2, x0 + (k + 1) * s - 2
        d.line(a + 8, 22, b - 8, 22, 1.2); d.arrowhead(a, 22, 180, 9); d.arrowhead(b, 22, 0, 9)
        d.text((a + b) / 2, 14, it('l'), size=17)
    d.text(x0 - 16, cy + 7, it('A'), size=19, anchor='end'); d.text(x0 + 3 * s + 12, cy + 7, it('B'), size=19, anchor='start')
    save(med, 36, 'diagram', d)
    ox, oy, u = 45, 175, 55
    for n in range(1, 6):
        d = D(330, 215)
        d.arrow(ox, oy, ox, 22, 1.8, 11); d.arrow(ox, oy, ox + 3 * u + 50, oy, 1.8, 11)
        d.text(ox - 4, 22, f'{it("Q")}/{it("t")}', size=18, anchor='end')
        ntext(d, ox + 3 * u + 54, oy + 6, W('length', med), med, size=15, anchor='start')
        d.text(ox - 8, oy + 2, '0', size=17, anchor='end'); d.text(ox, oy + 22, '0', size=17)
        for k, lab in ((1, it('l')), (2, '2' + it('l')), (3, '3' + it('l'))): d.text(ox + k * u, oy + 22, lab, size=17)
        if n == 1: pts = [(0, 0), (1, 75), (2, 105), (3, 120)]
        if n == 2: pts = [(0, 0), (3, 125)]
        if n == 3: pts = [(0, 120), (1, 105), (2, 75), (3, 0)]
        if n == 4: pts = [(0, 85), (1, 85), (1, 52), (2, 52), (2, 27), (3, 27)]
        if n == 5: pts = [(0, 85), (3, 85)]
        P = [(ox + t * u, oy - v) for t, v in pts]
        for k in (1, 2, 3):
            ys = [y for x, y in P if abs(x - (ox + k * u)) < 0.1]
            if not ys:
                x = ox + k * u; (t0, v0), (t1, v1) = next(((a, b) for a, b in zip(pts, pts[1:]) if a[0] <= k <= b[0]))
                ys = [oy - (v0 + (v1 - v0) * (k - t0) / (t1 - t0))]
            if min(ys) < oy - 1: d.line(ox + k * u, oy, ox + k * u, min(ys), 1.1, '4 3')
        d.poly(P, w=1.8)
        save(med, 36, f'option-{n}', d)

@reg(37)
def q37(med):
    d = D(220, 300); x = 95; lt, ls = 210, 200
    ceiling(d, 45, 145, 22)
    d.raw(f'<rect x="{x-5}" y="22" width="10" height="{ls-22-22}" fill="white" stroke="#111" stroke-width="1.5"/>')
    d.line(x - 5, 100, x + 5, 100, 1.5)
    for k, y in enumerate(range(lt - 30, 285, 11)):
        for xx in range(8 + (k % 2) * 9, 205, 18): d.line(xx, y, xx + 10, y, 1.0)
    d.circle(x, lt, 28, sw=1.8, fill='white'); d.text(x, lt + 7, it('V'), size=19)
    save(med, 37, 'diagram', d)

@reg(38)
def q38(med):
    d = D(380, 280); L, Rr, t, hh = 40, 340, 20, 62
    for k, fill in enumerate(('#efefef', '#c9c9c9', '#efefef', '#c9c9c9')):
        d.raw(f'<rect x="{L}" y="{t+k*hh}" width="{Rr-L}" height="{hh}" fill="{fill}"/>')
    for k in range(5):
        y = t + k * hh; d.line(8, y, 372, y, 1.4, '7 5'); d.line(L + 20, y, Rr - 20, y, 1.6)
    for k in range(4):
        y = t + k * hh + hh / 2 + 7
        d.text(115, y, str(k + 1), size=20); d.text(265, y, f'{it("n")}{sub(str(k + 1))}', size=20)
    bx, by = 170, t + hh; th = math.radians(38); top = (bx + hh * math.tan(th), t)
    d.line(bx, t - 12, bx, by, 1.1, '3 3')
    d.line(*top, bx, by, 1.6); d.arrowhead(bx + 0.62 * (top[0] - bx), by - 0.62 * hh, math.degrees(math.atan2(hh, bx - top[0])), 11)
    r = 22; d.raw(f'<path d="M{bx},{by-r} A{r},{r} 0 0 1 {bx+r*math.sin(th):.1f},{by-r*math.cos(th):.1f}" fill="none" stroke="#111" stroke-width="1.1"/>')
    d.text(bx + 9, by - r - 8, it('θ'), size=17)
    save(med, 38, 'diagram', d)

@reg(39)
def q39(med):
    d = D(320, 220); L, Rr, T, B = 20, 300, 70, 180
    for cx, lab in ((105, '3 μF'), (215, '6 μF')):
        d.line(cx - 6, T - 30, cx - 6, T + 30, 2.2); d.line(cx + 6, T - 30, cx + 6, T + 30, 2.2); d.text(cx, T - 40, lab, size=17)
    d.poly([(99, T), (L, T), (L, B), (150, B)], w=1.8); d.line(111, T, 209, T, 1.8)
    d.poly([(221, T), (Rr, T), (Rr, B), (162, B)], w=1.8)
    d.line(150, B - 20, 150, B + 20, 2.2); d.line(162, B - 11, 162, B + 11, 4.5)
    d.text(156, B + 40, '9 V', size=17)
    save(med, 39, 'diagram', d)

@reg(40)
def q40(med):
    d = D(460, 300); d.raw('<g transform="translate(40,0)">'); L, n1, n2, T = 40, 150, 360, 40; C = (265, 140); n3y, n4y, B = 225, 225, 280
    lab = lambda x, y, t, a='middle': d.text(x, y, t, size=16, anchor=a)
    d.line(L, T, L, 135); d.line(L, 149, L, B); d.cell(L, 142, horizontal=False, long=30, short=14)
    lab(L - 22, 148, '6·5 V', 'end')
    d.resistor(L, T, n1, T, n=6, amp=5, length=30); lab((L + n1) / 2, T - 12, '2 Ω')
    d.resistor(n1, T, n2, T, n=6, amp=5, length=30); lab((n1 + n2) / 2, T - 12, '1 Ω')
    d.resistor(n1, T, *C, n=6, amp=5, length=30); lab(220, 74, '2 Ω', 'start')
    d.resistor(n2, T, *C, n=6, amp=5, length=30); lab(292, 74, '8 Ω', 'end')
    d.resistor(*C, n2, n3y, n=6, amp=5, length=30); lab(298, 202, '4 Ω', 'end')
    d.dot(*C, 3.5)
    d.resistor(n2, T, n2, n3y, n=6, amp=5, length=34); lab(n2 + 10, 138, '2 Ω', 'start')
    d.resistor(n2, n3y, n2, B, n=6, amp=5, length=30); lab(n2 + 10, 258, '4 Ω', 'start')
    d.resistor(n1, T, n1, n4y, n=6, amp=5, length=34); lab(n1 + 10, 138, '6 Ω', 'start')
    d.resistor(n1, n4y, n1, B, n=6, amp=5, length=30); lab(n1 + 10, 258, '12 Ω', 'start')
    d.resistor(n1, n4y, n2, n3y, n=6, amp=5, length=30); lab((n1 + n2) / 2, n3y + 22, '10 Ω')
    d.line(L, B, n2, B); d.raw('</g>')
    save(med, 40, 'diagram', d)

@reg(41)
def q41(med):
    d = D(160, 330); x = 80
    ceiling(d, 35, 125, 20)
    d.line(x, 20, x, 80, 1.6)
    d.rect(x - 28, 80, 56, 42, sw=1.8); d.text(x, 108, it('A'), size=19)
    spring(d, x, 122, 268, turns=15, r=12, lead=18)
    d.rect(x - 28, 268, 56, 42, sw=1.8); d.text(x, 296, it('B'), size=19)
    save(med, 41, 'diagram', d)

@reg(43)
def q43(med):
    d = D(420, 290); L, M, Rr, T, B = 90, 230, 350, 30, 220; ay = 125
    d.line(L, T, Rr, T); d.line(L, B, Rr, B)
    d.line(L, T, L, 110); d.line(L, 122, L, B); d.cell(L, 116, horizontal=False, long=30, short=14)
    d.line(L - 15, 110, L - 30, 110, 1.4); d.text(L - 34, 116, '12 V', size=17, anchor='end')
    d.line(L, B, L, 250); ground(d, L, 250)
    d.resistor(M, T, M, ay, n=7, amp=5, length=46); d.text(M + 10, 82, '60 Ω', size=16, anchor='start')
    d.resistor(M, ay, M, B, n=7, amp=5, length=46); d.text(M + 10, 182, '20 Ω', size=16, anchor='start')
    d.resistor(Rr, T, Rr, B, n=11, amp=6, length=110); d.text(Rr + 12, ay + 6, '100 Ω', size=16, anchor='start')
    for x, y in ((M, T), (M, ay), (M, B), (L, B)): d.dot(x, y, 3.5)
    d.text(M - 7, ay + 6, it('A'), size=18, anchor='end')
    d.line(M, ay, 270, ay, 1.6); d.meter(285, ay, it('V'), r=15); d.text(258, ay - 8, '−', size=16)
    d.text(306, ay - 12, f'+{it("B")}', size=16, anchor='start')
    d.raw(f'<path d="M300,{ay} C318,{ay} 312,{ay+22} 330,{ay+22}" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.arrow(330, ay + 22, Rr - 2, ay + 22, 1.6, 9)
    d.text(Rr - 10, ay + 48, it('R'), size=17, anchor='end')
    save(med, 43, 'diagram', d)
    spec = {  # y range of the axis, labelled ticks, line or curve in (R, V)
        1: (-4, 10.5, (9, -3), lambda r: -3 + 0.12 * r),
        2: (-3, 10.5, (9,), lambda r: 0.085 * r),
        3: (-3, 10.5, (9, 3), lambda r: 3 * (1 - r / 25) ** 2 if r < 25 else 8.5 * ((r - 25) / 75) ** 1.4),
        4: (-10.5, 4.5, (3, -9), lambda r: 3 - 0.12 * r),
        5: (-6, 10.5, (3, -3), lambda r: -3 + 0.06 * r),
    }
    ox, sx, sy = 60, 1.8, 11
    for n, (lo, hi, labs, f) in spec.items():
        oy = 36 + hi * sy; d = D(330, oy - lo * sy + 12)
        d.line(ox, oy - lo * sy, ox, oy - hi * sy + 8, 1.8); d.arrowhead(ox, oy - hi * sy, -90, 11)
        d.arrow(ox, oy, ox + 205, oy, 1.8, 11)
        d.text(ox - 4, oy - hi * sy - 6, f'{it("V")} (V)', size=16, anchor='end')
        d.text(ox + 210, oy + 18, f'{it("R")} (Ω)', size=16, anchor='start')
        for v in range(-9, 10, 3):
            if lo < v < hi and v: d.line(ox - 4, oy - v * sy, ox + 4, oy - v * sy, 1.3)
        for v in labs: d.text(ox - 8, oy - v * sy + 6, ('+' if v > 0 else '−') + str(abs(v)), size=15, anchor='end')
        d.text(ox - 8, oy - 4, '0', size=15, anchor='end')
        for r in (0, 25, 50, 75, 100):
            if r: d.line(ox + r * sx, oy - 4, ox + r * sx, oy + 4, 1.3)
            d.text(ox + r * sx + (5 if r == 0 else 0), oy + 18, str(r), size=14)
        curve(d, lambda x: oy - f((x - ox) / sx) * sy, ox, ox + 100 * sx, n=120)
        save(med, 43, f'option-{n}', d)

@reg(44)
def q44(med):
    d = D(430, 250); th = math.radians(30); ox, oy = 30, 225; Lr = 330
    ux, uy = math.cos(th), -math.sin(th); px, py = -uy, ux  # along the slope, and its downward normal
    tx, ty = ox + Lr * ux, oy + Lr * uy
    d.line(ox, oy, tx, ty, 1.8); d.line(ox, oy, ox + 165, oy, 1.6)
    for k in range(1, 26):
        x, y = ox + k * 12.5 * ux, oy + k * 12.5 * uy; d.line(x, y, x + 8 * px - 3 * ux, y + 8 * py - 3 * uy, 1.1)
    d.raw(f'<path d="M{ox+75},{oy} A75,75 0 0 0 {ox+75*ux:.1f},{oy+75*uy:.1f}" fill="none" stroke="#111" stroke-width="1.3"/>')
    d.text(ox + 58, oy - 6, it('θ'), size=18)
    pr = 15; pc = (tx + 14 * ux, ty + 14 * uy)
    d.poly([(tx - 20 * ux + 3 * px, ty - 20 * uy + 3 * py), (pc[0] + 3 * px, pc[1] + 3 * py), (pc[0] - 3 * px, pc[1] - 3 * py), (tx - 20 * ux - 3 * px, ty - 20 * uy - 3 * py)], close=True, w=1.2, fill='white')
    d.circle(*pc, pr, sw=1.8, fill='none'); d.dot(*pc, 2.5)
    s0 = 150; bw, bh = 40, 30
    c0 = (ox + s0 * ux, oy + s0 * uy)
    box = [c0, (c0[0] + bw * ux, c0[1] + bw * uy), (c0[0] + bw * ux - bh * px, c0[1] + bw * uy - bh * py), (c0[0] - bh * px, c0[1] - bh * py)]
    d.poly(box, close=True, w=1.6, fill='#aaa')
    sx, sy = c0[0] + bw * ux - bh / 2 * px, c0[1] + bw * uy - bh / 2 * py
    tan_pt = (pc[0] - pr * px, pc[1] - pr * py)
    d.line(sx, sy, tan_pt[0], tan_pt[1], 1.4)
    hx = pc[0] + pr; d.line(hx, pc[1], hx, 160, 1.4); d.w = max(d.w, hx + 60)
    d.rect(hx - 22, 160, 44, 34, sw=1.6, fill='#aaa'); d.text(hx + 30, 184, it('M'), size=19, anchor='start')
    d.text(c0[0] - bh * px - 8, c0[1] - bh * py - 6, it('M'), size=19, anchor='end')
    save(med, 44, 'diagram', d)

def truth_table(d, x0, y0, rows, c=42, r0=30):
    d.rect(x0, y0, 3 * c, len(rows) * r0, sw=1.6)
    for i in range(1, len(rows)): d.line(x0, y0 + i * r0, x0 + 3 * c, y0 + i * r0, 1.2)
    for j in (1, 2): d.line(x0 + j * c, y0, x0 + j * c, y0 + len(rows) * r0, 1.2)
    for i, row in enumerate(rows):
        for j, t in enumerate(row): d.text(x0 + j * c + c / 2, y0 + i * r0 + 22, it(t) if i == 0 else t, size=19)

def not_gate(d, x, y):
    d.poly([(x, y - 9), (x, y + 9), (x + 16, y)], close=True, w=1.5, fill='white'); d.circle(x + 20, y, 4, sw=1.4)
    return x + 24

def hop_line(d, x1, x2, y, hops):
    """Horizontal wire from x1 to x2 that hops over the vertical wires at the x values in hops."""
    xs = sorted(h for h in hops if min(x1, x2) + 6 < h < max(x1, x2) - 6)
    p = f'M{x1},{y}'
    for h in xs: p += f' H{h-6} A6,6 0 0 1 {h+6},{y}'
    d.raw(f'<path d="{p} H{x2}" fill="none" stroke="#111" stroke-width="1.6"/>')

Q46 = {1: (('A', 'B'), ("A'", 'B')), 2: (('A', 'B'), ("A'", "B'")), 3: (("A'", "B'"), ("B'", 'A')),
       4: (("A'", "B'"), ("A'", 'B')), 5: (('A', 'B'), ("B'", 'A'))}

@reg(46)
def q46(med):
    d = D(150, 160); truth_table(d, 12, 6, [('A', 'B', 'F'), ('0', '0', '1'), ('0', '1', '0'), ('1', '0', '1'), ('1', '1', '0')])
    save(med, 46, 'diagram', d)
    rows = {'A': 30, 'B': 80}; bus = {'A': 50, 'B': 60, "A'": 122, "B'": 136}
    gx, gys = 175, (55, 150)
    for n, gates in Q46.items():
        d = D(360, 185)
        ins = {}
        for g, (s1, s2) in enumerate(gates):
            ins.setdefault(s1, []).append(gys[g] - 12); ins.setdefault(s2, []).append(gys[g] + 12)
        span = {s: (min(ys + [rows[s[0]]]), max(ys + [rows[s[0]]])) for s, ys in ins.items()}
        crosses_at = lambda y, skip: [bus[s] for s, (a, b) in span.items() if s != skip and a < y < b]
        for X in ('A', 'B'):
            y = rows[X]; d.dot(30, y, 3.5); d.text(20, y + 7, it(X), size=19, anchor='end')
            neg = X + "'" in ins
            end = 76 if neg else bus[X]
            hop_line(d, 30, end, y, crosses_at(y, X))
            if X in ins and neg: d.dot(bus[X], y, 3.2)
            if neg:
                o = not_gate(d, 76, y); hop_line(d, o, bus[X + "'"], y, crosses_at(y, X + "'"))
        for s, (a, b) in span.items(): d.line(bus[s], a, bus[s], b, 1.6)
        for s, ys in ins.items():
            for y in ys:
                hop_line(d, bus[s], gx, y, crosses_at(y, s))
                if span[s][0] < y < span[s][1]: d.dot(bus[s], y, 3.2)
        outs = [nand(d, gx, gy, w=46, h=46) for gy in gys]
        fy = 102
        d.poly([outs[0], (248, outs[0][1]), (248, fy - 12), (265, fy - 12)], w=1.6)
        d.poly([outs[1], (248, outs[1][1]), (248, fy + 12), (265, fy + 12)], w=1.6)
        o = nand(d, 265, fy, w=46, h=46)
        d.line(*o, 335, fy, 1.6); d.dot(335, fy, 3.5); d.text(342, fy + 7, it('F'), size=19, anchor='start')
        save(med, 46, f'option-{n}', d)

@reg(47)
def q47(med):
    d = D(330, 210)
    for i in range(8):
        for j in range(7):
            x, y = 110 + i * 29, 22 + j * 28
            if (j == 3 and x < 165) or (i, j) == (4, 2): continue
            d.line(x - 4, y - 4, x + 4, y + 4, 1.2); d.line(x - 4, y + 4, x + 4, y - 4, 1.2)
    d.poly([(15, 61), (15, 151), (93, 106)], close=True, w=1.8, fill='white')
    d.arrow(93, 106, 160, 106, 1.8, 11); d.text(132, 98, it('v'), size=18)
    d.text(226, 85, it('B'), size=18)
    save(med, 47, 'diagram', d)

@reg(48)
def q48(med):
    d = D(420, 130); x0, x1, xm, cy, R0, R1 = 40, 380, 215, 55, 34, 32
    d.poly([(x0, cy - R0), (xm, cy - 3), (x1, cy - R1)], w=1.6); d.poly([(x0, cy + R0), (xm, cy + 3), (x1, cy + R1)], w=1.6)
    d.raw(f'<ellipse cx="{x0}" cy="{cy}" rx="7" ry="{R0}" fill="white" stroke="#111" stroke-width="1.6"/>')
    d.raw(f'<path d="M{x1},{cy-R1} A7,{R1} 0 0 1 {x1},{cy+R1}" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.raw(f'<path d="M{x1},{cy-R1} A7,{R1} 0 0 0 {x1},{cy+R1}" fill="none" stroke="#111" stroke-width="1.2" stroke-dasharray="4 3"/>')
    d.dot(x0, cy, 2.5); d.arrow(x0, cy, x0 + 50, cy, 1.4, 10); d.text(x0 + 56, cy + 6, it('I'), size=18, anchor='start')
    d.arrow(xm - 25, cy, xm + 25, cy, 1.4, 10)
    d.arrow(x0, cy + R0 - 1, x0 + 70, cy + R0 - 3, 1.4, 10); d.text(x0 + 78, cy + R0 + 10, it('x'), size=18, anchor='start')
    save(med, 48, 'diagram', d)
    ox, oy, w, h = 45, 175, 240, 150; xm = ox + 100; xe = ox + 200
    for n in range(1, 6):
        d = D(320, 215); gaxes(d, ox, oy, w, h, f'{it("v")}{sub(it("d"))}', it('x'))
        if n != 5: d.line(xm, oy - 4, xm, oy + 4, 1.4)
        if n == 1:
            d.line(xm, oy, xm, oy - 120, 1.1, '4 3'); d.poly([(ox, oy - 25), (xm, oy - 120), (xe, oy - 20)], w=1.8)
        if n in (2, 4):
            top = 132 if n == 2 else 112; base = 25
            f = lambda x, top=top: oy - base - (top - base) * (25 / (abs(x - xm) + 25)) ** 1.6
            d.line(xm, oy, xm, oy - top, 1.1, '4 3')
            if n == 2:
                g = lambda x: oy - base - 1800 / (abs(x - xm) + 13) + 1800 / 113  # grows without limit at the waist
                curve(d, g, ox, xm - 6); curve(d, g, xm + 6, xe)
            else:
                curve(d, f, ox, xm, n=120); curve(d, f, xm, xe, n=120)
        if n == 3:
            f = lambda x: oy - 112 * (1 - abs(x - xm) / 100) ** 2.2
            d.line(xm, oy, xm, oy - 112, 1.1, '4 3'); curve(d, f, ox, xm, n=120); curve(d, f, xm, xe, n=120)
        if n == 5: d.line(ox, oy - 70, xe, oy - 70, 1.8)
        save(med, 48, f'option-{n}', d)

@reg(50)
def q50(med):
    d = D(290, 340); cx, cy, r = 140, 125, 68
    ceiling(d, 80, 200, 20)
    d.circle(cx, cy, r, sw=1.8, fill='white'); d.circle(cx, cy, r / 2, sw=1.8, fill='white')
    d.raw(f'<rect x="{cx-5}" y="20" width="10" height="{cy-20+5}" fill="white" stroke="#111" stroke-width="1.4"/>')
    a = math.radians(30); d.arrow(cx, cy, cx + r * math.cos(a), cy - r * math.sin(a), 1.4, 11)
    d.text(cx + 0.62 * r * math.cos(a) + 4, cy - 0.62 * r * math.sin(a) + 20, it('r'), size=18)
    b = math.radians(150); d.arrow(cx, cy, cx + r / 2 * math.cos(b), cy - r / 2 * math.sin(b), 1.4, 9)
    d.text(cx - 20, cy + 8, it('r'), size=15); d.line(cx - 26, cy + 12, cx - 14, cy + 12, 1.0); d.text(cx - 20, cy + 27, '2', size=15)
    d.text(cx - r - 8, cy + 6, it('M'), size=19, anchor='end')
    for x in (cx - r / 2, cx + r):
        d.line(x, cy, x, 285, 1.4); d.rect(x - 22, 285, 44, 36, sw=1.6, fill='#aaa')
    d.text(cx - r / 2 - 30, 310, it('M'), size=19, anchor='end'); d.text(cx + r + 30, 310, it('M'), size=19, anchor='start')
    save(med, 50, 'diagram', d)

if __name__ == '__main__':
    qs = [int(a) for a in sys.argv[2:]] or sorted(R)
    for q in qs: R[q](sys.argv[1])
