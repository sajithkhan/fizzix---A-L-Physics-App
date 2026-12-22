"""Generator for the redrawn 2022 (2023 exam) Paper I diagrams (ADR-0038).

Each function draws one question's pictures, measured against the scan, and writes them
under ../2022/<medium>/qNN/. Run:  python3 -I tools/draw_2022.py ta 6 9
"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from svglib import *
from shape import outline_native
from draw_2026 import ceiling, spring, hermite, ground, ntext, FAM
from draw_2025 import gaxes, curve, dim, crosses
from draw_2024 import hatch_ground

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '2022')
R = {}
WORDS = {
    'film': {'ta': ['ஒளிப்படப்', 'படலம்'], 'si': ['ඡායාරූප', 'පටලය']},
    'layer': {'ta': ['திரவப்', 'படை'], 'si': ['ද්‍රව', 'ස්තරය']},
    'string': {'ta': 'இழை', 'si': 'නූල'},
    'hole': {'ta': 'துளை', 'si': 'සිදුර'},
    'plant': {'ta': 'நீர்வாழ் தாவரம்', 'si': 'ජලජ ශාකය'},
}
def W(k, med): return WORDS[k][med]
def save(med, q, name, d):
    p = f'{OUT}/{med}/q{q:02d}'; os.makedirs(p, exist_ok=True)
    open(f'{p}/{name}.svg', 'w').write(outline_native(d.svg()))
def reg(q):
    def f(fn): R[q] = fn; return fn
    return f
def mid_head(d, x1, y1, x2, y2, f=0.5, size=10):
    """Arrowhead part-way along a drawn segment, pointing from (x1, y1) to (x2, y2)."""
    d.arrowhead(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, math.degrees(math.atan2(y2 - y1, x2 - x1)), size)

@reg(6)
def q6(med):
    d = D(380, 290); S = lambda x, y: (x * 0.5 + 10, (y - 170) * 0.5)
    ox, oy = S(138, 490); tx, ty = S(138, 360); lx = S(458, 0)[0]; ex = S(705, 0)[0]
    d.line(S(45, 0)[0], oy, ex, oy, 1.6)
    d.line(lx, S(0, 270)[1], lx, S(0, 720)[1], 1.1, '4 3')
    d.arrow(ox, oy, tx, ty + 1, 1.8, 10)
    d.raw(f'<path d="M{lx-9},{oy-16} Q{lx-3},{oy} {lx-9},{oy+16} L{lx+9},{oy+16} Q{lx+3},{oy} {lx+9},{oy-16} Z" fill="white" stroke="#111" stroke-width="1.5"/>')
    for x in (258, 655):
        fx = S(x, 0)[0]; d.dot(fx, oy, 4); d.text(fx - 4, oy + 22, it('F'), size=18)
    rays = {'A': [(458, 360), (705, 198)], 'B': [(458, 440), (705, 440)], 'D': [(458, 490), (705, 592)], 'E': [(258, 490), (458, 705), (705, 705)]}
    for lab, pts in rays.items():
        P = [(tx, ty)] + [S(*p) for p in pts]
        d.poly(P, w=1.4)
        for a, b in zip(P, P[1:]):
            if math.hypot(b[0] - a[0], b[1] - a[1]) > 40: mid_head(d, *a, *b, 0.55, 10)
        d.text(P[-1][0] + 6, P[-1][1] + 7, it(lab), size=18, anchor='start')
    for x in (S(345, 0)[0], S(580, 0)[0]):
        d.arrowhead(x - 4, oy, 0, 10); d.arrowhead(x + 4, oy, 0, 10)
    d.text(ex + 6, oy + 7, it('C'), size=18, anchor='start')
    save(med, 6, 'diagram', d)

@reg(9)
def q9(med):
    d = D(440, 130); ax, bx, by = 40, 400, 110
    curve(d, lambda x: by - 105 * (1 - ((x - (ax + bx) / 2) / ((bx - ax) / 2)) ** 2), ax, bx, n=120, w=1.8)
    d.line(ax, by, bx, by, 1.2, '5 4')
    d.arrow(ax + 2, by - 2, ax + 30, by - 54, 1.6, 11)
    d.text(ax - 4, by + 8, it('A'), size=18, anchor='end'); d.text(bx + 4, by + 8, it('B'), size=18, anchor='start')
    d.arrow(392, 8, 392, 45, 1.4, 9); d.text(400, 24, it('g'), size=18, anchor='start')
    save(med, 9, 'diagram', d)

@reg(13)
def q13(med):
    ox, oy, w, h = 40, 150, 200, 130; L = ox + 160
    for n in range(1, 6):
        d = D(270, 180); gaxes(d, ox, oy, w, h, it('p'), it('λ'))
        if n == 1: curve(d, lambda x: oy - 10 - 105 * math.exp(-(x - ox - 8) / 55), ox + 8, L)
        if n == 2: d.line(ox, oy, ox + 120, oy - 115, 1.8)
        if n == 3: d.line(ox + 15, oy - 110, L, oy - 12, 1.8)
        if n == 4: curve(d, lambda x: oy - 2 - 120 * ((x - ox) / 140) ** 1.8, ox, ox + 140)
        if n == 5: d.line(ox, oy - 85, L, oy - 85, 1.8)
        save(med, 13, f'option-{n}', d)

@reg(18)
def q18(med):
    d = D(280, 230); ox, oy, sx, sy = 50, 185, 28, 14
    d.arrow(ox, oy, ox, 20, 1.8, 11); d.arrow(ox, oy, ox + 7 * sx, oy, 1.8, 11)
    d.text(ox - 6, 18, f'{it("F")} (N)', size=17, anchor='start')
    d.text(ox + 7 * sx + 4, oy + 22, f'{it("t")} (s)', size=17, anchor='start')
    for t in range(1, 7): d.line(ox + t * sx, oy, ox + t * sx, oy - 5, 1.3)
    for f in (2.5, 5, 7.5, 10): d.line(ox, oy - f * sy, ox + 5, oy - f * sy, 1.3)
    for t in (0, 2, 4, 6): d.text(ox + t * sx + (6 if t == 0 else 0), oy + 22, str(t), size=17)
    for f in (0, 5, 10): d.text(ox - 6, oy - f * sy + 6, str(f), size=17, anchor='end')
    d.poly([(ox, oy - 10 * sy), (ox + 4 * sx, oy - 10 * sy), (ox + 6 * sx, oy)], w=2)
    d.line(ox + 4 * sx, oy, ox + 4 * sx, oy - 10 * sy, 1.2, '5 4')
    save(med, 18, 'diagram', d)

@reg(19)
def q19(med):
    d = D(260, 220); ox, oy = 35, 185
    gaxes(d, ox, oy, 210, 165, it('s'), it('t'))
    curve(d, lambda x: oy - 28 - 125 * (1 - math.exp(-(x - ox) / 65)), ox, ox + 175)
    curve(d, lambda x: oy - 150 * ((x - ox) / 160) ** 2.3, ox, ox + 162)
    d.text(ox + 160, 28, it('P'), size=18); d.text(ox + 180, oy - 145, it('Q'), size=18, anchor='start')
    save(med, 19, 'diagram', d)

@reg(20)
def q20(med):
    d = D(300, 190); g = 165
    hatch_ground(d, 10, 290, g)
    d.rect(70, 70, 150, g - 70, sw=1.8); d.text(145, 125, '1 kg', size=18)
    a = math.radians(30); d.arrow(220, 70, 220 + 65 * math.cos(a), 70 - 65 * math.sin(a), 1.6, 11)
    d.line(220, 70, 285, 70, 1.1, '4 3')
    d.raw(f'<path d="M{220+28},70 A28,28 0 0 0 {220+28*math.cos(a):.1f},{70-28*math.sin(a):.1f}" fill="none" stroke="#111" stroke-width="1.2"/>')
    d.text(252, 62, '30°', size=14, anchor='start'); d.text(278, 20, '4 N', size=17)
    save(med, 20, 'diagram', d)

@reg(22)
def q22(med):
    d = D(260, 190); S = lambda x, y: ((x - 40) * 0.5 + 10, (y - 20) * 0.5 + 10)
    P, Q, Rr, Ss, B, B2 = S(88, 65), S(325, 65), S(325, 305), S(88, 305), S(205, 185), S(445, 185)
    d.poly([P, Q, B, Rr, Ss], close=True, w=1.6, fill='#bdbdbd')
    d.poly([Q, B2, Rr], close=True, w=1.6, fill='#bdbdbd')
    d.poly([Q, B, Rr], close=True, w=1.6, fill='white')
    d.line(S(95, 185)[0], B[1], S(480, 185)[0], B[1], 1.2, '4 3')
    for x, lab in ((148, 'A'), (205, 'B'), (246, 'C'), (325, 'D'), (380, 'E')):
        X, Y = S(x, 185); d.dot(X, Y, 4.5); d.text(X - 4, Y + 20, it(lab), size=16)
    d.text(B2[0] + 8, B2[1] + 18, it('B') + '′', size=16)
    for pt, lab, dx, dy in ((P, 'P', -8, -6), (Q, 'Q', 6, -6), (Rr, 'R', 6, 20), (Ss, 'S', -8, 20)):
        d.text(pt[0] + dx, pt[1] + dy, it(lab), size=17)
    save(med, 22, 'diagram', d)

@reg(23)
def q23(med):
    d = D(300, 228); L, Rr, T, M, B = 40, 270, 45, 130, 192
    d.line(L, T, 140, T); d.cell(145, T, long=24, short=12); d.line(150, T, Rr, T); d.text(145, T - 20, '6·0 V', size=17)
    d.line(Rr, T, Rr, B); d.line(L, T, L, 72); d.line(L, 102, L, B); d.meter(L, 87, 'A', r=14)
    d.resistor(L, M, Rr, M, n=8, amp=4, length=46); d.text(155, M - 12, '3·0 Ω', size=17)
    d.dot(L, M, 3.5); d.dot(Rr, M, 3.5)
    d.line(L, B, 70, B); d.line(70, B, 92, B - 16, 1.6); d.dot(95, B, 3)
    d.resistor(95, B, Rr, B, n=8, amp=4, length=46); d.text(155, B - 12, '6·0 Ω', size=17); d.text(80, B + 22, it('K'), size=17)
    save(med, 23, 'diagram', d)

@reg(24)
def q24(med):
    d = D(360, 250); S = lambda x, y: (x * 0.5 + 20, (y - 450) * 0.5)
    bx, top = S(148, 545); _, g = S(0, 880)
    d.line(S(40, 0)[0], top, bx, top, 1.6); d.line(bx, top, bx, g, 1.8)
    hatch_ground(d, bx, S(690, 0)[0], g, step=16, h=10); d.line(S(40, 0)[0], g, bx, g, 1.1, '4 3')
    cx, cy = S(148, 522); d.circle(cx, cy, 9, sw=1.6)
    d.arrow(cx + 9, cy, cx + 65, cy, 1.6, 11); d.text(cx + 70, cy + 6, f'10 m s{sup("−1")}', size=16, anchor='start')
    xX, xY = S(360, 0)[0], S(585, 0)[0]
    curve(d, lambda x: cy + (g - 8 - cy) * ((x - cx) / (xX - cx)) ** 2, cx, xX, w=1.3, dash='6 5')
    curve(d, lambda x: cy + (g - 8 - cy) * ((x - cx) / (xY - cx)) ** 2, cx, xY, w=1.3, dash='6 5')
    for x, lab, sgn in ((xX, 'X', -1), (xY, 'Y', 1)):
        d.raw(f'<path d="M{x},{g-16} A8,8 0 0 1 {x},{g}" fill="white" stroke="#111" stroke-width="1.5"/>'); d.line(x, g - 16, x, g, 1.5)
        d.text(x + sgn * 10, g - 12, it(lab), size=16, anchor='start' if sgn > 0 else 'end')
    dim(d, S(95, 0)[0], top, g); d.raw(f'<rect x="{S(95,0)[0]-22}" y="{(top+g)/2-12}" width="44" height="22" fill="white"/>')
    d.text(S(95, 0)[0], (top + g) / 2 + 6, '20 m', size=16)
    d.line(bx + 8, g + 24, xX - 8, g + 24, 1.3); d.arrowhead(bx, g + 24, 180, 9); d.arrowhead(xX, g + 24, 0, 9)
    d.raw(f'<rect x="{(bx+xX)/2-20}" y="{g+12}" width="40" height="22" fill="white"/>'); d.text((bx + xX) / 2, g + 30, '10 m', size=16)
    save(med, 24, 'diagram', d)

@reg(25)
def q25(med):
    d = D(310, 220); S = lambda x, y: ((x - 40) * 0.5, (y - 60) * 0.5 + 6)
    c, r = S(525, 290), 62.5
    p0, c1, c2, p3 = S(95, 95), S(250, 300), S(380, 415), S(525, 415)
    d.raw(f'<path d="M{p0[0]},{p0[1]} C{c1[0]},{c1[1]} {c2[0]},{c2[1]} {p3[0]},{p3[1]}" fill="none" stroke="#111" stroke-width="1.6"/>')
    a1 = math.radians(205)
    d.raw(f'<path d="M{p3[0]},{p3[1]} A{r},{r} 0 1 0 {c[0]+r*math.cos(a1):.1f},{c[1]-r*math.sin(a1):.1f}" fill="none" stroke="#111" stroke-width="1.6"/>')
    bc = S(130, 110); d.circle(bc[0] + 2, bc[1] - 4, 9, sw=1.5)
    d.text(bc[0] - 24, bc[1] + 4, it('A'), size=18, anchor='end')
    d.arrow(S(190, 165)[0], S(190, 165)[1], S(232, 215)[0], S(232, 215)[1], 1.6, 10)
    def arc_arrow(a0, a1, rr):
        x0, y0 = c[0] + rr * math.cos(math.radians(a0)), c[1] - rr * math.sin(math.radians(a0))
        x1, y1 = c[0] + rr * math.cos(math.radians(a1)), c[1] - rr * math.sin(math.radians(a1))
        d.raw(f'<path d="M{x0:.1f},{y0:.1f} A{rr},{rr} 0 0 0 {x1:.1f},{y1:.1f}" fill="none" stroke="#111" stroke-width="1.5"/>')
        d.arrowhead(x1, y1, math.degrees(math.atan2(-math.cos(math.radians(a1)), -math.sin(math.radians(a1)))), 10)
    arc_arrow(-55, -25, r - 8); arc_arrow(120, 155, r - 10)
    e = (c[0] + r * math.cos(math.radians(35)), c[1] - r * math.sin(math.radians(35)))
    d.arrow(c[0], c[1], *e, 1.4, 10); d.text(c[0] + 26, c[1] + 2, it('R'), size=18)
    d.text(c[0], c[1] - r - 10, it('B'), size=18)
    save(med, 25, 'diagram', d)

@reg(27)
def q27(med):
    d = D(340, 195); cx, cy, r1, r2 = 170, 22, 140, 155
    d.raw(f'<path d="M{cx-r2},{cy} A{r2},{r2} 0 0 0 {cx+r2},{cy} L{cx+r1},{cy} A{r1},{r1} 0 0 1 {cx-r1},{cy} Z" fill="#bbb" stroke="#111" stroke-width="1.4"/>')
    d.circle(cx - r1 + 8, cy + 6, 8, sw=1.5); d.text(cx - r1 + 22, cy + 12, it('m'), size=18, anchor='start')
    d.dot(cx, cy, 3); d.arrow(cx, cy, cx, cy + r1, 1.4, 10); d.text(cx + 10, cy + 70, it('R'), size=18, anchor='start')
    save(med, 27, 'diagram', d)

@reg(28)
def q28(med):
    d = D(720, 230); fx, lx, tl, tr, px = 140, 200, 262, 545, 520; tt, wt, tb = 15, 30, 190
    d.line(fx, 80, fx, 185, 4.5)
    d.raw(f'<ellipse cx="{lx}" cy="132" rx="6" ry="32" fill="white" stroke="#111" stroke-width="1.4"/>')
    d.raw(f'<path d="M{tl},{tt} V{tb-8} Q{tl},{tb} {tl+8},{tb} H{tr-8} Q{tr},{tb} {tr},{tb-8} V{tt}" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.line(tl, wt, tr, wt, 1.3)
    for k, y in enumerate(range(wt + 10, tb - 4, 9)):
        for x in range(tl + 6 + (k % 2) * 9, tr - 10, 18): d.line(x, y, x + 10, y, 0.9)
    d.raw(f'<rect x="{px-5}" y="45" width="10" height="{tb-45}" rx="5" fill="#111"/>')
    d.arrow(100, 132, fx - 3, 132, 1.2, 9)
    for i, t in enumerate(W('film', med)): ntext(d, 58, 126 + i * 20, t, med, size=14)
    d.arrow(588, 132, px + 7, 132, 1.2, 9); ntext(d, 592, 137, W('plant', med), med, size=14, anchor='start')
    y = 208
    for a, b, lab in ((fx, lx, '10 cm'), (lx, tl, '10 cm')):
        d.line(a + 6, y, b - 6, y, 1.2); d.arrowhead(a, y, 180, 9); d.arrowhead(b, y, 0, 9); d.text((a + b) / 2, y + 18, lab, size=15)
    d.line(tl + 6, y, px - 6, y, 1.2); d.arrowhead(tl, y, 180, 9); d.arrowhead(px, y, 0, 9)
    d.raw(f'<rect x="{(tl+px)/2-26}" y="{y-10}" width="52" height="20" fill="white"/>'); d.text((tl + px) / 2, y + 6, '40 cm', size=15)
    save(med, 28, 'diagram', d)

@reg(29)
def q29(med):
    d = D(330, 90); y = 40; xX, xP = 40, 130; xY = xP + 90 * math.sqrt(2)
    d.line(5, y, 325, y, 1.2, '5 4')
    for x, lab in ((xX, 'X'), (xP, 'P'), (xY, 'Y')): d.dot(x, y, 4.5); d.text(x, y - 12, it(lab), size=18)
    for a, b, lab in ((xX, xP, it('x')), (xP, xY, f'√2{it("x")}')):
        d.line(a + 6, y + 26, b - 6, y + 26, 1.2); d.arrowhead(a, y + 26, 180, 9); d.arrowhead(b, y + 26, 0, 9)
        d.raw(f'<rect x="{(a+b)/2-16}" y="{y+16}" width="32" height="22" fill="white"/>'); d.text((a + b) / 2, y + 32, lab, size=17)
    save(med, 29, 'diagram', d)

def cell_on(d, a, b, t, label=None, lab_off=(0, 0)):
    """A cell across the wire a-b at fraction t; the gap is left in the wire by the caller."""
    ux, uy = (b[0] - a[0]), (b[1] - a[1]); L = math.hypot(ux, uy); ux, uy = ux / L, uy / L; px, py = -uy, ux
    cx, cy = a[0] + ux * L * t, a[1] + uy * L * t
    for off, half, w in ((-4, 12, 2.0), (4, 6, 4.2)):
        x, y = cx + ux * off, cy + uy * off; d.line(x - px * half, y - py * half, x + px * half, y + py * half, w)
    return (cx - ux * 4, cy - uy * 4), (cx + ux * 4, cy + uy * 4)

@reg(30)
def q30(med):
    d = D(330, 300); T, BL, BR, C = (165, 15), (20, 270), (310, 270), (165, 180)
    d.resistor(*T, *BL, n=6, amp=5, length=30); d.text(66, 125, '4 Ω', size=15, anchor='end')
    d.resistor(*T, *BR, n=6, amp=5, length=30); d.text(264, 125, '2 Ω', size=15, anchor='start')
    d.resistor(*BL, *BR, n=6, amp=5, length=34); d.text(165, 294, '6 Ω', size=15)
    d.line(165, 15, 165, 105); d.line(165, 115, 165, 180)
    d.line(150, 105, 180, 105, 2.0); d.line(150, 115, 180, 115, 2.0); d.text(172, 136, '10 μF', size=15, anchor='start')
    for corner, lab, rl, vl in ((BL, '12 V', '3 Ω', (92, 262)), (BR, '8 V', '4 Ω', (240, 262))):
        m = ((C[0] + corner[0]) / 2, (C[1] + corner[1]) / 2)
        d.resistor(C[0], C[1], m[0], m[1], n=6, amp=5, length=26)
        p1, p2 = cell_on(d, m, corner, 0.5)
        d.line(*m, *p1, 1.8); d.line(*p2, *corner, 1.8)
        d.text((C[0] + m[0]) / 2, (C[1] + m[1]) / 2 + 24, rl, size=15)
        d.text(*vl, lab, size=15)
    save(med, 30, 'diagram', d)

@reg(31)
def q31(med):
    d = D(500, 50); y = 25; R1, R2 = 9, 4
    pts_t = [(20, y - R1), (172, y - R1), (176, y - R2), (322, y - R2), (326, y - R1), (482, y - R1)]
    d.poly(pts_t, w=1.4); d.poly([(x, 2 * y - yy) for x, yy in pts_t], w=1.4)
    d.raw(f'<ellipse cx="20" cy="{y}" rx="4" ry="{R1}" fill="white" stroke="#111" stroke-width="1.4"/>')
    d.raw(f'<path d="M482,{y-R1} A4,{R1} 0 0 1 482,{y+R1}" fill="none" stroke="#111" stroke-width="1.4"/>')
    d.raw(f'<path d="M326,{y-R1} A3,{R1} 0 0 0 326,{y+R1}" fill="none" stroke="#111" stroke-width="1.0"/>')
    save(med, 31, 'diagram', d)

@reg(32)
def q32(med):
    d = D(500, 150); x1, x2 = 160, 380; ys = (20, 55, 90, 125); m = 72
    for y in ys: d.line(x1, y, x2, y, 2.4)
    d.line(15, m, 95, m, 1.4); d.line(95, m, x1, ys[0], 1.4); d.line(95, m, x1, ys[3], 1.4)
    d.line(x2, ys[1], 445, m, 1.4); d.line(x2, ys[2], 445, m, 1.4); d.line(445, m, 490, m, 1.4)
    d.text(18, m + 22, '+', size=20, bold=True); d.text(482, m + 22, '−', size=20, bold=True)
    for a, b in zip(ys, ys[1:]):
        d.line(330, a + 6, 330, b - 6, 1.0); d.arrowhead(330, a + 1, -90, 7); d.arrowhead(330, b - 1, 90, 7)
        d.text(338, (a + b) / 2 + 6, it('d'), size=17, anchor='start')
    save(med, 32, 'diagram', d)

@reg(33)
def q33(med):
    d = D(370, 210); A, B = (55, 75), (265, 75); L = (B[0] - A[0]) / 2
    C = (A[0] + L * 0.5, A[1] + L * math.sqrt(3) / 2)
    d.poly([A, B, C], close=True, w=1.6)
    for y in (A[1] - 6, A[1] - 13):
        d.line(A[0] - 8, y, B[0] + 8, y, 1.1, '6 4')
    u = ((C[0] - A[0]) / L, (C[1] - A[1]) / L); n = (-u[1], u[0])
    k = 10; p1 = (C[0] - k * u[0], C[1] - k * u[1]); p2 = (p1[0] + k * n[0] * -1, p1[1] + k * n[1] * -1)
    w = ((B[0] - C[0]), (B[1] - C[1])); wl = math.hypot(*w); w = (w[0] / wl, w[1] / wl)
    q1 = (C[0] + k * w[0], C[1] + k * w[1]); d.poly([p1, (p1[0] + k * w[0], p1[1] + k * w[1]), q1], w=1.1)
    e = (A[0] + 0.55 * L * u[0], A[1] + 0.55 * L * u[1]); o = (e[0] + 60 * n[0], e[1] + 60 * n[1])
    if o[0] > e[0]: o = (e[0] - 60 * n[0], e[1] - 60 * n[1])
    d.line(*o, *e, 1.4); mid_head(d, *o, *e, 0.6, 10)
    d.text(A[0] - 6, A[1] + 8, it('A'), size=18, anchor='end'); d.text(B[0] + 6, B[1] + 8, it('B'), size=18, anchor='start')
    d.text(C[0], C[1] + 22, it('C'), size=18); d.text(A[0] + 14, A[1] + 22, '60°', size=15, anchor='start')
    d.arrow(285, 30, 210, 66, 1.3, 10)
    for i, t in enumerate(W('layer', med)): ntext(d, 292, 22 + i * 20, t, med, size=15, anchor='start')
    save(med, 33, 'diagram', d)

@reg(34)
def q34(med):
    d = D(250, 345); S = lambda x, y: ((x - 1010) * 0.6, (y - 480) * 0.6)
    tl, tr, tt, tb, wl = S(1032, 0)[0], S(1262, 0)[0], S(0, 645)[1], S(0, 873)[1], S(0, 682)[1]
    d.raw(f'<path d="M{tl},{tt} V{tb-8} Q{tl},{tb} {tl+8},{tb} H{tr-8} Q{tr},{tb} {tr},{tb-8} V{tt}" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.line(tl, wl, tr, wl, 1.2)
    for k, y in enumerate(range(int(wl) + 7, int(tb) - 3, 7)):
        for x in range(int(tl) + 4 + (k % 2) * 6, int(tr) - 6, 12): d.line(x, y, x + 7, y, 0.8)
    ox1, ix1, ix2, ox2 = S(1175, 0)[0], S(1200, 0)[0], S(1350, 0)[0], S(1375, 0)[0]
    ty, inb, cb = S(0, 600)[1], S(0, 800)[1], S(0, 975)[1]
    ro, ri = (ox2 - ox1) / 2, (ix2 - ix1) / 2; mx = (ox1 + ox2) / 2
    d.raw(f'<path d="M{ox1},{inb} V{ty} A{ro},{ro} 0 0 1 {ox2},{ty} V{cb} H{ix2} V{ty} A{ri},{ri} 0 0 0 {ix1},{ty} V{inb} Z" fill="white" stroke="#111" stroke-width="1.5"/>')
    for y in range(int(ty) - 20, int(cb) - 2, 7):
        if y > ty + 2:
            if y < inb - 2: d.line(ox1 + 4, y, ix1 - 4, y, 0.8)
            d.line(ix2 + 4, y, ox2 - 4, y, 0.8)
    for t in range(10, 171, 20):
        a = math.radians(t); rm = (ro + ri) / 2; x, y = mx - rm * math.cos(a), ty - rm * math.sin(a)
        dx, dy = 3 * math.sin(a), -3 * math.cos(a); d.line(x - dx, y - dy, x + dx, y + dy, 0.8)
    hx = S(1280, 0)[0]; top_in = ty - ri
    for a, b, lab in ((top_in, wl, '1'), (wl, inb, '2'), (inb, cb, '3')):
        d.line(hx, a + 7, hx, b - 7, 1.0); d.arrowhead(hx, a, -90, 8); d.arrowhead(hx, b, 90, 8)
        d.text(hx + 7, (a + b) / 2 + 6, f'{it("h")}{sub(lab)}', size=16, anchor='start')
    d.text(ox2 + 5, cb - 2, it('C'), size=17, anchor='start')
    lx_ = (ix2 + ox2) / 2; d.arrow(lx_, cb + 4, lx_, cb + 30, 1.4, 9); d.text(lx_ + 8, cb + 36, it('v'), size=17, anchor='start')
    save(med, 34, 'diagram', d)

def scissors(d, x, y):
    """Small open scissors whose blades meet at (x, y), pointing right."""
    for sgn in (1, -1):
        d.line(x - 12, y - sgn * 9, x + 12, y + sgn * 7, 2.0)
        d.circle(x - 16, y - sgn * 11, 4.5, sw=1.6)
    d.dot(x, y, 1.8)

@reg(35)
def q35(med):
    d = D(385, 150); wx, ry, bx = 30, 100, 300
    d.line(wx, 50, wx, 140, 1.6)
    for y in range(56, 140, 10): d.line(wx, y, wx - 9, y + 9, 1.1)
    d.rect(wx, ry - 4, bx - wx, 8, sw=1.6, fill='white'); d.dot(wx + 3, ry, 2.5)
    ceiling(d, bx - 40, bx + 40, 18); d.line(bx, 18, bx, ry - 4, 1.4)
    scissors(d, bx - 6, 52); ntext(d, bx + 12, 58, W('string', med), med, size=15, anchor='start')
    d.line(wx + 6, 78, bx - 6, 78, 1.2); d.arrowhead(wx + 1, 78, 180, 9); d.arrowhead(bx - 1, 78, 0, 9)
    d.raw(f'<rect x="{(wx+bx)/2-12}" y="66" width="24" height="22" fill="white"/>'); d.text((wx + bx) / 2, 84, it('L'), size=18)
    d.text(wx + 10, ry + 26, it('A'), size=18, anchor='start'); d.text(bx - 4, ry + 26, it('B'), size=18)
    save(med, 35, 'diagram', d)

@reg(36)
def q36(med):
    d = D(260, 300); cx = 110
    ceiling(d, cx - 40, cx + 40, 12); d.circle(cx, 19, 5, sw=1.4)
    d.raw(f'<rect x="{cx-9}" y="25" width="18" height="58" rx="9" fill="white" stroke="#111" stroke-width="1.5"/>')
    d.line(cx - 3, 32, cx - 3, 76, 1.0); d.line(cx + 3, 32, cx + 3, 76, 1.0)
    for y in range(34, 76, 5): d.line(cx - 5, y, cx + 5, y, 0.8)
    d.raw(f'<path d="M{cx},83 v6 a4,4 0 1 1 -4,4" fill="none" stroke="#111" stroke-width="1.4"/>')
    d.text(cx + 22, 60, '3 N', size=17, anchor='start')
    d.line(cx, 93, cx, 145, 1.4)
    L, Rr, T, wl, B = 30, 190, 140, 180, 280; c1, c2, cb = 70, 150, 225
    d.raw(f'<path d="M{L},{T} V{B-10} Q{L},{B} {L+10},{B} H{Rr-10} Q{Rr},{B} {Rr},{B-10} V{T}" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.line(L, wl, c1, wl, 1.3); d.line(c2, wl, Rr, wl, 1.3)
    for k, y in enumerate(range(wl + 7, B - 3, 7)):
        for x in range(L + 4 + (k % 2) * 6, Rr - 6, 12):
            if y > cb + 2 or not (c1 - 2 < x < c2 + 2): d.line(x, y, min(x + 7, Rr - 4), y, 0.8)
    d.rect(c1, 145, c2 - c1, cb - 145, sw=1.6, fill='white')
    d.line(Rr + 18, 151, Rr + 18, cb - 6, 1.2); d.arrowhead(Rr + 18, 145, -90, 9); d.arrowhead(Rr + 18, cb, 90, 9)
    d.line(c2, cb, Rr + 24, cb, 1.0, '3 3'); d.text(Rr + 24, 192, '10 cm', size=15, anchor='start')
    save(med, 36, 'diagram', d)

@reg(37)
def q37(med):
    d = D(370, 110); L, Rr, y = 30, 340, 45
    d.raw(f'<rect x="{L}" y="{y-6}" width="{Rr-L}" height="12" rx="3" fill="white" stroke="#111" stroke-width="1.6"/>')
    mx = (L + Rr) / 2; hw = 16
    d.raw(f'<rect x="{mx-hw}" y="{y-6}" width="{2*hw}" height="12" rx="5" fill="white" stroke="#111" stroke-width="1.2"/>')
    for x in range(int(mx - hw) + 4, int(mx + hw), 5): d.line(x, y + 4, x + 4, y - 4, 0.9)
    d.line(L + 6, 14, Rr - 6, 14, 1.2); d.arrowhead(L, 14, 180, 9); d.arrowhead(Rr, 14, 0, 9)
    d.raw(f'<rect x="{mx-34}" y="3" width="68" height="22" fill="white"/>'); d.text(mx, 20, '100 cm', size=16)
    d.line(mx - hw + 6, y + 18, mx + hw - 6, y + 18, 1.1); d.arrowhead(mx - hw, y + 18, 180, 8); d.arrowhead(mx + hw, y + 18, 0, 8)
    d.text(mx, y + 38, '10 cm', size=15)
    d.text(L - 6, y + 6, it('A'), size=17, anchor='end'); d.text(Rr + 6, y + 6, it('B'), size=17, anchor='start')
    d.text(95, y + 32, '27 °C', size=15); d.text(275, y + 32, '27 °C', size=15)
    d.arrow(55, y + 42, 82, y + 8, 1.2, 8); d.text(50, y + 58, it('P'), size=17)
    d.arrow(318, y + 42, 291, y + 8, 1.2, 8); d.text(322, y + 58, it('Q'), size=17)
    save(med, 37, 'diagram', d)

@reg(38)
def q38(med):
    d = D(330, 190); g = 175; r = 32; cy = 70
    d.line(10, g, 320, g, 1.8)
    for cx, lab, top, sign in ((60, 'A', '+3' + it(' q'), '+'), (165, 'B', None, None), (270, 'C', '−2' + it(' q'), '−')):
        d.raw(f'<rect x="{cx-9}" y="{cy+r}" width="18" height="{g-12-cy-r}" fill="url(#hatch)" stroke="#111" stroke-width="1.3"/>')
        d.raw(f'<rect x="{cx-26}" y="{g-12}" width="52" height="12" fill="url(#hatch)" stroke="#111" stroke-width="1.3"/>')
        d.circle(cx, cy, r, sw=1.6); d.text(cx, cy + 7, it(lab), size=19)
        if top:
            d.text(cx, cy - r - 26, top, size=16)
            n = 14 if sign == '+' else 10
            for k in range(n):
                a = math.radians(90 + 360 * k / n + (0 if sign == '+' else 18))
                if math.sin(a) < -0.75: continue
                x, y = cx + (r + 9) * math.cos(a), cy - (r + 9) * math.sin(a)
                d.line(x - 4, y, x + 4, y, 1.3)
                if sign == '+': d.line(x, y - 4, x, y + 4, 1.3)
    d.b.insert(0, '<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#111" stroke-width="1"/></pattern></defs>')
    save(med, 38, 'diagram', d)

@reg(39)
def q39(med):
    d = D(260, 220); s = 30; x0, y0 = 22, 18
    for i in range(5):
        for j in range(6):
            x, y = x0 + i * s, y0 + j * 36
            if (i, j) in ((2, 3),): continue
            d.line(x - 4, y - 4, x + 4, y + 4, 1.2); d.line(x - 4, y + 4, x + 4, y - 4, 1.2)
    cx, cy, r = x0 + 4 * s + 18, y0 + 2.5 * 36 + 4, 68
    d.raw(f'<path d="M{cx},{cy-r} A{r},{r} 0 0 1 {cx},{cy+r} Z" fill="none" stroke="#111" stroke-width="1.8"/>')
    d.dot(cx, cy, 3); d.text(cx + 6, cy + 6, it('O'), size=17, anchor='start')
    d.text(cx + 8, cy - 26, it('r'), size=16, anchor='start'); d.text(cx + 8, cy + 38, it('r'), size=16, anchor='start')
    d.text(x0 + 2 * s, y0 + 3 * 36 + 6, it('B'), size=17)
    d.text(cx + r + 4, cy + 40, '2 Ω', size=16, anchor='start')
    a0, a1 = math.radians(55), math.radians(85); rr = r + 10
    d.raw(f'<path d="M{cx+rr*math.cos(a0):.1f},{cy-rr*math.sin(a0):.1f} A{rr},{rr} 0 0 0 {cx+rr*math.cos(a1):.1f},{cy-rr*math.sin(a1):.1f}" fill="none" stroke="#111" stroke-width="1.5"/>')
    d.arrowhead(cx + rr * math.cos(a1) - 2, cy - rr * math.sin(a1), 185, 11)
    d.text(cx + 50, cy - r - 2, it('ω'), size=18, anchor='start')
    save(med, 39, 'diagram', d)

def offset_poly(pts, dist):
    """Offset a closed polygon by dist along each edge's left normal (screen coordinates)."""
    n = len(pts); lines = []
    for i in range(n):
        (x1, y1), (x2, y2) = pts[i], pts[(i + 1) % n]; L = math.hypot(x2 - x1, y2 - y1)
        nx, ny = (y2 - y1) / L * dist, -(x2 - x1) / L * dist
        lines.append(((x1 + nx, y1 + ny), (x2 + nx, y2 + ny)))
    out = []
    for i in range(n):
        (p1, p2), (p3, p4) = lines[i - 1], lines[i]
        d1 = (p2[0] - p1[0], p2[1] - p1[1]); d2 = (p4[0] - p3[0], p4[1] - p3[1])
        den = d1[0] * d2[1] - d1[1] * d2[0]
        t = ((p3[0] - p1[0]) * d2[1] - (p3[1] - p1[1]) * d2[0]) / den
        out.append((p1[0] + t * d1[0], p1[1] + t * d1[1]))
    return out

