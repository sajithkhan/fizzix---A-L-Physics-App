"""Generator for the redrawn 2025 Paper I diagrams (ADR-0038).

Each function draws one question's pictures, measured against the scan, and writes them
under ../2025/<medium>/qNN/. Run:  python3 -I tools/draw_2025.py ta 11 15
Q21 (a drawing of a person bending) keeps its scan, as 2026 Q32 does.
"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from svglib import *
from shape import outline_native
from draw_2026 import ceiling, spring, hermite, ground, curve_arrow, ntext, FAM

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '2025')
R = {}
WORDS = {
    'force_n': {'ta': ['விசை'], 'si': ['බලය']},
    'copper_plate': {'ta': ['செப்புத்', 'தட்டு'], 'si': ['තඹ තැටිය']},
}
def W(k, med): return WORDS[k][med] or WORDS[k]['ta']
def save(med, q, name, d):
    p = f'{OUT}/{med}/q{q:02d}'; os.makedirs(p, exist_ok=True)
    open(f'{p}/{name}.svg', 'w').write(outline_native(d.svg()))

def gaxes(d, ox, oy, w, h, ylab, xlab, zeros=True, size=19):
    """Graph axes as two full lines with arrowheads; labels at the tips."""
    d.arrow(ox, oy, ox, oy - h, 1.8, 11); d.arrow(ox, oy, ox + w, oy, 1.8, 11)
    d.text(ox - 6, oy - h + 6, ylab, size=size, anchor='end')
    d.text(ox + w + 2, oy + 24, xlab, size=size, anchor='start')
    if zeros:
        d.text(ox - 8, oy + 2, '0', size=18, anchor='end'); d.text(ox + 8, oy + 22, '0', size=18)

def dim(d, x, y1, y2, w=1.4, size=10):
    """Vertical dimension line with an arrowhead at each end."""
    d.line(x, y1 + size * 0.8, x, y2 - size * 0.8, w); d.arrowhead(x, y1, -90, size); d.arrowhead(x, y2, 90, size)

def curve(d, f, x0, x1, n=80, w=1.8, dash=None):
    d.poly([(x0 + (x1 - x0) * i / n, f(x0 + (x1 - x0) * i / n)) for i in range(n + 1)], w=w, dash=dash)

def reg(q):
    def f(fn): R[q] = fn; return fn
    return f

@reg(11)
def q11(med):
    d = D(420, 110); cx, cy = 210, 62
    d.raw(f'<ellipse cx="{cx}" cy="{cy}" rx="190" ry="20" fill="none" stroke="#111" stroke-width="1.4" stroke-dasharray="7 5"/>')
    d.line(cx, cy - 9, cx, cy + 9, 1.8); d.line(cx, cy, cx + 186, cy, 1.8); d.dot(cx + 190, cy, 7)
    d.raw(f'<path d="M{cx+175},{cy-38} Q{cx+150},{cy-50} {cx+118},{cy-46}" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.arrowhead(cx + 116, cy - 46, 178, 12)
    d.text(cx + 190, cy + 40, '1 kg', size=18)
    save(med, 11, 'diagram', d)

@reg(15)
def q15(med):
    d = D(190, 330); cx = 95
    ceiling(d, 50, 150, 22)
    d.line(cx, 22, cx, 225, 1.6)
    d.raw(f'<path d="M{cx},225 c 9,3 9,11 0,13 c -9,2 -9,10 0,13" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.line(cx, 251, cx, 262, 1.6)
    d.poly([(cx - 14, 262), (cx + 14, 262), (cx + 20, 296), (cx - 20, 296)], w=1.6, close=True, fill='#bbb')
    d.text(cx - 28, 290, it('m'), size=21, anchor='end')
    d.arrow(cx + 32, 262, cx + 32, 230, 1.6, 10); d.text(cx + 40, 252, it('y'), size=21, anchor='start')
    save(med, 15, 'diagram', d)
    ox, oy, w, h = 50, 175, 230, 150; L = ox + 190
    for n in range(1, 6):
        d = D(310, 210); gaxes(d, ox, oy, w, h, it('λ'), it('y'))
        if n == 1: d.line(ox, oy - 85, L, oy - 85, 1.8)
        if n == 2: d.line(ox, oy - 45, L, oy - 140, 1.8)
        if n == 3: curve(d, lambda x: oy - 18 - 105 * math.exp(-(x - ox) / 60), ox, L)
        if n == 4: curve(d, lambda x: oy - 40 - 100 * ((x - ox) / 180) ** 2, ox, ox + 180)
        if n == 5: curve(d, lambda x: oy - 120 * ((x - ox) / 180) ** 2, ox, ox + 180)
        save(med, 15, f'option-{n}', d)

@reg(17)
def q17(med):
    d = D(300, 250); ox, oy, s = 55, 205, 36
    for k in range(1, 5):
        d.line(ox + k * s, oy, ox + k * s, oy - 4 * s, 1.2, '5 4'); d.line(ox, oy - k * s, ox + 4 * s, oy - k * s, 1.2, '5 4')
        d.text(ox + k * s, oy + 22, str(k), size=18); d.text(ox - 10, oy - k * s + 6, str(k), size=18, anchor='end')
    d.arrow(ox, oy, ox, oy - 4 * s - 40, 1.8, 11); d.arrow(ox, oy, ox + 4 * s + 30, oy, 1.8, 11)
    d.text(ox - 10, oy + 2, '0', size=18, anchor='end'); d.text(ox + 6, oy + 22, '0', size=18)
    d.line(ox, oy, ox + 4 * s, oy - 4 * s, 1.8)
    d.text(ox - 6, oy - 4 * s - 46, f'{it("v")} (m s{sup("−1")})', size=18)
    d.text(ox + 4 * s + 36, oy + 8, f'{it("t")} (s)', size=18, anchor='start')
    save(med, 17, 'diagram', d)

@reg(18)
def q18(med):
    d = D(250, 250); s = 46; x0, y0 = 33, 27
    for i in range(5):
        for j in range(5): d.dot(x0 + i * s, y0 + j * s, 2.2)
    cx, cy = x0 + 2 * s, y0 + 3 * s - 4
    for r, lab in ((1.55 * s, 'A'), (0.82 * s, 'B')):
        d.raw(f'<path d="M{cx-r:.1f},{cy} A{r:.1f},{r:.1f} 0 0 1 {cx+r:.1f},{cy}" fill="none" stroke="#111" stroke-width="2"/>')
        a = math.radians(125); px, py = cx + r * math.cos(a), cy - r * math.sin(a)
        d.arrowhead(px, py, math.degrees(math.atan2(math.cos(a), math.sin(a))), 13)
        d.text(px - 2, py - 14, it(lab), size=20)
    save(med, 18, 'diagram', d)

@reg(24)
def q24(med):
    d = D(400, 260); L, Rr, T, M = 50, 350, 30, 140
    d.line(L, T, 110, T); d.cell(115, T); d.line(120, T, 240, T)
    d.line(240, T, 268, T - 14, 1.8); d.line(270, T, Rr, T)  # open switch
    d.line(L, T, L, M); d.line(Rr, T, Rr, M); d.line(L, M, Rr, M, 2.6)
    d.dot(L, M, 6); d.dot(Rr, M, 6)
    d.text(L - 12, M + 8, it('A'), size=21, anchor='end'); d.text(Rr + 12, M + 8, it('B'), size=21, anchor='start')
    by = 210; jx = 230
    d.raw(f'<path d="M{L},{M} Q{L+2},{by} {L+50},{by}" fill="none" stroke="#111" stroke-width="2"/>')
    d.line(L + 50, by, 105, by); d.cell(110, by); d.line(115, by, 160, by)
    d.meter(176, by, it('G'), r=16)
    d.raw(f'<path d="M192,{by} L{jx-12},{by} Q{jx},{by} {jx},{by-14} L{jx},{M+10}" fill="none" stroke="#111" stroke-width="2"/>')
    d.arrowhead(jx, M + 2, -90, 9)
    d.text(110, by + 38, it('E'), size=21)
    save(med, 24, 'diagram', d)

@reg(26)
def q26(med):
    ox, w = 50, 240; L = ox + 200
    for n in range(1, 6):
        top = n <= 3
        d = D(330, 230); oy = 70 if top else 190
        h = 50 if top else 160
        d.line(ox, 215 if top else oy, ox, oy - h + 10, 1.8); d.arrowhead(ox, oy - h, -90, 11)
        d.arrow(ox, oy, ox + w, oy, 1.8, 11)
        d.text(ox - 6, oy - h + 6, it('E'), size=19, anchor='end')
        d.text(ox + w + 4, oy + 8, it('H'), size=19, anchor='start')
        d.text(ox - 8, oy + 2, '0', size=18, anchor='end'); d.text(ox + 8, oy + 22, '0', size=18)
        if n == 1: curve(d, lambda x: oy + 8 + 135 * math.exp(-(x - ox) / 45), ox + 1, L)
        if n == 2: d.line(ox, oy + 30, L, oy + 115, 1.8)
        if n == 3: curve(d, lambda x: oy + 30 + 110 * (1 - math.exp(-(x - ox) / 110)), ox, L)
        if n == 4: curve(d, lambda x: oy - 7 - 140 * math.exp(-(x - ox) / 55), ox, L)
        if n == 5: curve(d, lambda x: oy - 12 - 120 * ((x - ox) / 185) ** 2, ox, ox + 185)
        save(med, 26, f'option-{n}', d)

@reg(27)
def q27(med):
    d = D(340, 250); L, Rr, T, B, wl = 120, 330, 20, 225, 60
    d.poly([(L - 6, T), (L, T), (L, B), (Rr, B), (Rr, T), (Rr + 6, T)], w=2)
    for k, y in enumerate(range(wl + 16, B, 24)):
        off = 0 if k % 2 == 0 else 14
        for x in range(L + 8 + off, Rr - 8, 28): d.line(x, y, x + 12, y, 1.2)
    bx1, bx2, bt, bb = 150, 225, 40, 108
    d.line(L, wl, bx1, wl, 1.6); d.line(bx2, wl, Rr, wl, 1.6)
    d.rect(bx1, bt, bx2 - bx1, bb - bt, sw=1.8, fill='white')
    d.raw(f'<rect x="{bx1}" y="{bb}" width="{bx2-bx1}" height="9" fill="#999" stroke="#111" stroke-width="1.4"/>')
    for x in range(bx1 + 3, bx2, 4): d.dot(x, bb + 4.5, 0.9)
    d.rect(238, 80, 30, 26, sw=0, fill='white'); d.rect(268, 133, 28, 26, sw=0, fill='white')
    dim(d, 238, wl, bb + 9); d.text(244, 100, f'{it("h")}{sub("1")}', size=20, anchor='start')
    dim(d, 300, wl, B); d.text(294, 153, f'{it("h")}{sub("2")}', size=20, anchor='end')
    d.line(70, 175, bx1 + 6, bb + 8, 1.6); d.arrowhead(bx1 + 6, bb + 8, math.degrees(math.atan2(bb + 8 - 175, bx1 + 6 - 70)), 10)
    for i, t in enumerate(W('copper_plate', med)): ntext(d, 62, 195 + i * 22, t, med, size=16)
    save(med, 27, 'diagram', d)

@reg(29)
def q29(med):
    d = D(400, 250); L, T, B = 60, 35, 215; x2, x3, x4 = 190, 270, 345
    d.line(L, T, x4, T); d.resistor(L + 20, T, x2 - 20, T, n=6, amp=6, length=36)
    d.text((L + x2) / 2, T - 14, '4 Ω', size=18)
    d.line(L, T, L, 100); d.line(L, 150, L, B)
    for i, y in enumerate((106, 118, 130, 142)): d.line(L - (13 if i % 2 == 0 else 7), y, L + (13 if i % 2 == 0 else 7), y, 2.2 if i % 2 == 0 else 4)
    d.text(L - 18, 132, '18 V', size=18, anchor='end')
    d.line(L, B, x4, B)
    d.line(x2, T, x2, B); d.resistor(x2, T, x2, B, n=6, amp=6, length=36); d.text(x2 + 10, 130, '3 Ω', size=18, anchor='start')
    jy = 112
    d.line(x3, T, x3, jy); d.resistor(x3, T, x3, jy, n=6, amp=6, length=30); d.text(x3 + 14, 80, '6 Ω', size=18, anchor='start')
    d.line(x4, T, x4, B); d.resistor(x4, T, x4, jy, n=6, amp=6, length=30); d.text(x4 + 10, 80, '3 Ω', size=18, anchor='start')
    d.resistor(x4, jy, x4, B, n=6, amp=6, length=34); d.text(x4 + 10, 170, '4 Ω', size=18, anchor='start')
    d.line(x3, jy, x4, jy)
    save(med, 29, 'diagram', d)

@reg(30)
def q30(med):
    d = D(330, 330); L, Rr, T, wt, wb = 110, 230, 60, 95, 205
    d.line(L, T, L, wb, 2); d.line(Rr, T, Rr, wb, 2)
    d.raw(f'<rect x="{L+1}" y="{wt-16}" width="{Rr-L-2}" height="16" fill="#aaa" stroke="#111" stroke-width="1.4"/>')
    d.raw(f'<rect x="{(L+Rr)/2-9}" y="{T-22}" width="18" height="{wt-16-T+23}" fill="#aaa" stroke="#111" stroke-width="1.4"/>')
    d.raw(f'<rect x="{(L+Rr)/2-8}" y="{wt-17}" width="16" height="3" fill="#aaa"/>')
    d.arrow((L + Rr) / 2 + 24, 20, (L + Rr) / 2 + 24, 70, 1.6, 11)
    d.text((L + Rr) / 2 + 36, 42, '2500 N', size=18, anchor='start')
    for k, y in enumerate(range(wt + 16, wb, 18)):
        off = 0 if k % 2 == 0 else 10
        for x in range(L + 10 + off, Rr - 10, 22): d.line(x, y, x + 11, y, 1.1)
    d.line(L, wb, Rr, wb, 2)
    dim(d, L - 25, wt, wb); d.text(L - 32, 156, '0.2 m', size=18, anchor='end')
    d.poly([(L - 5, 320), (L - 5, wb), (Rr + 5, wb), (Rr + 5, 320)], w=1.8)
    d.poly([(L + 15, 320), (L + 15, 235), (Rr - 15, 235), (Rr - 15, 320)], w=1.8)
    pts = [(Rr + 1 + t, wb - 4 + 0.006 * t * t) for t in range(0, 85, 6)]
    for x, y in pts: d.dot(x, y, 1.5)
    save(med, 30, 'diagram', d)

@reg(31)
def q31(med):
    d = D(330, 260); xs = [72, 129, 172, 243]
    for x in xs: d.line(x, 10, x, 250, 1.6)
    pts = [(12, 22), (72, 67), (129, 90), (172, 155), (243, 168), (300, 211)]
    d.poly(pts, w=1.8)
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        mx, my = (x1 + x2) / 2 + (x2 - x1) * 0.12, (y1 + y2) / 2 + (y2 - y1) * 0.12
        d.arrowhead(mx, my, math.degrees(math.atan2(y2 - y1, x2 - x1)), 11)
    for x, y in pts[1:-1]: d.line(x - 34, y, x + 34, y, 1.1, '4 3')
    for x, lab in ((40, 'a'), (100, 'b'), (150, 'c'), (207, 'd'), (275, 'a')): d.text(x, 236, it(lab), size=20)
    save(med, 31, 'diagram', d)

@reg(33)
def q33(med):
    d = D(160, 250); L, Rr = 40, 115
    for x in (L, Rr):
        d.line(x, 15, x, 195, 3.2); d.line(x, 203, x, 240, 3.2, '5 4')
    d.rect(60, 30, 30, 70, sw=1.4)
    d.text(75, 58, 'S', size=19); d.text(75, 92, 'N', size=19)
    d.arrow(75, 112, 75, 180, 1.8, 11)
    save(med, 33, 'diagram', d)

def crosses(d, x1, y1, x2, y2, side, step=9, r=3.2, off=6):
    """Insulation: a row of small x marks just outside the edge (x1,y1)-(x2,y2)."""
    L = math.hypot(x2 - x1, y2 - y1); ux, uy = (x2 - x1) / L, (y2 - y1) / L
    nx, ny = -uy * side, ux * side
    for i in range(int(L // step) + 1):
        cx, cy = x1 + ux * i * step + nx * off, y1 + uy * i * step + ny * off
        d.line(cx - r, cy - r, cx + r, cy + r, 1.1); d.line(cx - r, cy + r, cx + r, cy - r, 1.1)

@reg(34)
def q34(med):
    d = D(560, 220); A, B, C, cy = 60, 255, 445, 110
    d.poly([(A, 30), (B, 80), (C, 80), (C, 140), (B, 140), (A, 190)], close=True, w=1.8)
    d.line(B, 81, B, 139, 1.2, '4 3')
    crosses(d, A + 4, 31, B, 80, -1); crosses(d, B + 4, 80, C - 4, 80, -1)
    crosses(d, A + 4, 189, B, 140, 1); crosses(d, B + 4, 140, C - 4, 140, 1)
    d.arrow(10, cy, 540, cy, 1.4, 11); d.text(548, cy + 8, it('d'), size=21, anchor='start')
    d.text(A - 6, cy - 14, f'{it("θ")}{sub("1")}', size=19, anchor='end'); d.text(A - 6, cy + 24, it('A'), size=19, anchor='end')
    d.text(C + 6, cy - 14, f'{it("θ")}{sub("2")}', size=19, anchor='start'); d.text(C - 8, cy + 26, it('C'), size=19, anchor='end')
    d.text(B - 8, cy + 26, it('B'), size=19, anchor='end')
    d.arrow(A + 8, cy + 12, A + 60, cy + 12, 1.4, 10); d.text(A + 30, cy + 36, it('d'), size=19)
    save(med, 34, 'diagram', d)
    ox, oy, w, h = 60, 175, 240, 155; xb, xc = ox + 90, ox + 180; t1, t2 = oy - 125, oy - 35
    for n in range(1, 6):
        d = D(330, 210)
        d.arrow(ox, oy, ox, oy - h, 1.8, 11); d.arrow(ox, oy, ox + w, oy, 1.8, 11)
        d.text(ox - 4, oy - h + 2, it('θ'), size=19, anchor='end')
        for x in (xb, xc): d.line(x, oy, x, t1, 1.1, '4 3')
        d.line(ox, t1, xc, t1, 1.1, '4 3'); d.line(ox, t2, xc, t2, 1.1, '4 3')
        d.text(ox - 6, t1 + 6, f'{it("θ")}{sub("1")}', size=18, anchor='end'); d.text(ox - 6, t2 + 6, f'{it("θ")}{sub("2")}', size=18, anchor='end')
        for x, lab in ((ox, 'A'), (xb, 'B'), (xc, 'C'), (ox + w - 8, 'd')): d.text(x, oy + 24, it(lab), size=18)
        if n == 1: d.poly([(ox, t1), (xb, t1 + 30), (xc, t2)], w=1.8)
        if n == 2:
            curve(d, lambda x: t2 + (t1 - t2) * (0.45 * math.exp(-(x - ox) / 30) + 0.55 * (xc - x) / 180) , ox, xc)
        if n == 3:
            f = hermite(t1, 0.0, t1 + 45, 0.65, ox, xb)
            curve(d, f, ox, xb); d.line(xb, t1 + 45, xc, t2, 1.8)
        if n == 4: curve(d, lambda x: t2 + (t1 - t2) * (math.exp(-(x - ox) / 75) - math.exp(-180 / 75) * (x - ox) / 180) / (1 - 0), ox, xc)
        if n == 5: d.poly([(ox, t1), (xb, t2), (xc, t2)], w=1.8)
        save(med, 34, f'option-{n}', d)

def charge(d, x, y, sign, r=9):
    d.circle(x, y, r, sw=1.6)
    d.line(x - 4.5, y, x + 4.5, y, 2)
    if sign > 0: d.line(x, y - 4.5, x, y + 4.5, 2)

@reg(36)
def q36(med):
    d = D(360, 230)
    for y in (25, 75, 125, 175, 220): d.arrow(10, y, 345, y, 1.3, 10)
    ax, ay = 140, 175; ang = math.radians(58); l = 120
    bx, by = ax + l * math.cos(ang), ay - l * math.sin(ang)
    d.line(ax, ay, bx, by, 3)
    charge(d, ax, ay, -1); charge(d, bx, by, 1)
    d.text(bx + 4, by + 30, f'+{it("q")}', size=19, anchor='start'); d.text(ax, ay + 28, f'−{it("q")}', size=19)
    d.raw(f'<path d="M{ax+42},{ay} A42,42 0 0 0 {ax+42*math.cos(ang):.1f},{ay-42*math.sin(ang):.1f}" fill="none" stroke="#111" stroke-width="1.3"/>')
    d.arrowhead(ax + 42 * math.cos(ang), ay - 42 * math.sin(ang), math.degrees(-ang) - 90 - 8, 9)
    d.text(ax + 52, ay - 22, it('ϕ'), size=20, anchor='start')
    nx, ny = -math.sin(ang), -math.cos(ang); o = 24
    p1 = (ax + nx * o, ay + ny * o); p2 = (bx + nx * o, by + ny * o)
    d.line(ax + nx * 8, ay + ny * 8, p1[0] + nx * 6, p1[1] + ny * 6, 1.0, '3 3'); d.line(bx + nx * 8, by + ny * 8, p2[0] + nx * 6, p2[1] + ny * 6, 1.0, '3 3')
    d.arrow((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, p2[0], p2[1], 1.3, 9); d.arrow((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, p1[0], p1[1], 1.3, 9)
    d.raw(f'<rect x="{(p1[0]+p2[0])/2-14}" y="{(p1[1]+p2[1])/2-14}" width="16" height="22" fill="white"/>')
    d.text((p1[0] + p2[0]) / 2 - 6, (p1[1] + p2[1]) / 2 + 6, it('l'), size=20)
    d.raw('<rect x="40" y="95" width="36" height="28" fill="white"/>')
    d.text(58, 118, it('E'), size=20); d.arrow(44, 96, 76, 96, 1.2, 7)
    save(med, 36, 'diagram', d)

@reg(37)
def q37(med):
    d = D(260, 260); cx, cy, u = 130, 130, 30
    d.raw(f'<circle cx="{cx}" cy="{cy}" r="{4*u}" fill="#d9d9e8" stroke="#111" stroke-width="1.3"/>')
    d.raw(f'<circle cx="{cx}" cy="{cy}" r="{3*u}" fill="white" stroke="#111" stroke-width="1.3"/>')
    d.raw(f'<circle cx="{cx}" cy="{cy}" r="{2*u}" fill="#d9d9e8" stroke="#111" stroke-width="1.3"/>')
    d.raw(f'<circle cx="{cx}" cy="{cy}" r="{u}" fill="white" stroke="#111" stroke-width="1.3"/>')
    for k, deg, lab, dx, dy in ((1, 60, 'a', 2, -4), (2, 18, '2a', -4, -8), (3, -12, '3a', 2, -10), (4, -45, '4a', 4, 18)):
        a = math.radians(deg); ex, ey = cx + k * u * math.cos(a), cy - k * u * math.sin(a)
        d.arrow(cx, cy, ex, ey, 1.3, 9)
        t = lab[:-1] + it('a')
        d.text(ex + dx, ey + dy, t, size=18, anchor='start')
    save(med, 37, 'diagram', d)
    ox, oy, u, tk = 40, 175, 40, 38
    X = lambda r: ox + r * u
    peaks = {1: (1.1, 0, 3), 2: (1.1, 1, 3), 3: (2.1, 1, 1.5), 4: (1.1, 1, 3), 5: (1.1, 0, 2)}
    for n in range(1, 6):
        d = D(340, 215)
        d.arrow(ox, oy, ox, 28, 1.8, 11); d.arrow(ox, oy, ox + 7.3 * u, oy, 1.8, 11)
        for k in (1, 2, 3): d.line(ox - 4, oy - k * tk, ox + 4, oy - k * tk, 1.3)
        d.text(ox - 6, 34, it('E'), size=19, anchor='end'); d.text(ox + 7.3 * u, oy + 24, it('r'), size=19)
        d.text(ox - 8, oy + 2, '0', size=18, anchor='end')
        for r, lab in ((0, '0'), (1, it('a')), (2, '2' + it('a')), (3, '3' + it('a')), (4, '4' + it('a'))): d.text(X(r), oy + 24, lab, size=18)
        p2, inner, p4 = peaks[n]; e2 = p2 * tk
        d.line(ox, oy, X(7), oy, 3)
        d.line(X(2), oy, X(2), oy - e2, 1.6)
        if inner:
            curve(d, lambda x: oy - e2 * (2 * u / (x - ox)) ** 2, X(2), X(3)); d.line(X(3), oy - e2 * 4 / 9, X(3), oy, 1.6)
        else:
            curve(d, lambda x: oy - e2 * ((X(3) - x) / u) ** 2.2, X(2), X(3))
        e4 = p4 * tk
        d.line(X(4), oy, X(4), oy - e4, 1.6); curve(d, lambda x: oy - e4 * math.exp(-(x - X(4)) / (0.75 * u)), X(4), X(6.8))
        if n == 4:
            curve(d, lambda x: oy - 1.1 * tk * ((x - ox) / u) ** 2.2, X(0), X(1)); d.line(X(1), oy - 1.1 * tk, X(1), oy, 1.6)
        save(med, 37, f'option-{n}', d)

@reg(39)
def q39(med):
    d = D(330, 240); ox, oy = 125, 120; sx, sy = 40, 6.5
    d.line(15, oy, 225, oy, 1.6); d.arrowhead(232, oy, 0, 10)
    d.line(ox, 215, ox, 28, 1.6); d.arrowhead(ox, 22, -90, 10)
    top, bot = oy - 12.1 * sy, oy + 12.1 * sy
    d.poly([(15, bot), (ox - 1.1 * sx * 1.6, bot), (ox + 1.1 * sx * 1.6, top), (225, top)], w=1.8)
    xr, xl = ox + 1.1 * sx * 1.6, ox - 1.1 * sx * 1.6
    d.line(ox, top, xr, top, 1.1, '4 3'); d.line(xr, top, xr, oy, 1.1, '4 3')
    d.line(ox, bot, xl, bot, 1.1, '4 3'); d.line(xl, bot, xl, oy, 1.1, '4 3')
    d.text(ox - 6, top + 6, '+12·1', size=17, anchor='end'); d.text(ox + 6, bot + 6, '−12·1', size=17, anchor='start')
    d.text(xl, oy - 8, '−110', size=17); d.text(ox - 4, oy - 6, '0', size=17, anchor='end')
    d.text(ox + 4, oy + 19, '0', size=17, anchor='start'); d.text(xr + 2, oy + 19, '+110', size=17)
    d.text(ox, 16, f'{it("V")}{sub("out")}(V)', size=18)
    d.text(238, oy + 6, f'{it("V")}{sub("in")}(µV)', size=18, anchor='start')
    save(med, 39, 'diagram', d)

@reg(40)
def q40(med):
    d = D(260, 330); px, py = 70, 30
    ceiling(d, 20, 250, py)
    ang = math.radians(25); L = 270
    ex, ey = px + L * math.sin(ang), py + L * math.cos(ang)
    sx = px + 0.62 * L * math.sin(ang); sy = py + 0.62 * L * math.cos(ang)
    d.line(sx, py, sx, sy, 1.4)
    d.line(px, py, ex, ey, 5)
    d.dot(px, py, 5)
    d.line(px, py, px, py + 200, 1.2, '7 5')
    d.raw(f'<path d="M{px},{py+58} A58,58 0 0 0 {px+58*math.sin(ang):.1f},{py+58*math.cos(ang):.1f}" fill="none" stroke="#111" stroke-width="1.3"/>')
    d.text(px + 10, py + 50, it('α'), size=18)
    d.text(sx - 14, sy + 4, it('L'), size=20, anchor='end'); d.text(ex - 10, ey - 50, it('M'), size=20, anchor='start')
    d.circle(ex - 70, ey - 6, 5, sw=1.3); d.text(ex - 80, ey, it('m'), size=19, anchor='end')
    d.arrow(ex - 64, ey - 6, ex - 14, ey - 6, 1.4, 9); d.text(ex - 40, ey + 16, it('v'), size=19)
    save(med, 40, 'diagram', d)

@reg(41)
def q41(med):
    d = D(370, 190); P, Q, top = 60, 330, 80
    d.raw(f'<polygon points="{P},{top} {Q},{top+5} {Q},{top+25} {P},{top+33}" fill="#ccc" stroke="#111" stroke-width="1.6"/>')
    for x in (P, Q):
        d.raw(f'<rect x="{x-4}" y="{top+(33 if x == P else 25)}" width="8" height="{150-top-(33 if x == P else 25)+20}" fill="#ddd" stroke="#111" stroke-width="1.3"/>')
        d.arrow(x, top, x, top - 38, 1.4, 9)
    d.text(P, top - 44, f'{it("R")}{sub("1")}', size=18); d.text(Q, top - 44, f'{it("R")}{sub("2")}', size=18)
    d.dot(P + 90, top + 17, 3); d.text(P + 90, top - 4, it('G'), size=19)
    d.text(P - 10, top + 40, it('P'), size=19, anchor='end'); d.text(Q + 10, top + 34, it('Q'), size=19, anchor='start')
    d.arrow(P + 10, top + 50, P + 70, top + 50, 1.3, 9); d.text(P + 35, top + 74, it('d'), size=19)
    save(med, 41, 'diagram', d)
    ox, oy, u, H = 75, 190, 52, 130
    X = lambda t: ox + t * u; Y = lambda v: oy - v * H
    shapes = {
        1: (lambda t: 0.85 - 0.25 * t, lambda t: 0.1 + 0.25 * t, 0.45, 2.55),
        2: (lambda t: 0.88 - 0.14 * t, lambda t: 0.1 + 0.17 * t, 0.4, 2.5),
        3: (lambda t: 0.12 + 0.73 * math.exp(-t / 1.1) - 0.02 * t, lambda t: 0.1 + 0.75 * (1 - math.exp(-t / 1.5)), 0.4, 2.6),
        4: (lambda t: 0.5 + 0.35 * math.exp(-t / 1.2), lambda t: 0.1 + 0.62 * (1 - math.exp(-t / 1.3)), 0.4, 2.5),
        5: (lambda t: 0.85 - 0.6 * math.sin(math.pi * min(t, 3.2) / 3.2) - 0.04 * t, lambda t: 0.1 + 0.82 * math.sin(math.pi * t / 3.4) - 0.02 * t, 0.2, 2.75),
    }
    for n in range(1, 6):
        d = D(330, 240)
        d.arrow(ox, oy, ox, 40, 1.8, 11); d.arrow(ox, oy, X(3) + 40, oy, 1.8, 11)
        for t in (1, 2, 3): d.line(X(t), oy, X(t), Y(0.97), 1.1, '4 3'); d.text(X(t), oy + 22, str(t), size=17)
        d.text(X(0) + 6, oy + 22, '0', size=17); d.text(ox - 8, oy + 2, '0', size=17, anchor='end')
        d.line(ox, Y(0.86), X(3), Y(0.86), 1.1, '4 3')
        ntext(d, ox - 50, 30, W('force_n', med)[0], med, size=15, anchor='start'); d.text(ox + 4, 30, '(N)', size=17, anchor='start')
        d.text(X(3) + 46, oy + 8, f'{it("d")}(m)', size=18, anchor='start')
        f1, f2, t1, t2 = shapes[n]
        curve(d, lambda x: Y(f1((x - ox) / u)), X(0), X(3)); curve(d, lambda x: Y(f2((x - ox) / u)), X(0), X(3))
        for t, f, lab, dx in ((t1, f1, '1', -1), (t2, f2, '2', 1)):
            tx, ty = X(t), Y(f(t))
            d.arrow(tx + dx * 4 + 8, ty - 30, tx + 1, ty - 3, 1.2, 8)
            d.text(tx + dx * 4 + 10, ty - 34, f'{it("R")}{sub(lab)}', size=16)
        save(med, 41, f'option-{n}', d)

@reg(44)
def q44(med):
    d = D(430, 270); ox, oy, sx, sy = 50, 235, 46, 50
    X = lambda v: ox + v * sx; Y = lambda p: oy - p * sy
    for v in range(1, 6): d.line(X(v), oy, X(v), Y(3.5), 1.0, '4 3'); d.text(X(v), oy + 22, str(v), size=17)
    for p_ in range(1, 4): d.line(ox, Y(p_), X(5.5), Y(p_), 1.0, '4 3'); d.text(ox - 10, Y(p_) + 6, str(p_), size=17, anchor='end')
    d.text(ox - 6, oy + 2, '0', size=17, anchor='end'); d.text(ox + 6, oy + 22, '0', size=17)
    d.arrow(ox, oy, ox, Y(3.5) - 20, 1.8, 11); d.arrow(ox, oy, X(5.6), oy, 1.8, 11)
    d.text(ox - 10, Y(3.5) - 28, f'{it("p")} (×10{sup("5")} Pa)', size=17, anchor='start')
    d.text(X(5.6) + 6, oy + 6, f'{it("V")} (×10{sup("−3")} m{sup("3")})', size=16, anchor='start')
    a, b, c, dd = (X(2 / 3), Y(1)), (X(2), Y(3)), (X(5), Y(3)), (X(5 / 3), Y(1))
    d.poly([a, b, c, dd], close=True, w=1.8)
    d.line(ox, oy, a[0], a[1], 1.1, '4 3'); d.line(ox, oy, dd[0], dd[1], 1.1, '4 3')
    for (x1, y1), (x2, y2) in ((a, b), (b, c), (c, dd), (dd, a)):
        d.arrowhead(x1 + (x2 - x1) * 0.55, y1 + (y2 - y1) * 0.55, math.degrees(math.atan2(y2 - y1, x2 - x1)), 10)
    for (x, y), lab, dx, dy in ((a, 'a', -8, 18), (b, 'b', -6, -6), (c, 'c', 8, -4), (dd, 'd', 6, 18)):
        d.text(x + dx, y + dy, it(lab), size=18)
    save(med, 44, 'diagram', d)

def grid46(d, ox, oy, u, lab):
    for k in range(1, 5): d.line(ox + k * u, oy - 2.6 * u, ox + k * u, oy + 2.6 * u, 1.0, '4 3')
    for k in (-2, -1, 1, 2): d.line(ox, oy - k * u, ox + 5 * u, oy - k * u, 1.0, '4 3')
    d.line(ox, oy + 2.7 * u, ox, oy - 2.6 * u - 8, 1.6); d.arrowhead(ox, oy - 2.6 * u - 14, -90, 10)
    d.arrow(ox, oy, ox + 5.3 * u, oy, 1.6, 10)
    d.text(ox - 6, oy - 2.6 * u - 8, it(lab), size=19, anchor='end')
    d.text(ox - 4, oy + 6, '(0,0)', size=17, anchor='end'); d.text(ox + 5.2 * u, oy + 26, it('d'), size=19)

@reg(46)
def q46(med):
    u = 30; ox, oy = 75, 100
    d = D(260, 200); grid46(d, ox, oy, u, 'V')
    d.poly([(ox, oy), (ox + u, oy - 2 * u), (ox + 3 * u, oy + 2 * u), (ox + 4 * u, oy + 2 * u)], w=2.2)
    save(med, 46, 'diagram', d)
    steps = {1: [-2, 2, 2, -2], 2: [-2, 2, 2, 0], 3: [2, -2, -2, 0], 4: [2, 2, 2, 2], 5: [2, -2, 2, 0]}
    for n, vals in steps.items():
        d = D(260, 200); grid46(d, ox, oy, u, 'E')
        pts = []
        for k, v in enumerate(vals):
            pts += [(ox + k * u, oy - v * u), (ox + (k + 1) * u, oy - v * u)]
        d.poly(pts, w=2.4)
        save(med, 46, f'option-{n}', d)

@reg(47)
def q47(med):
    ox, oy = 170, 165
    def iv(vs, sat, w=45): return lambda x: oy if x <= ox + vs else oy - sat * math.tanh((x - ox - vs) / w)
    cfg = {
        1: [('B', iv(-55, 75, 40), 115, 1), ('Y', iv(-55, 45, 40), 115, 1)],
        2: [('B', iv(-110, 92, 60), 105, 1), ('Y', iv(-60, 60, 50), 115, 1)],
        3: [('B', iv(-110, 72, 45), -60, -1), ('Y', iv(-55, 72, 40), 8, 1)],
        4: [('Y', iv(-120, 72, 45), -70, -1), ('B', iv(-55, 72, 40), 6, 1)],
        5: [('B', iv(-120, 75, 50), 120, 1), ('Y', lambda x: oy, 120, 1)],
    }
    for n, curves in cfg.items():
        d = D(360, 200)
        d.arrow(15, oy, 340, oy, 1.4, 10); d.arrow(ox, 190, ox, 22, 1.4, 10)
        d.text(ox - 8, 30, it('I'), size=18, anchor='end'); d.text(338, oy + 24, it('V'), size=18)
        d.text(ox - 6, oy - 6, '0', size=16, anchor='end'); d.text(ox + 4, oy + 20, '0', size=16, anchor='start')
        for lab, f, at, side in curves:
            curve(d, f, 15, 320, n=120, w=2 if not (n == 5 and lab == 'Y') else 3)
            tx, ty = ox + at, f(ox + at)
            if side > 0:
                d.arrow(tx + 22, ty - 24 if not (lab == 'Y' and n in (1, 2, 3)) else ty + 26, tx + 2, ty - 3 if not (lab == 'Y' and n in (1, 2, 3)) else ty + 3, 1.2, 8)
                d.text(tx + 26, (ty - 28) if not (lab == 'Y' and n in (1, 2, 3)) else ty + 44, it(lab), size=17, anchor='start')
            else:
                d.arrow(tx - 18, ty - 24, tx - 2, ty - 3, 1.2, 8)
                d.text(tx - 22, ty - 28, it(lab), size=17, anchor='end')
        save(med, 47, f'option-{n}', d)

def nand(d, x, y, w=44, h=40, down=False):
    """NAND gate. Right-facing: inputs on the left edge at x, body centred on y.
    Down-facing: inputs on the top edge at y, body centred on x. Returns the output point."""
    r = h / 2
    if not down:
        d.raw(f'<path d="M{x},{y-r} L{x+w-r},{y-r} A{r},{r} 0 0 1 {x+w-r},{y+r} L{x},{y+r} Z" fill="white" stroke="#111" stroke-width="1.8"/>')
        d.circle(x + w + 4, y, 4, sw=1.5); return (x + w + 8, y)
    d.raw(f'<path d="M{x-r},{y} L{x-r},{y+w-r} A{r},{r} 0 0 0 {x+r},{y+w-r} L{x+r},{y} Z" fill="white" stroke="#111" stroke-width="1.8"/>')
    d.circle(x, y + w + 4, 4, sw=1.5); return (x, y + w + 8)

@reg(48)
def q48(med):
    d = D(440, 220); ya, yb = 35, 187
    d.text(20, ya + 6, it('A'), size=20); d.text(20, yb + 6, it('B'), size=20)
    g1x, g1y = 230, 47; g2x, g2y = 230, 175; g3x, g3y = 320, 111
    d.line(32, ya, g1x, ya, 1.6)
    d.dot(100, ya, 3.5); d.dot(122, ya, 3.5)
    d.line(100, ya, 100, 75, 1.6); d.line(122, ya, 122, 75, 1.6)
    nx, ny = nand(d, 111, 75, w=48, h=44, down=True)
    d.line(nx, ny, nx, g2y - 12, 1.6); d.line(nx, g2y - 12, g2x, g2y - 12, 1.6)
    d.line(32, yb, g2x, yb, 1.6)
    jx = 180; d.dot(jx, yb, 3.5); d.line(jx, yb, jx, g1y + 12, 1.6); d.line(jx, g1y + 12, g1x, g1y + 12, 1.6)
    o1 = nand(d, g1x, g1y, w=48, h=46); o2 = nand(d, g2x, g2y, w=48, h=46)
    d.poly([o1, (300, o1[1]), (300, g3y - 12), (g3x, g3y - 12)], w=1.6)
    d.poly([o2, (300, o2[1]), (300, g3y + 12), (g3x, g3y + 12)], w=1.6)
    o3 = nand(d, g3x, g3y, w=50, h=48)
    d.line(o3[0], o3[1], 410, o3[1], 1.6); d.text(416, o3[1] + 7, it('F'), size=20, anchor='start')
    save(med, 48, 'diagram', d)
    Fs = {1: '1010', 2: '0101', 3: '0001', 4: '1110', 5: '0110'}
    for n, F in Fs.items():
        d = D(150, 160); c, r0 = 42, 30
        rows = [('A', 'B', 'F')] + [(str(a), str(b), F[2 * a + b]) for a in (0, 1) for b in (0, 1)]
        d.rect(12, 6, 3 * c, 5 * r0, sw=1.6)
        for i in range(1, 5): d.line(12, 6 + i * r0, 12 + 3 * c, 6 + i * r0, 1.2)
        for j in (1, 2): d.line(12 + j * c, 6, 12 + j * c, 6 + 5 * r0, 1.2)
        for i, row in enumerate(rows):
            for j, t in enumerate(row):
                d.text(12 + j * c + c / 2, 6 + i * r0 + 22, it(t) if i == 0 else t, size=19)
        save(med, 48, f'option-{n}', d)

@reg(49)
def q49(med):
    d = D(560, 150); g = 128
    d.line(20, g, 540, g, 2)
    d.dot(300, g - 1, 4.5); d.text(300, g + 20, it('O'), size=19)
    d.arrow(55, 16, 105, 16, 1.6, 11)
    for y in (58, 72, 86, 100, 112): d.line(8, y, 34, y, 1.1)
    body = [(40, 117), (40, 48), (46, 42), (130, 42), (150, 48), (172, 74), (182, 80), (184, 112), (178, 117)]
    d.poly(body, close=True, w=1.8, fill='white')
    d.raw('<rect x="48" y="50" width="78" height="20" rx="4" fill="none" stroke="#111" stroke-width="1.4"/>')
    d.poly([(134, 50), (148, 52), (166, 74), (134, 74)], close=True, w=1.4)
    d.line(130, 50, 130, 114, 1.2)
    d.raw('<path d="M90,80 h8 v-8 h8 v8 h8 v8 h-8 v8 h-8 v-8 h-8 z" fill="#111"/>')
    d.raw('<rect x="102" y="34" width="12" height="8" fill="#bbb" stroke="#111" stroke-width="1.2"/>')
    for a in (-60, -30, 0, 30, 60):
        r = math.radians(a - 90); d.line(108 + 10 * math.cos(r), 34 + 10 * math.sin(r), 108 + 16 * math.cos(r), 34 + 16 * math.sin(r), 1.1)
    for x in (68, 156):
        d.circle(x, 115, 12, sw=1.8); d.circle(x, 115, 5, sw=1.4)
    save(med, 49, 'diagram', d)
    ox, oy, t1, f0 = 45, 185, 165, 105; X2 = ox + 270
    for n in range(1, 6):
        d = D(340, 215)
        d.arrow(ox, oy, ox, 22, 1.8, 11); d.arrow(ox, oy, X2 + 15, oy, 1.8, 11)
        d.text(ox - 6, 30, it('f'), size=19, anchor='end'); d.text(X2 + 20, oy + 22, it('t'), size=19)
        d.text(ox - 8, oy + 2, '0', size=18, anchor='end'); d.text(ox + 8, oy + 22, '0', size=18)
        d.text(ox - 6, f0 + 6, f'{it("f")}{sub("0")}', size=18, anchor='end')
        d.line(ox, f0, X2 - 10, f0, 1.1, '5 4')
        if n == 1: d.poly([(ox, f0), (t1, 40), (t1, f0), (X2 - 20, 145)], w=1.8)
        if n == 2: d.poly([(ox, 42), (t1, 42), (t1, 140), (X2 - 10, 140)], w=1.8)
        if n in (3, 5):
            curve(d, lambda x: f0 - 70 * ((x - ox) / (t1 - ox)) ** 5 - 4 * (x - ox) / (t1 - ox), ox, t1)
            top = f0 - 74; base = 128 if n == 3 else f0
            d.line(t1, top, t1, base, 1.8)
            curve(d, lambda x: base + (165 - base) * (1 - math.exp(-(x - t1) / 50)) / (1 - math.exp(-130 / 50)), t1, X2 - 20)
        if n == 4:
            curve(d, lambda x: f0 - 62 * (1 - math.exp(-(x - ox) / 45)) / (1 - math.exp(-120 / 45)), ox, t1)
            d.line(t1, f0 - 62, t1, f0, 1.8)
            curve(d, lambda x: f0 + 60 * (1 - math.exp(-(x - t1) / 50)) / (1 - math.exp(-130 / 50)), t1, X2 - 20)
        save(med, 49, f'option-{n}', d)

def ray_circle(cx, cy, R, px, py, th):
    ux, uy = math.cos(th), -math.sin(th); fx, fy = px - cx, py - cy
    b = fx * ux + fy * uy; c = fx * fx + fy * fy - R * R
    t = -b + math.sqrt(b * b - c); return px + ux * t, py + uy * t

def mid_arrow(d, pts, frac=0.5, size=9):
    n = len(pts) - 1; i = max(0, min(n - 1, int(n * frac)))
    (x1, y1), (x2, y2) = pts[i], pts[i + 1]
    d.arrowhead(x2, y2, math.degrees(math.atan2(y2 - y1, x2 - x1)), size)

@reg(50)
def q50(med):
    cx, cy, Ri, Ro = 150, 150, 72, 110
    px, py = cx + 34, cy
    d = D(300, 300)
    d.raw(f'<circle cx="{cx}" cy="{cy}" r="{Ro}" fill="#d9d9e8" stroke="#111" stroke-width="1.6"/>')
    d.raw(f'<circle cx="{cx}" cy="{cy}" r="{Ri}" fill="white" stroke="#111" stroke-width="1.6"/>')
    d.dot(px, py, 3.5); d.text(px - 4, py - 10, f'+{it("q")}', size=21)
    save(med, 50, 'diagram', d)
    straight = [0, 60, -60, 100, -100, 150, -150, 180]
    phis = [0, 50, -50, 95, -95, 140, -140, 180]
    for n in range(1, 6):
        d = D(300, 300)
        d.circle(cx, cy, Ro, sw=1.6, fill='none'); d.circle(cx, cy, Ri, sw=1.6, fill='none')
        ends = []
        if n in (1, 2):
            for a in straight:
                th = math.radians(a)
                if n == 2:
                    ex, ey = ray_circle(cx, cy, Ro + 30, px, py, th)
                    pts = [(px + (ex - px) * k / 20, py + (ey - py) * k / 20) for k in range(21)]
                    d.poly(pts, w=1.3); mid_arrow(d, pts, 0.3); mid_arrow(d, pts, 0.85)
                else:
                    ex, ey = ray_circle(cx, cy, Ri, px, py, th)
                    pts = [(px + (ex - px) * k / 20, py + (ey - py) * k / 20) for k in range(21)]
                    d.poly(pts, w=1.3); mid_arrow(d, pts, 0.55)
        else:
            for a in phis:
                ph = math.radians(a); qx, qy = cx + Ri * math.cos(ph), cy - Ri * math.sin(ph)
                dist = math.hypot(qx - px, qy - py)
                c1x, c1y = qx - math.cos(ph) * dist * 0.55, qy + math.sin(ph) * dist * 0.55
                pts = [((1 - t) ** 2 * px + 2 * (1 - t) * t * c1x + t * t * qx, (1 - t) ** 2 * py + 2 * (1 - t) * t * c1y + t * t * qy) for t in [k / 30 for k in range(31)]]
                d.poly(pts, w=1.3); mid_arrow(d, pts, 0.5)
                if n == 5:
                    out = [(cx + r * math.cos(ph), cy - r * math.sin(ph)) for r in (Ri, Ro + 34)]
                    d.poly(out, w=1.3); mid_arrow(d, out, 0.5); d.arrowhead(out[1][0], out[1][1], math.degrees(math.atan2(out[1][1] - out[0][1], out[1][0] - out[0][0])), 9)
        if n in (1, 4):
            for a in (20, 70, 110, 160, 200, 250, 290, 340):
                ph = math.radians(a)
                pts = [(cx + r * math.cos(ph), cy - r * math.sin(ph)) for r in (Ro, Ro + 36)]
                d.poly(pts, w=1.3); mid_arrow(d, pts, 0.6)
        save(med, 50, f'option-{n}', d)

if __name__ == '__main__':
    qs = [int(a) for a in sys.argv[2:]] or sorted(R)
    for q in qs: R[q](sys.argv[1])