@reg(40)
def q40(med):
    d = D(680, 285); S = lambda x, y: (x * 0.62 + 25, y * 0.62 - 38)
    A, B, C, E, Dd = S(25, 285), S(365, 285), S(670, 105), S(990, 265), S(670, 440)
    w = 4.5
    outer = offset_poly([B, C, E, Dd], w)   # corners listed clockwise on screen, so +w is outward
    t1 = offset_poly([B, C, Dd], -w); t2 = offset_poly([C, E, Dd], -w)
    d.poly(outer, close=True, w=1.6, fill='white'); d.poly(t1, close=True, w=1.6); d.poly(t2, close=True, w=1.6)
    d.raw(f'<rect x="{A[0]}" y="{A[1]-w}" width="{outer[0][0]-A[0]+1}" height="{2*w}" fill="white"/>')
    d.line(A[0], A[1] - w, outer[0][0] + 2, A[1] - w, 1.6); d.line(A[0], A[1] + w, outer[0][0] + 2, A[1] + w, 1.6); d.line(A[0], A[1] - w, A[0], A[1] + w, 1.6)
    for a, b in zip(outer, outer[1:] + outer[:1]): crosses(d, *a, *b, -1, step=11, r=3, off=8)
    for tri in (t1, t2):
        for a, b in zip(tri, tri[1:] + tri[:1]): crosses(d, *a, *b, 1, step=11, r=3, off=8)
    crosses(d, A[0] + 6, A[1] - w, B[0] - 8, A[1] - w, -1, step=11, r=3, off=8)
    crosses(d, A[0] + 6, A[1] + w, B[0] - 8, A[1] + w, 1, step=11, r=3, off=8)
    lab = lambda p, t, a='middle': d.text(p[0], p[1], t, size=17, anchor=a)
    lab((A[0] - 4, A[1] + 6), f'{it("θ")}{sub("1")}', 'end'); lab((A[0] - 2, A[1] + 30), it('A'))
    lab((B[0] - 6, B[1] + 32), it('B')); lab((C[0], C[1] - 14), it('C')); lab((Dd[0], Dd[1] + 30), it('D'))
    lab((E[0] + 18, E[1] - 12), f'{it("θ")}{sub("2")}', 'start'); lab((E[0] + 14, E[1] + 24), it('E'), 'start')
    def k(tip, frm, n):
        d.arrow(*S(*frm), *S(*tip), 1.0, 8); x, y = S(*frm); d.text(x - 4 if frm[0] < tip[0] else x + 4, y + 14, f'{it("k")}{sub(str(n))}', size=16, anchor='end' if frm[0] < tip[0] else 'start')
    k((250, 285), (150, 350), 1); k((510, 205), (385, 140), 1); k((490, 345), (380, 410), 1)
    k((835, 200), (965, 125), 2); k((835, 345), (965, 410), 2); k((670, 350), (880, 460), 2)
    save(med, 40, 'diagram', d)
    ox, oy, u, h = 40, 160, 70, 120
    for n in range(1, 6):
        d = D(310, 200)
        d.arrow(ox, oy, ox, 22, 1.8, 11); d.arrow(ox, oy, ox + 3 * u + 50, oy, 1.8, 11)
        d.text(ox - 6, 28, it('Q'), size=18, anchor='end')
        for k_, lab_ in enumerate('ABCE'):
            if k_: d.line(ox + k_ * u, oy - 5, ox + k_ * u, oy + 5, 1.4)
            d.text(ox + k_ * u, oy + 24, it(lab_), size=17)
        for j in (1, 2, 3): d.line(ox - 5, oy - j * h / 4, ox + 5, oy - j * h / 4, 1.4)
        X = lambda t: ox + t * u; Y = lambda q: oy - q * h / 4
        if n == 1: d.line(X(0), Y(4), X(3), Y(4), 2)
        if n == 2: d.poly([(X(0), Y(4)), (X(1), Y(4)), (X(1), Y(2)), (X(3), Y(2))], w=2)
        if n == 3: d.poly([(X(0), Y(4)), (X(1), Y(4)), (X(1), Y(2.5)), (X(2), Y(2.5)), (X(2), Y(1.5)), (X(3), Y(1.5))], w=2)
        if n == 4: d.line(X(0), Y(4), X(3), Y(0), 2)
        if n == 5: curve(d, lambda x: Y(4 * ((X(3) - x) / (3 * u)) ** 2.2), X(0), X(3), w=2)
        save(med, 40, f'option-{n}', d)

def res_lab(d, a, b, side=1, length=26, lab=None, off=13, size=15):
    """Resistor from a to b with an italic label beside its middle (side picks the normal)."""
    d.resistor(*a, *b, n=6, amp=4, length=length)
    L = math.hypot(b[0] - a[0], b[1] - a[1]); nx, ny = (a[1] - b[1]) / L * side, (b[0] - a[0]) / L * side
    if ny > 0.3: off += 4
    d.text((a[0] + b[0]) / 2 + nx * off, (a[1] + b[1]) / 2 + ny * off + 5, lab or it('R'), size=size)

def cell_h(d, x, y, lab, below=26):
    d.line(x - 4, y - 12, x - 4, y + 12, 2.0); d.line(x + 4, y - 6, x + 4, y + 6, 4.2)
    d.text(x, y + below, lab, size=16)

def hop(d, x, y1, y2, hy):
    """Vertical wire from y1 to y2 hopping over a horizontal wire at hy (y1 < y2)."""
    d.raw(f'<path d="M{x},{y1} V{hy-6} A6,6 0 0 1 {x},{hy+6} V{y2}" fill="none" stroke="#111" stroke-width="1.8"/>')

@reg(41)
def q41(med):
    d = D(900, 625); E_r = f'{it("E")}, {it("r")}'
    # (a) a cube of twelve resistors, the cell across a body diagonal
    S = lambda x, y: (x * 0.65 - 15, y * 0.65 - 60)
    F = [S(205, 210), S(395, 210), S(395, 400), S(205, 400)]; Bk = [S(250, 155), S(440, 155), S(440, 350), S(250, 350)]
    for i in range(4):
        j = (i + 1) % 4
        side = 1 if i in (0, 1) else -1
        res_lab(d, F[i], F[j], 1 if i != 1 else -1, length=30); res_lab(d, Bk[i], Bk[j], 1 if i != 1 else -1, length=30)
        res_lab(d, F[i], Bk[i], 1, length=18, off=11)
    for pt in F + Bk: d.dot(*pt, 2.2)
    x0, yb = S(50, 0)[0], S(0, 515)[1]; xr = S(590, 0)[0]
    d.poly([F[3], (x0, F[3][1]), (x0, yb), (S(296, 0)[0], yb)], w=1.8); d.poly([(S(304, 0)[0], yb), (xr, yb), (xr, Bk[1][1]), Bk[1]], w=1.8)
    cell_h(d, S(300, 0)[0], yb, E_r); d.arrow(x0, yb - 20, x0, yb - 52, 1.8, 10); d.text(x0 - 6, yb - 38, f'{it("I")}{sub("a")}', size=17, anchor='end')
    # (b) three parallel groups in series
    S = lambda x, y: (x * 0.5 + 385, y * 0.5 + 10)
    def group(n1, n2, ys, xa, xb):
        for y in ys:
            a, b = S(xa, y), S(xb, y)
            d.poly([S(n1, 253), a, b, S(n2, 253)], w=1.6) if y != 253 else d.line(*S(n1, 253), *S(n2, 253), 1.6)
            d.raw(f'<rect x="{(a[0]+b[0])/2-17}" y="{a[1]-6}" width="34" height="12" fill="white"/>')
            d.resistor((a[0] + b[0]) / 2 - 17, a[1], (a[0] + b[0]) / 2 + 17, a[1], n=6, amp=4, length=30)
            d.text((a[0] + b[0]) / 2, a[1] - 9, it('R'), size=15)
    group(90, 385, (170, 253, 335), 140, 340); group(385, 680, (45, 128, 212, 295, 378, 462), 435, 635); group(680, 975, (170, 253, 335), 730, 930)
    yb = S(0, 520)[1]
    d.poly([S(90, 253), S(48, 253), (S(48, 0)[0], yb), (S(521, 0)[0], yb)], w=1.8); d.poly([(S(537, 0)[0], yb), (S(1015, 0)[0], yb), S(1015, 253), S(975, 253)], w=1.8)
    cell_h(d, S(529, 0)[0], yb, E_r); d.arrow(S(48, 0)[0], S(0, 410)[1], S(48, 0)[0], S(0, 375)[1], 1.8, 10)
    d.text(S(48, 0)[0] - 6, S(0, 400)[1], f'{it("I")}{sub("b")}', size=17, anchor='end')
    # (c) twelve resistors in a ladder
    S = lambda x, y: (x * 0.5 + 385, y * 0.5 + 330)
    R_ = lambda x1, x2, y: res_lab(d, S(x1, y), S(x2, y), 1, length=34, off=11)
    d.line(*S(115, 88), *S(115, 420)); d.line(*S(48, 253), *S(180, 253)); d.dot(*S(115, 253), 3)
    R_(115, 315, 88); R_(180, 315, 253); R_(115, 315, 420)
    for x, a, b in ((315, 45, 128), (315, 212, 295), (315, 378, 462), (512, 128, 212), (512, 295, 378), (715, 170, 335), (915, 45, 462)):
        d.line(*S(x, a), *S(x, b))
    R_(315, 915, 45); R_(315, 512, 128); R_(315, 512, 212); R_(315, 512, 295); R_(315, 512, 378)
    d.line(*S(512, 170), *S(560, 170)); R_(560, 715, 170); d.line(*S(512, 335), *S(560, 335)); R_(560, 715, 335)
    d.line(*S(715, 253), *S(760, 253)); R_(760, 915, 253)
    x_ret = S(745, 0)[0]; yb = S(0, 520)[1]
    R_(315, 690, 462); d.line(*S(690, 462), x_ret - 7, S(0, 462)[1]); d.raw(f'<path d="M{x_ret-7},{S(0,462)[1]} A7,7 0 0 1 {x_ret+7},{S(0,462)[1]}" fill="none" stroke="#111" stroke-width="1.8"/>')
    d.line(x_ret + 7, S(0, 462)[1], *S(915, 462))
    d.line(x_ret, S(0, 253)[1], x_ret, yb); d.dot(x_ret, S(0, 253)[1], 3)
    d.poly([S(48, 253), (S(48, 0)[0], yb), (S(396, 0)[0], yb)], w=1.8); d.line(S(412, 0)[0], yb, x_ret, yb)
    cell_h(d, S(404, 0)[0], yb, E_r); d.arrow(S(48, 0)[0], S(0, 400)[1], S(48, 0)[0], S(0, 365)[1], 1.8, 10)
    d.text(S(48, 0)[0] - 6, S(0, 392)[1], f'{it("I")}{sub("c")}', size=17, anchor='end')
    save(med, 41, 'diagram', d)

def ab_graph(d, ox, oy, xa, xb, f, ylab, w=230, h=150, curved=False):
    gaxes(d, ox, oy, w, h, ylab, it('V'))
    ya, yb = f(xa), f(xb)
    d.line(xa, oy, xa, ya, 1.1, '4 3'); d.line(xb, oy, xb, yb, 1.1, '4 3')
    curve(d, f, xa, xb, n=60, w=1.8)
    xm = (xa + xb) / 2; e = 1
    d.arrowhead(xm + 4, f(xm + 4), math.degrees(math.atan2(f(xm + 4 + e) - f(xm + 4), e)), 11)
    d.text(xa - 2, ya - 6, it('a'), size=17, anchor='end'); d.text(xb + 2, yb - 6, it('b'), size=17, anchor='start')

@reg(42)
def q42(med):
    ox, oy = 40, 165
    d = D(290, 200); ab_graph(d, ox, oy, 110, 240, lambda x: oy - 0.66 * (x - ox) + 2, it("E")); save(med, 42, 'diagram', d)
    shapes = {1: lambda x: oy - 75, 2: lambda x: oy - 0.62 * (x - ox),
              3: lambda x: oy - 40 - 85 * ((x - 110) / 130) ** 2.2, 4: lambda x: oy - 30 - 4200 / (x - 40),
              5: lambda x: oy - 115 + 0.62 * (x - 110)}
    for n, f in shapes.items():
        d = D(290, 200); ab_graph(d, ox, oy, 110, 240, f, it('P')); save(med, 42, f'option-{n}', d)

@reg(43)
def q43(med):
    d = D(220, 210); L, Rr, T, wl, B = 30, 190, 20, 100, 160
    d.raw(f'<path d="M{L},{T} V{B-12} Q{L},{B} {L+12},{B} H{(L+Rr)/2-4} M{(L+Rr)/2+4},{B} H{Rr-12} Q{Rr},{B} {Rr},{B-12} V{T}" fill="none" stroke="#111" stroke-width="3"/>')
    d.line(L + 2, wl, Rr - 2, wl, 1.2)
    for k, y in enumerate(range(wl + 9, B - 3, 9)):
        for x in range(L + 6 + (k % 2) * 7, Rr - 8, 14): d.line(x, y, x + 8, y, 0.9)
    d.arrow(150, 200, (L + Rr) / 2 + 3, B + 5, 1.4, 11)
    ntext(d, 160, 205, W('hole', med), med, size=15, anchor='start')
    d.w = 250
    save(med, 43, 'diagram', d)

@reg(44)
def q44(med):
    d = D(430, 330); xl, xc, T, B = 70, 230, 30, 275; by = 160; cy = 110; tx = 225
    d.line(xl, T, 300, T); d.dot(300, T, 4); d.text(308, T + 6, f'{it("V")}{sub("cc")} = +10 V', size=16, anchor='start')
    d.dot(xc, T, 3.5)
    d.resistor(xl, T, xl, by, n=6, amp=5, length=34); d.text(xl - 10, 94, '100 kΩ', size=16, anchor='end')
    d.resistor(xc, T, xc, cy, n=6, amp=5, length=30); d.text(xc - 10, 76, f'{it("R")}{sub("c")}', size=16, anchor='end')
    d.dot(xc, cy, 3.5); d.line(xc, cy, 290, cy); d.dot(290, cy, 4)
    d.dot(xl, by, 3.5); d.line(xl, by, tx - 8, by)
    d.circle(tx + 6, by, 22, sw=1.5, fill='none'); d.line(tx - 2, by - 13, tx - 2, by + 13, 3)
    d.line(tx - 2, by - 6, xc, by - 22, 1.6); d.line(xc, by - 22, xc, cy, 1.6)
    d.line(tx - 2, by + 6, xc, by + 22, 1.6); d.arrowhead(xc - 1, by + 21, math.degrees(math.atan2(16, 32)), 9); d.line(xc, by + 22, xc, B, 1.6)
    d.resistor(xl, by, xl, B, n=6, amp=5, length=34)
    d.arrow(xl - 16, 232, xl + 18, 202, 1.3, 9); d.text(xl - 20, 230, it('R'), size=17, anchor='end')
    d.line(xl, B, xc, B); d.dot(150, B, 3.5); d.line(150, B, 150, 292); ground(d, 150, 292)
    save(med, 44, 'diagram', d)

def xgrid(d, S, xs, ys, skip=()):
    for x in xs:
        for y in ys:
            if (x, y) in skip: continue
            X, Y = S(x, y); d.line(X - 3.5, Y - 3.5, X + 3.5, Y + 3.5, 1.1); d.line(X - 3.5, Y + 3.5, X + 3.5, Y - 3.5, 1.1)

@reg(45)
def q45(med):
    S = lambda x, y: (x * 0.6 - 40, y * 0.6 - 20)
    d = D(190, 180); xgrid(d, S, (97, 180, 263, 346), (75, 157, 240, 322))
    O = S(228, 197); d.dot(*O, 3.5); d.text(O[0] + 7, O[1] + 6, it('O'), size=17, anchor='start')
    d.arrow(O[0], O[1] - 3, O[0], O[1] - 38, 1.6, 10); d.arrow(O[0], O[1] + 3, O[0], O[1] + 38, 1.6, 10)
    d.text(O[0], O[1] - 46, it('P'), size=17); d.text(O[0], O[1] + 60, it('Q'), size=17)
    save(med, 45, 'diagram', d)
    S = lambda x, y: (x * 0.5 + 5, y * 0.5 + 2)
    opts = {  # circles (cx, r) in scan units with O at (300, 172); arrows (circle, angle, ccw, label, label xy)
        1: ([(195, 105)], [(0, 28, True, 'P', (300, 100)), (0, -28, False, 'Q', (306, 250))]),
        2: ([(195, 105), (237, 63)], [(1, -62, False, 'P', (262, 192)), (0, -42, False, 'Q', (298, 268))]),
        3: ([(195, 105), (237, 63)], [(0, 32, True, 'Q', (318, 92)), (1, -75, False, 'P', (258, 210))]),
        4: ([(132, 64), (260, 64)], [(0, 78, True, 'P', (150, 84)), (1, 102, False, 'Q', (240, 84))]),
        5: ([(195, 105)], [(0, -30, False, 'P', (322, 240)), (0, -52, False, 'Q', (286, 285))]),
    }
    for n, (circles, arrows) in opts.items():
        d = D(200, 175)
        xgrid(d, S, (72, 155, 237, 320), (43, 127, 208, 290))
        for cx, r in circles: X, Y = S(cx, 172); d.circle(X, Y, r * 0.5, sw=1.5, fill='none')
        for ci, a, ccw, lab, (lx, ly) in arrows:
            cx, r = circles[ci]; ar = math.radians(a)
            X, Y = S(cx + r * math.cos(ar), 172 - r * math.sin(ar))
            dx, dy = (-math.sin(ar), -math.cos(ar)) if ccw else (math.sin(ar), math.cos(ar))
            d.arrowhead(X, Y, math.degrees(math.atan2(dy, dx)), 10)
            d.text(*S(lx, ly), it(lab), size=16)
        oxy = S(300, 172) if n != 4 else S(196, 172)
        d.dot(*oxy, 3); d.text(oxy[0] + 5, oxy[1] + 6, it('O'), size=16, anchor='start')
        d.text(*S(352, 325), it('B'), size=16)
        save(med, 45, f'option-{n}', d)

@reg(46)
def q46(med):
    d = D(900, 185)
    def panel(x0, out, series_in, fb):
        S = lambda x, y: (x * 0.5 + x0, y * 0.5 + 2)
        tin = S(60 if series_in else 110, 65); d.circle(*tin, 4, sw=1.4); d.text(tin[0] - 8, tin[1] + 6, f'{it("V")}{sub("in")}', size=16, anchor='end')
        if series_in:
            d.line(tin[0] + 4, tin[1], S(105, 65)[0], tin[1], 1.6); res_lab(d, S(105, 65), S(175, 65), -1, length=28, lab='10 kΩ', off=14, size=15)
            d.line(S(175, 65)[0], tin[1], S(222, 65)[0], tin[1], 1.6)
        else: d.line(tin[0] + 4, tin[1], S(222, 65)[0], tin[1], 1.6)
        d.poly([S(222, 28), S(222, 128), S(305, 78)], close=True, w=1.8, fill='white')
        d.text(*S(240, 74), '+', size=17); d.text(*S(240, 111), '−', size=17)
        d.line(*S(305, 78), S(478, 78)[0] - 4, S(0, 78)[1], 1.6); d.circle(*S(478, 78), 4, sw=1.4)
        d.text(S(478, 78)[0] + 8, S(0, 78)[1] + 8, f'{it("V")}{sub(out)}', size=16, anchor='start')
        node = S(200, 183)
        d.poly([S(222, 97), S(200, 97), node], w=1.6); d.dot(*node, 4)
        x = 200
        for xr, lab in fb:
            d.line(*S(x, 183), *S(xr - 34, 183), 1.6); res_lab(d, S(xr - 34, 183), S(xr + 34, 183), -1, length=28, lab=lab, off=14, size=15); x = xr + 34
        d.poly([S(x, 183), S(440, 183), S(440, 78)], w=1.6)
        res_lab(d, node, S(200, 300), 1, length=30, lab='10 kΩ', off=34, size=15)
        d.line(*S(200, 300), *S(200, 318), 1.6); ground(d, *S(200, 318))
    panel(20, 'A', False, [(285, '40 kΩ')])
    panel(320, 'B', True, [(285, '40 kΩ')]); panel(620, 'C', False, [(275, '40 kΩ'), (385, '10 kΩ')])
    save(med, 46, 'diagram', d)

@reg(49)
def q49(med):
    def dip(y0, um, ym, ue, ye, p=2.0):
        """Falls from y0 at u=0 to a minimum ym at um, then rises to ye at ue."""
        return lambda u: ym + (y0 - ym) * (1 - u / um) ** p if u <= um else ym + (ye - ym) * ((u - um) / (ue - um)) ** 2
    shapes = {1: (dip(0.79, 0.43, 0, 0.80, 0.41), 0.80), 2: (lambda u: 0.79 * (1 - u / 0.8) ** 1.7, 0.80),
              3: (dip(0.79, 0.71, 0.005, 0.81, 0.12, 1.3), 0.81), 4: (lambda u: 0.80 * (1 - u / 0.79), 0.79),
              5: (dip(0.80, 0.54, 0.2, 0.79, 0.33), 0.79)}
    for n, (f, ue) in shapes.items():
        d = D(270, 230); ox, oy, w, h = 45, 195, 200, 170
        gaxes(d, ox, oy, w, h, it('W'), it('s'))
        curve(d, lambda x: oy - h * f((x - ox) / w), ox, ox + w * ue, n=120, w=1.8)
        save(med, 49, f'option-{n}', d)

@reg(50)
def q50(med):
    d = D(320, 190); ox, oy, R = 135, 140, 85
    d.arrow(ox - 125, oy, ox + 135, oy, 1.6, 11); d.arrow(ox, oy + 45, ox, oy - 125, 1.6, 11)
    d.text(ox + 148, oy + 7, it('X'), size=18, anchor='start'); d.text(ox + 8, oy - 110, it('Y'), size=18, anchor='start')
    d.poly([(ox + R * math.cos(math.radians(a)), oy - R * math.sin(math.radians(a))) for a in range(0, 181, 3)], w=1.6, dash='7 5')
    for x in (ox - R, ox + R): d.line(x, oy - 5, x, oy + 5, 1.4)
    d.circle(ox, oy, 9, sw=1.5, fill='none'); d.dot(ox, oy, 3)
    a = math.radians(42); d.arrow(ox + 9 * math.cos(a), oy - 9 * math.sin(a), ox + R * math.cos(a), oy - R * math.sin(a), 1.5, 11)
    d.text(ox + 40, oy - 22, it('R'), size=18); d.text(ox + 18, oy + 26, it('O'), size=18)
    save(med, 50, 'diagram', d)
    bx = f'{it("B")}{sub(it("x"))}'
    def frame(dd, ox, oy, top, bot):
        dd.arrow(ox - 120, oy, ox + 120, oy, 1.6, 11); dd.arrow(ox, oy + bot, ox, oy - top, 1.6, 11)
        dd.text(ox + 6, oy - top + 12, bx, size=18, anchor='start'); dd.text(ox + 132, oy + 12, it('x'), size=18, anchor='start')
    R = 75
    def labs(dd, ox, oy, ry=24, rx=2, z=(-9, 12)):
        dd.text(ox - R + 2 - rx, oy + ry, f'–{it("R")}', size=17); dd.text(ox + R + 2 + rx, oy + ry, it('R'), size=17)
        dd.text(ox + z[0], oy - 8, '0', size=17); dd.text(ox + z[1], oy + 24, '0', size=17)
    # (1) constant, dashed edges at ±R
    d = D(280, 200); ox, oy = 135, 160; frame(d, ox, oy, 145, 40)
    d.line(ox - R, oy - 85, ox + R, oy - 85, 2.0)
    for x in (ox - R, ox + R): d.line(x, oy - 85, x, oy, 1.3, '5 4')
    labs(d, ox, oy); save(med, 50, 'option-1', d)
    # (2) U below the axis
    d = D(280, 200); ox, oy = 135, 60; frame(d, ox, oy, 50, 125)
    curve(d, lambda x: oy + 100 * (1 - ((x - ox) / R) ** 2) if abs(x - ox) <= R else oy, ox - R, ox + R, n=120, w=1.8)
    d.text(ox - R - 18, oy + 22, f'–{it("R")}', size=17); d.text(ox + R + 15, oy + 22, it('R'), size=17)
    d.text(ox - 9, oy - 8, '0', size=17); d.text(ox + 12, oy + 24, '0', size=17)
    save(med, 50, 'option-2', d)
    # (3) arch above, from -R to R
    d = D(280, 200); ox, oy = 135, 160; frame(d, ox, oy, 145, 45)
    curve(d, lambda x: oy - 120 * (1 - ((x - ox) / R) ** 2), ox - R, ox + R, n=120, w=1.8)
    labs(d, ox, oy); save(med, 50, 'option-3', d)
    # (4) and (5) S-shapes: Bx follows sign(-x) or sign(x) with dashed edges at ±R
    for n, sg in ((4, -1), (5, 1)):
        d = D(280, 250); ox, oy = 135, 135; frame(d, ox, oy, 120, 110)
        f = lambda x: oy - sg * 95 * math.copysign(math.sin(math.pi / 2 * min(abs(x - ox) / R, 1)), x - ox)
        curve(d, f, ox - R, ox + R, n=160, w=1.8)
        for x in (ox - R, ox + R): d.line(x, f(x), x, oy, 1.3, '5 4')
        labs(d, ox, oy, rx=20, z=(-24, 24) if sg < 0 else (-9, 12)); save(med, 50, f'option-{n}', d)

if __name__ == '__main__':
    qs = [int(a) for a in sys.argv[2:]] or sorted(R)
    for q in qs: R[q](sys.argv[1])
