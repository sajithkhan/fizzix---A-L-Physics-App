"""Generator for the 2021 (2022 exam) Paper I pictures, read by hand (ADR-0039).

The questions are in content/papers/2021.json; each function here draws one question's
diagram and picture options, measured against the scan, under ../2021/<medium>/qNN/.
Run:  python3 -I tools/draw_2021.py ta 9 12
"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from svglib import *
from shape import outline_native
from draw_2026 import ntext, FAM
from draw_2025 import gaxes, curve, dim, crosses, charge
from draw_2024 import and_gate
from draw_2022 import res_lab, mid_head, xgrid

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '2021')
R = {}
WORDS = {
    'fig1': {'ta': 'உரு (1)', 'si': '(1) රූපය'},
    'fig2': {'ta': 'உரு (2)', 'si': '(2) රූපය'},
    'ring': {'ta': 'கடத்தும் வளையம்', 'si': 'සන්නායක මුදුව'},
    'water': {'ta': 'நீர்', 'si': 'ජලය'},
}
def W(k, med): return WORDS[k][med]
def save(med, q, name, d):
    p = f'{OUT}/{med}/q{q:02d}'; os.makedirs(p, exist_ok=True)
    open(f'{p}/{name}.svg', 'w').write(outline_native(d.svg()))
def reg(q):
    def f(fn): R[q] = fn; return fn
    return f

def hand(d, x, y):
    """A fist gripping a string that leaves it at (x, y) to the right, with the forearm to the left."""
    d.raw(f'<path d="M{x-75},{y-22} C{x-50},{y-26} {x-30},{y-24} {x-14},{y-20}" fill="none" stroke="#111" stroke-width="1.5"/>')
    d.raw(f'<path d="M{x-75},{y+5} L{x-48},{y+5}" fill="none" stroke="#111" stroke-width="1.5"/>')
    d.raw(f'<path d="M{x-14},{y-20} C{x-2},{y-18} {x+4},{y-8} {x},{y-2} C{x-4},{y+16} {x-20},{y+28} {x-36},{y+26} '
          f'C{x-46},{y+24} {x-50},{y+14} {x-48},{y+5} C{x-44},{y-6} {x-34},{y-12} {x-22},{y-12} Z" fill="white" stroke="#111" stroke-width="1.5"/>')
    for i in range(3):
        cx = x - 40 + i * 9
        d.raw(f'<path d="M{cx},{y-8} C{cx+6},{y-2} {cx+6},{y+10} {cx-2},{y+18}" fill="none" stroke="#111" stroke-width="1.2"/>')
    d.raw(f'<path d="M{x-12},{y-14} C{x-6},{y-10} {x-4},{y-4} {x-8},{y+2}" fill="none" stroke="#111" stroke-width="1.2"/>')

def wall(d, x, y1, y2, step=7, side=1):
    d.line(x, y1, x, y2, 2.0)
    for yy in range(int(y1), int(y2), step): d.line(x, yy + step, x + 9 * side, yy, 1.1)

@reg(9)
def q9(med):
    d = D(430, 150); y = 50
    hand(d, 95, y)
    d.rect(95, y - 3, 150, 6, sw=1.5); d.rect(245, y - 6, 165, 12, sw=1.5)
    wall(d, 410, y - 28, y + 22)
    d.text(170, y - 12, it('A'), size=17); d.text(328, y - 14, it('B'), size=17)
    d.line(97, y + 30, 97, y + 42, 1.4); d.arrow(97, y + 36, 150, y + 36, 1.5, 10)
    d.text(156, y + 42, it('x'), size=17, anchor='start'); d.text(97, y + 62, '0', size=16)
    save(med, 9, 'diagram', d)
    ox, oy, L = 40, 165, 135
    for n, (a, b) in enumerate([(62, 31), (62, 44), (60, 122), (58, 82), (62, 62)], 1):
        d = D(230, 195); gaxes(d, ox, oy, 155, 145, it('v'), it('x'))
        s = ox + 65; d.poly([(ox, oy - a), (s, oy - a), (s, oy - b), (ox + L, oy - b)], w=1.9)
        save(med, 9, f'option-{n}', d)

@reg(10)
def q10(med):
    d = D(270, 100); y = 50
    d.dot(20, y, 3.5); d.text(14, y + 6, it('X'), size=18, anchor='end')
    d.line(20, y, 68, y, 1.6); d.rect(68, y - 17, 48, 34, sw=1.6)
    gx = 116; and_gate(d, gx, y, w=96, h=84)
    d.circle(gx + 96 + 5, y, 5, sw=1.6); d.line(gx + 106, y, 245, y, 1.6)
    d.dot(245, y, 3.5); d.text(252, y + 6, it('Y'), size=18, anchor='start')
    save(med, 10, 'diagram', d)

@reg(11)
def q11(med):
    d = D(330, 290); S = lambda x, y: ((x - 1070) * 0.5, (y - 590) * 0.5)
    ax0, ay = S(1085, 848); ax1 = S(1670, 848)[0]; lx = S(1412, 0)[0]
    d.line(ax0, ay, ax1, ay, 1.6)
    d.line(lx, S(0, 668)[1], lx, S(0, 1030)[1], 1.1, '4 3')
    hx = 7; hh = 14
    d.raw(f'<path d="M{lx-hx},{ay-hh} Q{lx-1},{ay} {lx-hx},{ay+hh} L{lx+hx},{ay+hh} Q{lx+1},{ay} {lx+hx},{ay-hh} Z" fill="white" stroke="#111" stroke-width="1.4"/>')
    ox = S(1120, 0)[0]; d.arrow(ox, ay, ox, S(0, 742)[1], 1.6, 10); d.text(ox - 6, S(0, 748)[1], it('A'), size=17, anchor='end')
    for x in (1255, 1570):
        fx = S(x, 0)[0]; d.dot(fx, ay, 3.5); d.text(fx - 2, ay + 20, it('F'), size=17)
    rays = {'P': ((1412, 742), (1602, 615)), 'Q': ((1412, 805), (1600, 805)), 'R': ((1412, 850), (1608, 915)), 'S': ((1412, 972), (1610, 1125))}
    for lab, (a, b) in rays.items():
        A, B = S(*a), S(*b); d.line(*A, *B, 1.5); mid_head(d, *A, *B, 0.6, 10)
        d.text(B[0] + 6, B[1] + 6, it(lab), size=17, anchor='start')
    save(med, 11, 'diagram', d)

@reg(12)
def q12(med):
    d = D(250, 175); ox, oy = 40, 145
    gaxes(d, ox, oy, 175, 130, it('s'), it('t'))
    f1 = lambda x: oy - 55 * math.sqrt(max(x - ox, 0) / 55) if x < ox + 55 else oy - 55
    curve(d, f1, ox, ox + 55, n=60)
    d.line(ox + 55, oy - 55, ox + 100, oy - 55, 1.8)
    curve(d, lambda x: oy - 55 - 70 * ((x - ox - 100) / 50) ** 2, ox + 100, ox + 150, n=40)
    save(med, 12, 'diagram', d)
    T = [(0, 0), (1, 0), (2, 0), (3, 0)]
    shapes = {
        1: [[(0, 55), (55, 55)], [(55, 0), (110, 0)], [(110, -55), (165, -55)]],
        2: [[(0, 0), (55, 55), (110, 55), (165, 110)]],
        3: [[(0, 55), (55, 0), (110, 0), (165, 55)]],
        4: [[(0, 0), (55, 55), (110, 55), (165, 0)]],
        5: [[(0, 55), (55, 0), (110, 0), (165, -55)]],
    }
    for n, segs in shapes.items():
        neg = n in (1, 5); h = 245 if neg else 190
        d = D(250, h); ox, oy = 40, 155
        gaxes(d, ox, oy, 195, 130, it('v'), it('t'))
        for s in segs: d.poly([(ox + x * 0.95, oy - y * 1.2) for x, y in s], w=1.9)
        if n == 1:
            d.line(ox + 52, oy - 66, ox + 52, oy, 1.1, '4 3'); d.line(ox + 104.5, oy, ox + 104.5, oy + 66, 1.1, '4 3')
        save(med, 12, f'option-{n}', d)

def bipolar(d, ox, oy, w, up, down, ylab):
    d.arrow(ox, oy + down, ox, oy - up, 1.7, 10); d.arrowhead(ox, oy + down, 90, 10)
    d.arrow(ox - 14, oy, ox + w, oy, 1.7, 10)
    d.text(ox - 4, oy - up + 6, ylab, size=17, anchor='end'); d.text(ox + w + 4, oy + 16, it('t'), size=17, anchor='start')
    d.text(ox - 4, oy - 4, '0', size=15, anchor='end'); d.text(ox + 7, oy + 17, '0', size=15)

@reg(13)
def q13(med):
    d = D(260, 210); cx, cy, r = 110, 115, 75
    d.circle(cx, cy, r, sw=1.6, fill='none')
    d.arrow(cx, cy, cx, 12, 1.6, 10); d.text(cx + 4, 20, it('Y'), size=17, anchor='start')
    d.arrow(cx - r, cy, cx + r + 45, cy, 1.6, 10); d.text(cx + r + 50, cy + 6, it('X'), size=17, anchor='start')
    a = math.radians(45); Ax, Ay = cx + r * math.cos(a), cy - r * math.sin(a)
    d.line(cx, cy, Ax, Ay, 1.6); d.dot(Ax, Ay, 3.5); d.line(Ax, Ay, Ax, cy, 1.1, '4 3')
    d.poly([(Ax - 8, cy), (Ax - 8, cy - 8), (Ax, cy - 8)], w=1.1)
    d.text(Ax + 1, cy + 20, it('P'), size=17); d.text(Ax + 6, Ay - 6, it('A'), size=17, anchor='start')
    pts = [(cx + (r + 30) * math.cos(math.radians(t)), cy - (r + 30) * math.sin(math.radians(t))) for t in range(22, 56, 2)]
    d.poly(pts, w=1.5); d.arrowhead(*pts[-1], math.degrees(math.atan2(pts[-1][1] - pts[-2][1], pts[-1][0] - pts[-2][0])), 10)
    save(med, 13, 'diagram', d)
    P = 150; A = 38; ox = 40
    funcs = {1: ('cos', '-sin'), 2: ('sin', '-sin'), 3: ('cos', 'cos'), 4: ('sin', 'c+'), 5: ('sin', 'c0')}
    def f(k, t):
        ph = 2 * math.pi * t / P
        return {'cos': math.cos(ph), 'sin': math.sin(ph), '-sin': -math.sin(ph), 'c+': 0.75, 'c0': 0.0}[k]
    for n, (fx, fv) in funcs.items():
        d = D(240, 300); y1, y2 = 70, 220
        bipolar(d, ox, y1, 180, 55, 65, it('x')); bipolar(d, ox, y2, 180, 55, 65, it('v'))
        curve(d, lambda x: y1 - A * f(fx, x - ox), ox, ox + P, n=90, w=1.9)
        curve(d, lambda x: y2 - A * f(fv, x - ox), ox, ox + P, n=90, w=1.9)
        if n <= 3:
            for k in (1, 2, 3): d.line(ox + P * k / 4, y1 - 55, ox + P * k / 4, y2 + 65, 1.0, '4 3')
        save(med, 13, f'option-{n}', d)

def harrow2(d, x1, x2, y, lab, size=17):
    """Horizontal dimension arrow with heads at both ends and a label sitting on a gap in its middle."""
    m = (x1 + x2) / 2; g = 9
    d.line(x1 + 8, y, m - g, y, 1.4); d.line(m + g, y, x2 - 8, y, 1.4)
    d.arrowhead(x1, y, 180, 10); d.arrowhead(x2, y, 0, 10); d.text(m, y + 6, it(lab), size=size)

@reg(17)
def q17(med):
    d = D(340, 100); y = 55; a, b, c = 25, 210, 318
    d.line(a + 9, y, b - 9, y, 1.1, '5 4'); d.line(b + 9, y, c - 9, y, 1.1, '5 4')
    charge(d, a, y, +1); charge(d, b, y, -1); charge(d, c, y, +1)
    harrow2(d, a, b - 1, y - 22, 'x'); harrow2(d, b + 1, c, y - 22, 'y')
    for x, lab in ((a, '+4' + it('q')), (b, '−' + it('q')), (c, '+' + it('q'))): d.text(x - 4, y + 32, lab, size=17)
    save(med, 17, 'diagram', d)

@reg(18)
def q18(med):
    d = D(305, 180); ty = 76; px, py, pr = 245, 51, 15
    d.line(5, ty, px - 10, ty, 2.0)
    d.rect(20, 21, 66, 55, sw=1.8)
    d.line(86, py - pr, px, py - pr, 1.5)
    d.arrowhead(125, py - pr, 0, 10); d.arrowhead(205, py - pr, 180, 10)
    d.text(165, py - pr - 9, it('T') + sub('2'), size=17)
    d.circle(px, py, pr, sw=1.8); d.dot(px, py, 2.5)
    d.raw(f'<path d="M{px+3},{py-6} L{px+7},{py-2} L{px-17},{ty+3} L{px-21},{ty-1} Z" fill="white" stroke="#111" stroke-width="1.4"/>')
    sx = px + pr; d.line(sx, py, sx, 150, 1.5)
    d.arrowhead(sx, 94, 90, 10); d.arrowhead(sx, 137, -90, 10)
    d.text(sx + 10, 121, it('T') + sub('1'), size=17, anchor='start')
    d.rect(sx - 18, 150, 36, 16, sw=1.5, fill='#999'); d.text(sx + 24, 164, it('m'), size=17, anchor='start')
    save(med, 18, 'diagram', d)

@reg(19)
def q19(med):
    ox, oy, w, h = 55, 150, 120, 125
    for n in range(1, 6):
        d = D(210, 175); gaxes(d, ox, oy, w, h, it('PV'), it('P'), zeros=False)
        if n == 1: curve(d, lambda x: oy - 10 - 3000 / (x - ox + 25), ox + 8, ox + 105)
        if n == 2: curve(d, lambda x: oy - 6 - 100 * ((x - ox - 12) / 85) ** 1.8, ox + 12, ox + 97)
        if n == 3: d.line(ox + 7, oy - 7, ox + 85, oy - 95, 1.8)
        if n == 4: d.line(ox + 10, oy - 85, ox + 95, oy - 8, 1.8)
        if n == 5: d.line(ox + 8, oy - 60, ox + 105, oy - 60, 1.8)
        save(med, 19, f'option-{n}', d)

@reg(21)
def q21(med):
    d = D(200, 200); S = lambda x, y: ((x - 1330) * 0.5, (y - 100) * 0.5)
    d.raw('<defs><pattern id="dots" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="0.9" fill="#333"/></pattern>'
          '<pattern id="xh" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0,0 L5,5 M5,0 L0,5" stroke="#333" stroke-width="0.8"/></pattern></defs>')
    x0, top = S(1468, 140); x1, bot = S(1595, 400); yb = S(0, 175)[1]; ws = S(0, 232)[1]; wb = S(0, 480)[1]
    wl, wr = S(1358, 0)[0], S(1710, 0)[0]
    for i, y in enumerate(range(int(ws) + 6, int(wb) + 1, 6)):
        off = 3 if i % 2 else 0
        if y < bot: d.line(wl + off, y, x0 - 1, y, 1.0, '6 3'); d.line(x1 + 1, y, wr, y, 1.0, '6 3')
        else: d.line(wl + off, y, wr, y, 1.0, '6 3')
    d.line(wl, ws, x0, ws, 1.4); d.line(x1, ws, wr, ws, 1.4)
    d.rect(x0, top, x1 - x0, yb - top, sw=1.6, fill='url(#xh)'); d.rect(x0, yb, x1 - x0, bot - yb, sw=1.6, fill='url(#dots)')
    d.raw(f'<rect x="{(x0+x1)/2-8}" y="{top+3}" width="16" height="{yb-top-6}" fill="white"/>')
    d.text((x0 + x1) / 2, yb - 4, it('B'), size=16)
    d.raw(f'<rect x="{(x0+x1)/2-9}" y="{(yb+bot)/2-14}" width="18" height="20" fill="white"/>'); d.text((x0 + x1) / 2, (yb + bot) / 2 + 2, it('A'), size=16)
    dx = x0 - 7
    d.line(dx, top - 8, dx, top, 1.2); d.arrowhead(dx, top, 90, 7); d.line(dx, yb + 8, dx, yb, 1.2); d.arrowhead(dx, yb, -90, 7)
    d.line(dx - 4, top, dx + 4, top, 1.0); d.line(dx - 4, yb, dx + 4, yb, 1.0)
    d.text(dx - 4, (top + yb) / 2 + 5, '1 cm', size=15, anchor='end')
    dim(d, dx, yb, bot, 1.2, 8); d.raw(f'<rect x="{dx-48}" y="{(yb+bot)/2-12}" width="44" height="18" fill="white"/>')
    d.text(dx - 4, (yb + bot) / 2 + 3, '9 cm', size=15, anchor='end')
    hx = x1 + 8; dim(d, hx, ws, bot, 1.2, 8)
    d.raw(f'<rect x="{hx+3}" y="{(ws+bot)/2-12}" width="14" height="18" fill="white"/>'); d.text(hx + 10, (ws + bot) / 2 + 3, it('h'), size=16)
    save(med, 21, 'diagram', d)

@reg(23)
def q23(med):
    d = D(230, 205); S = lambda x, y: ((x - 1290) * 0.5, (y - 770) * 0.5)
    L, M, Rr = S(1395, 0)[0], S(1497, 0)[0], S(1690, 0)[0]; T, C, B = S(0, 818)[1], S(0, 945)[1], S(0, 1130)[1]
    d.line(L, T, M, T, 1.6); d.line(L, B, M, B, 1.6); d.line(L, T, L, C - 5, 1.6); d.line(L, C + 5, L, B, 1.6)
    d.line(L - 11, C - 4, L + 11, C - 4, 1.8); d.line(L - 5, C + 4, L + 5, C + 4, 3.6)
    d.text(L - 14, C + 6, '12 V', size=15, anchor='end')
    res_lab(d, (M, T), (M, C), side=-1, lab='50 Ω', off=22, size=15, length=34)
    res_lab(d, (M, C), (M, B), side=-1, lab='70 Ω', off=22, size=15, length=40)
    d.resistor(M, T, Rr, T, n=6, amp=3, length=30); d.text((M + Rr) / 2, T - 9, '100 Ω', size=15)
    d.resistor(M, B, Rr, B, n=6, amp=3, length=30); d.text((M + Rr) / 2, B + 20, '20 Ω', size=15)
    d.line(Rr, T, Rr, B, 1.6)
    vx = S(1595, 0)[0]; d.line(M, C, vx - 9, C, 1.6); d.line(vx + 9, C, Rr, C, 1.6)
    d.circle(vx, C, 9, sw=1.4); d.text(vx, C + 4.5, it('V'), size=13)
    d.text(vx - 12, C - 5, '+', size=12); d.text(vx + 12, C - 5, '−', size=12)
    for p in ((M, T), (M, C), (M, B), (Rr, C)): d.dot(*p, 2.6)
    save(med, 23, 'diagram', d)

def plate24():
    P = {'S': (0, 0), 'T': (7, 0), 'P': (8, 3), 'Q': (2, 6), 'R': (0, 4)}
    return P, ['S', 'T', 'P', 'Q', 'R']

def draw_plate(d, pts, grid_fn, cid):
    poly = ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts)
    d.raw(f'<clipPath id="{cid}"><polygon points="{poly}"/></clipPath><g clip-path="url(#{cid})">')
    for a, b in grid_fn(): d.line(*a, *b, 0.9)
    d.raw('</g>'); d.poly(pts, w=1.7, close=True)

@reg(24)
def q24(med):
    d = D(420, 275); u = 17
    P, order = plate24(); X = (4, 0); Y = (6, 4); G = (4, 2.45)
    # figure (1): hung from X
    ox, oy = 25, 110
    f1 = lambda p: (ox + p[0] * u, oy + p[1] * u)
    def g1():
        for i in range(0, 9): yield f1((i, -1)), f1((i, 7))
        for j in range(0, 7): yield f1((-1, j)), f1((9, j))
    draw_plate(d, [f1(P[k]) for k in order], g1, 'p1')
    xs = f1(X); d.line(xs[0], 22, xs[0], xs[1], 1.4)
    d.line(xs[0] - 13, 22, xs[0] + 13, 22, 1.8)
    for i in range(6): d.line(xs[0] - 12 + i * 5, 22, xs[0] - 7 + i * 5, 16, 1.0)
    d.dot(*xs, 3.2); d.text(xs[0] + 5, xs[1] - 5, it('X'), size=16, anchor='start')
    d.line(xs[0], f1((4, 5))[1], xs[0], oy + 6.9 * u, 1.1, '4 3')
    offs = {'S': (-6, 0, 'end'), 'T': (5, -4, 'start'), 'P': (6, 6, 'start'), 'Q': (0, 18, 'middle'), 'R': (-6, 8, 'end')}
    for k in order:
        x, y = f1(P[k]); a, b, an = offs[k]; d.text(x + a, y + b, it(k), size=16, anchor=an)
    ntext(d, xs[0] + 10, 265, W('fig1', med), med, size=16)
    # figure (2): hung from Y, rotated so that G hangs straight below Y
    vx, vy = G[0] - Y[0], G[1] - Y[1]; ang = math.atan2(vy, vx); rot = math.pi / 2 - ang
    c, s_ = math.cos(rot), math.sin(rot); yx, yy = 330, 110
    f2 = lambda p: (yx + ((p[0] - Y[0]) * c - (p[1] - Y[1]) * s_) * u, yy + ((p[0] - Y[0]) * s_ + (p[1] - Y[1]) * c) * u)
    def g2():
        for i in range(-2, 11): yield f2((i, -3)), f2((i, 9))
        for j in range(-3, 10): yield f2((-3, j)), f2((11, j))
    pts2 = [f2(P[k]) for k in order]
    draw_plate(d, pts2, g2, 'p2')
    d.line(yx, 22, yx, yy, 1.4); d.line(yx - 13, 22, yx + 13, 22, 1.8)
    for i in range(6): d.line(yx - 12 + i * 5, 22, yx - 7 + i * 5, 16, 1.0)
    low = max(p[1] for p in pts2)
    d.line(yx, yy, yx, low + 14, 1.1, '4 3')
    d.dot(yx, yy, 3.2); d.text(yx + 6, yy - 2, it('Y'), size=16, anchor='start')
    gy = yy + math.hypot(vx, vy) * u; sp = 1.1 * u
    for i, k in enumerate('ABCDE'):
        py = gy + (i - 1) * sp; d.dot(yx, py, 3.0)
        d.raw(f'<rect x="{yx-15}" y="{py-8}" width="11" height="15" fill="white"/>'); d.text(yx - 5, py + 6, it(k), size=15, anchor='end')
    cx = sum(p[0] for p in pts2) / 5; cy = sum(p[1] for p in pts2) / 5
    for k, (x, y) in zip(order, pts2):
        nx, ny = x - cx, y - cy; L = math.hypot(nx, ny)
        d.text(x + nx / L * 12, y + ny / L * 12 + 6, it(k), size=16)
    ntext(d, yx, 265, W('fig2', med), med, size=16)
    save(med, 24, 'diagram', d)

def hatch_v(d, x, y1, y2, side, step=6, h=8):
    for yy in range(int(y1), int(y2), step): d.line(x, yy + step, x + h * side, yy, 0.9)

@reg(30)
def q30(med):
    d = D(300, 275); L, Rr, top, bot, rr = 128, 271, 20, 252, 14
    d.raw(f'<path d="M{L},{top} V{bot-rr} Q{L},{bot} {L+rr},{bot} H{Rr-rr} Q{Rr},{bot} {Rr},{bot-rr} V{top}" fill="none" stroke="#111" stroke-width="2"/>')
    hatch_v(d, L, top + 6, bot - 4, -1); hatch_v(d, Rr, top + 6, bot - 4, 1)
    for xx in range(L - 6, Rr + 8, 6): d.line(xx, bot + 9, xx + 8, bot, 0.9)
    d.rect(L + 1, 53, Rr - L - 2, 10, sw=1.4, fill='#aaa'); d.rect(194, 6, 10, 47, sw=1.4, fill='#aaa')
    d.raw('<rect x="195" y="50" width="8" height="6" fill="#aaa"/>')
    cx = 182; d.line(65, 167, cx - 2, 167, 1.6); d.line(cx - 2, 167, cx - 2, 174, 1.4)
    d.arrowhead(150, 167, 0, 9); d.text(152, 155, '1 A', size=16)
    for i in range(5): d.raw(f'<ellipse cx="{cx}" cy="{178 + i * 7}" rx="10" ry="5" fill="none" stroke="#111" stroke-width="1.3"/>')
    d.line(cx + 1, 206, cx + 1, 213, 1.4); d.line(65, 213, cx + 1, 213, 1.6)
    d.text(cx + 14, 197, '100 Ω', size=16, anchor='start')
    save(med, 30, 'diagram', d)

def switch(d, x1, x2, y):
    d.dot(x1, y, 2.2); d.dot(x2, y, 2.2); d.line(x1, y, x2 - 2, y - 9, 1.5)

@reg(31)
def q31(med):
    d = D(325, 240); S = lambda x, y: ((x - 120) * 0.35, (y - 240) * 0.35)
    Ax, Ay = S(190, 510); Bx = S(980, 0)[0]; Ty = S(0, 330)[1]; cx = S(540, 0)[0]
    d.line(Ax, Ty, cx - 3, Ty, 1.6); d.line(cx + 3, Ty, Bx, Ty, 1.6); d.line(Bx, Ty, Bx, Ay, 1.6); d.line(Ax, Ty, Ax, Ay, 1.6)
    d.line(cx - 3, Ty - 12, cx - 3, Ty + 12, 1.8); d.line(cx + 3, Ty - 6, cx + 3, Ty + 6, 3.6)
    d.text(cx + 4, Ty - 12, it('E') + sub('o'), size=15, anchor='start')
    d.line(Ax, Ay, Bx, Ay, 1.6); d.dot(Ax, Ay, 2.8); d.dot(Bx, Ay, 2.8)
    d.text(Ax - 4, Ay + 6, it('A'), size=16, anchor='end'); d.text(Bx + 4, Ay + 6, it('B'), size=16, anchor='start')
    lx = S(675, 0)[0]; ly = S(0, 490)[1]; harrow2(d, Ax + 2, lx, ly, 'l', size=15)
    my = S(0, 655)[1]; by = S(0, 830)[1]; nx = S(437, 0)[0]; ex = S(302, 0)[0]
    d.line(Ax, Ay, Ax, by, 1.6); d.line(Ax, my, ex - 3, my, 1.6); d.line(ex + 3, my, nx, my, 1.6)
    d.line(ex - 3, my - 11, ex - 3, my + 11, 1.8); d.line(ex + 3, my - 6, ex + 3, my + 6, 3.6)
    d.text(ex + 2, my - 15, it('E') + ', ' + it('r'), size=15)
    d.dot(nx, my, 2.6); d.line(nx, my, nx, by, 1.6)
    d.resistor(Ax, by, S(330, 0)[0], by, n=6, amp=3, length=24); switch(d, S(330, 0)[0], S(405, 0)[0], by); d.line(S(405, 0)[0], by, nx, by, 1.6)
    d.text(S(260, 0)[0], by + 18, it('R') + ' = 10 Ω', size=15); d.text(S(405, 0)[0], by + 18, it('K'), size=15)
    gx = S(570, 0)[0]; d.line(nx, my, gx - 8, my, 1.6); d.circle(gx, my, 8, sw=1.4); d.text(gx, my + 4.5, 'G', size=12)
    jx = S(690, 0)[0]
    d.raw(f'<path d="M{gx+8},{my} Q{jx+4},{my-6} {jx},{Ay+10}" fill="none" stroke="#111" stroke-width="1.5"/>'); d.arrowhead(jx - 0.5, Ay + 2, -95, 8)
    sx = S(495, 0)[0]; sy = S(0, 822)[1]; rx = S(686, 0)[0]
    d.line(sx, my, sx, sy, 1.5); d.resistor(sx, sy, S(600, 0)[0], sy, n=5, amp=3, length=18); switch(d, S(600, 0)[0], S(660, 0)[0], sy)
    d.line(S(660, 0)[0], sy, rx, sy, 1.5); qb = lambda t, a, b, c: (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * c
    ts = [i / 400 for i in range(401)]; tt = min(ts, key=lambda t: abs(qb(t, gx + 8, jx + 4, jx) - rx) + (0 if qb(t, my, my - 6, Ay + 10) < my - 5 else 99))
    d.line(rx, sy, rx, qb(tt, my, my - 6, Ay + 10), 1.5)
    save(med, 31, 'diagram', d)

def cap(d, x, y, lab, gap=6, h=24):
    d.line(x - gap / 2, y - h / 2, x - gap / 2, y + h / 2, 1.8); d.line(x + gap / 2, y - h / 2, x + gap / 2, y + h / 2, 1.8)
    d.text(x - 7, y - h / 2 + 8, it(lab), size=16, anchor='end')

@reg(32)
def q32(med):
    d = D(190, 232); S = lambda x, y: ((x - 370) * 0.35, (y - 1240) * 0.35)
    l, n1, b1, b2, n2, r = [S(x, 0)[0] for x in (400, 555, 598, 780, 820, 865)]
    ty, my, py, qy, by = [S(0, y)[1] for y in (1310, 1520, 1430, 1590, 1795)]
    cs = S(487, 0)[0]; cp = S(690, 0)[0]; bx = S(620, 0)[0]
    d.line(l, my, cs - 3, my, 1.6); d.line(cs + 3, my, b1, my, 1.6); cap(d, cs, my, 'C')
    d.line(b1, py, b1, qy, 1.6); d.line(b2, py, b2, qy, 1.6)
    for y in (py, qy): d.line(b1, y, cp - 3, y, 1.6); d.line(cp + 3, y, b2, y, 1.6); cap(d, cp, y, 'C')
    d.line(b2, my, r, my, 1.6); d.line(l, my, l, by, 1.6); d.line(r, my, r, by, 1.6)
    d.line(l, by, bx - 3, by, 1.6); d.line(bx + 3, by, r, by, 1.6)
    d.line(bx - 3, by - 12, bx - 3, by + 12, 1.8); d.line(bx + 3, by - 6, bx + 3, by + 6, 3.6); d.text(bx + 4, by + 28, it('V'), size=16)
    kx = S(680, 0)[0]; d.line(n1, my, n1, ty, 1.6); d.line(n1, ty, kx - 4, ty, 1.6); d.line(kx - 4, ty, kx + 8, ty - 6, 1.5)
    d.line(kx + 10, ty, n2, ty, 1.6); d.line(n2, ty, n2, my, 1.6); d.text(kx + 2, ty - 10, it('K'), size=16)
    d.dot(n1, my, 2.6); d.dot(n2, my, 2.6)
    save(med, 32, 'diagram', d)

def wire_out(d, x, y, r=13):
    d.circle(x, y, r, sw=1.5); d.dot(x, y, 5)

@reg(33)
def q33(med):
    d = D(250, 240); cx, cy, h = 125, 118, 85
    A, B, C, Dd = (cx, cy - h), (cx + h, cy), (cx, cy + h), (cx - h, cy)
    d.poly([A, B, C, Dd], w=1.6, close=True)
    d.line(*A, *C, 1.0, '4 3'); d.line(*Dd, *B, 1.0, '4 3')
    for p in (A, B, C): wire_out(d, *p)
    d.text(A[0], A[1] - 17, it('A'), size=16); d.text(A[0] + 16, A[1] + 2, it('I'), size=16, anchor='start')
    d.text(B[0] + 17, B[1] + 6, it('B'), size=16, anchor='start'); d.text(B[0] + 4, B[1] + 32, it('I'), size=16)
    d.text(C[0], C[1] + 32, it('C'), size=16); d.text(C[0] + 16, C[1] + 12, it('I'), size=16, anchor='start')
    d.text(Dd[0] - 6, Dd[1] + 6, it('D'), size=16, anchor='end')
    x0, y0 = Dd; L = 30; q = L / math.sqrt(2)
    for (dx, dy, lab, lx, ly) in ((0, -L, 'e', -1, -6), (0, L, 'a', -1, 20), (q, -q, 'd', 0, -6), (L, 0, 'c', 2, -6), (q, q, 'b', 6, 6)):
        d.arrow(x0, y0, x0 + dx, y0 + dy, 1.5, 9); d.text(x0 + dx + lx, y0 + dy + ly, it(lab), size=15)
    for (u, v) in ((A, B), (B, C), (C, Dd), (Dd, A)):
        mx, my = (u[0] + v[0]) / 2, (u[1] + v[1]) / 2; nx, ny = mx - cx, my - cy; n = math.hypot(nx, ny)
        d.text(mx + nx / n * 13 + (8 if u == Dd else 0), my + ny / n * 13 + 6, it('x'), size=15)
    save(med, 33, 'diagram', d)

@reg(34)
def q34(med):
    d = D(220, 215); x0, x1 = 12, 190
    for i in range(11):
        y = 15 + i * 18
        if i % 2 == 0:
            d.line(x0, y, x1, y, 1.5)
            if i < 10: d.arrowhead(110, y, 0, 9)
        else:
            d.line(x0, y, x1, y, 1.2, '5 4')
            d.raw(f'<polyline points="{150},{y-4} {157},{y} {150},{y+4}" fill="none" stroke="#111" stroke-width="1.3"/>')
    d.text(x1 + 6, 21, it('B'), size=16, anchor='start'); d.text(x1 + 6, 75, it('E'), size=16, anchor='start')
    px, py = 60, 114; d.raw(f'<circle cx="{px}" cy="{py}" r="8" fill="white" stroke="#111" stroke-width="1.4"/>')
    d.line(px - 5.6, py - 5.6, px + 5.6, py + 5.6, 1.3); d.line(px - 5.6, py + 5.6, px + 5.6, py - 5.6, 1.3)
    d.raw(f'<rect x="{px-34}" y="{py-8}" width="24" height="16" fill="white"/>'); d.text(px - 9, py + 6, '+' + it('q'), size=15, anchor='end')
    d.raw(f'<rect x="{px-5}" y="{py-26}" width="10" height="14" fill="white"/>'); d.text(px, py - 13, it('v'), size=15)
    save(med, 34, 'diagram', d)

@reg(35)
def q35(med):
    d = D(240, 210); cx, cy, R = 165, 130, 70
    d.circle(cx, cy, R, sw=1.6, fill='none')
    a = math.radians(120); px, py = cx + R * math.cos(a), cy - R * math.sin(a)
    d.line(5, py, px, py, 1.6); d.arrowhead(60, py, 0, 10)
    ux, uy = math.cos(a), -math.sin(a)
    d.line(px + ux * 55, py + uy * 55, cx, cy, 1.1, '4 3')
    r = 26; e = (px + r * math.cos(math.radians(120)), py - r * math.sin(math.radians(120)))
    d.raw(f'<path d="M{px - r},{py} A{r},{r} 0 0 1 {e[0]:.1f},{e[1]:.1f}" fill="none" stroke="#111" stroke-width="1.2"/>')
    d.text(px - 30, py - 6, '60°', size=13)
    d.text(cx + 12, cy + 45, it('n') + ' = √3', size=16)
    save(med, 35, 'diagram', d)

def pluses(d, x1, y1, x2, y2, side, step=10, r=3.4, off=7):
    L = math.hypot(x2 - x1, y2 - y1); ux, uy = (x2 - x1) / L, (y2 - y1) / L; nx, ny = -uy * side, ux * side
    for i in range(int(L // step) + 1):
        cx, cy = x1 + ux * i * step + nx * off, y1 + uy * i * step + ny * off
        d.line(cx - r, cy, cx + r, cy, 1.0); d.line(cx, cy - r, cx, cy + r, 1.0)

@reg(36)
def q36(med):
    d = D(260, 250); A, B = (45, 190), (215, 190); C = (130, 190 - 170 * math.sqrt(3) / 2)
    def trim(p, q, a, b):
        L = math.hypot(q[0] - p[0], q[1] - p[1]); u = ((q[0] - p[0]) / L, (q[1] - p[1]) / L)
        return (p[0] + u[0] * a, p[1] + u[1] * a), (q[0] - u[0] * b, q[1] - u[1] * b)
    for (p, q) in ((A, C), (C, B)):
        p1, q1 = trim(p, q, 0, 0); pluses(d, *p1, *q1, 1)
        p2, q2 = trim(p, q, 24, 24); pluses(d, *p2, *q2, -1)
    crosses(d, A[0] + 8, A[1], B[0] - 8, B[1], 1, step=13, off=9); crosses(d, A[0] + 12, A[1], B[0] - 12, B[1], -1, step=13, off=9)
    d.poly([A, B, C], w=3.2, close=True)
    d.text(A[0] - 6, A[1] + 12, it('A'), size=17, anchor='end'); d.text(B[0] + 6, B[1] + 12, it('B'), size=17, anchor='start')
    d.text(C[0], C[1] - 8, it('C'), size=17)
    d.text(A[0] - 10, A[1] + 40, '100 °C', size=16); d.text(B[0] + 8, B[1] + 40, '0 °C', size=16)
    save(med, 36, 'diagram', d)

@reg(39)
def q39(med):
    d = D(330, 130); oy = 30
    d.circle(22, oy, 10, sw=1.6); d.arrow(32, oy, 105, oy, 1.6, 10); d.line(107, oy, 320, oy, 1.2, '6 4')
    d.text(70, oy - 10, '0.1' + it('u'), size=16); d.text(24, oy + 30, it('O'), size=16)
    d.raw('<circle cx="250" cy="88" r="16" fill="#444" stroke="#111" stroke-width="1"/>'); d.text(262, 122, it('S'), size=16, anchor='start')
    save(med, 39, 'diagram', d)

@reg(40)
def q40(med):
    d = D(410, 235); S = lambda x, y: ((x - 230) * 0.27, (y - 1040) * 0.27)
    Lp, Rp = S(250, 1460), S(1690, 1460); lx, rx = S(622, 0)[0], S(1312, 0)[0]
    ty, my, by = S(0, 1245)[1], S(0, 1460)[1], S(0, 1680)[1]
    lab = lambda x, y, anchor='middle': d.text(x, y, '1 Ω', size=13, anchor=anchor)
    def res(a, b, lx_=None, ly_=None, anchor='middle'):
        d.resistor(*a, *b, n=6, amp=4, length=26)
        if lx_ is not None: lab(lx_, ly_, anchor)
    res(Lp, (lx, ty), Lp[0] + 30, ty + 35); res(Lp, (lx, by), Lp[0] + 30, by - 18)
    res(Rp, (rx, ty), Rp[0] - 30, ty + 35); res(Rp, (rx, by), Rp[0] - 30, by - 18)
    res((lx, ty), (lx, my), lx + 4, (ty + my) / 2 + 5, 'start'); res((lx, my), (lx, by), lx + 4, (my + by) / 2 + 5, 'start')
    res((rx, ty), (rx, my), rx - 4, (ty + my) / 2 + 5, 'end'); res((rx, my), (rx, by), rx - 4, (my + by) / 2 + 5, 'end')
    j1, j2 = S(725, 0)[0], S(1210, 0)[0]; up, dn = S(0, 1140)[1] - ty, S(0, 1350)[1] - ty
    for yy, sgn in ((ty, 1), (by, -1)):
        d.line(lx, yy, j1, yy, 1.6); d.line(j2, yy, rx, yy, 1.6)
        for o in (up * sgn, 0, dn * sgn):
            a, b = S(850, 0)[0], S(1080, 0)[0]
            if o: d.poly([(j1, yy), (a, yy + o)], w=1.6); d.poly([(b, yy + o), (j2, yy)], w=1.6)
            res((a, yy + o) if o else (j1, yy), (b, yy + o) if o else (j2, yy))
            lab((a + b) / 2, yy + o - 9 if sgn > 0 else yy + o + 19)
    Ax, Bx = S(910, 0)[0], S(1025, 0)[0]
    d.line(Lp[0], Lp[1], S(700, 0)[0], my, 1.6); res((S(700, 0)[0], my), (Ax, my), (S(700, 0)[0] + Ax) / 2, my - 10)
    d.line(S(1235, 0)[0], my, Rp[0], Rp[1], 1.6); res((Bx, my), (S(1235, 0)[0], my), (S(1235, 0)[0] + Bx) / 2, my - 10)
    d.dot(Ax, my, 3); d.dot(Bx, my, 3)
    d.text(Ax, my + 22, it('A'), size=16, bold=True); d.text(Bx, my + 22, it('B'), size=16, bold=True)
    save(med, 40, 'diagram', d)

@reg(43)
def q43(med):
    d = D(500, 215); S = lambda x, y: ((x - 300) * 0.3 + 120, (y - 830) * 0.3 + 12)
    cx, cy = S(1040, 1050); r = 120 * 0.3
    d.circle(cx, cy, r, sw=3.2, fill='none')
    Ax, Ay = cx - r, cy; tb = math.radians(115); Bx, By = cx + r * math.cos(tb), cy - r * math.sin(tb)
    d.dot(Ax, Ay, 3.4); d.text(Ax - 4, Ay + 18, it('A'), size=16, anchor='end'); d.text(Bx - 9, By - 4, it('B'), size=16, anchor='end')
    d.line(cx, cy, Ax, Ay, 1.0, '3 3'); d.line(cx, cy, Bx, By, 1.0, '3 3'); d.text(cx - 11, cy - 6, it('θ'), size=14)
    L = S(345, 0)[0]; bot = S(0, 1415)[1]; Rx = S(1380, 0)[0]; top = S(0, 860)[1]; cell = S(632, 0)[0]
    d.line(L, Ay, Ax, Ay, 1.6); d.line(L, Ay, L, S(0, 1180)[1], 1.6); d.meter(L, S(0, 1225)[1], it('A'), r=13)
    d.line(L, S(0, 1270)[1], L, bot, 1.6); d.line(L, bot, cell - 3, bot, 1.6)
    d.line(cell - 3, bot - 12, cell - 3, bot + 12, 1.8); d.line(cell + 3, bot - 6, cell + 3, bot + 6, 3.6)
    d.text(cell + 8, bot + 20, it('E') + ', ' + it('r') + ' = 0', size=15, anchor='start')
    rc = 16
    d.raw(f'<path d="M{cell+3},{bot} H{Rx-rc} Q{Rx},{bot} {Rx},{bot-rc} V{top+rc} Q{Rx},{top} {Rx-rc},{top} H{Bx+4} V{By-10}" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.arrowhead(Bx + 4, By - 1, 90, 9)
    lx, ly = S(620, 0)[0], S(0, 990)[1]; d.line(lx, ly, Ax - 4, ly, 1.3)
    d.raw(f'<polyline points="{Ax-11},{ly-4} {Ax-4},{ly} {Ax-11},{ly+4}" fill="none" stroke="#111" stroke-width="1.3"/>')
    ntext(d, lx - 6, ly + 5, W('ring', med), med, size=15, anchor='end')
    save(med, 43, 'diagram', d)
    ox, oy, w, h = 40, 150, 160, 130
    for n in range(1, 6):
        d = D(235, 180); gaxes(d, ox, oy, w, h, it('I'), it('θ'))
        m = ox + 70
        if n == 1: curve(d, lambda x: oy - 12 - 100 * ((x - m) / 60) ** 2, ox + 10, ox + 130)
        if n == 2: curve(d, lambda x: oy - 100 * ((x - m) / 60) ** 2, ox + 10, ox + 130)
        if n == 3: curve(d, lambda x: oy - 105 + 100 * ((x - m) / 60) ** 2, ox + 10, ox + 130)
        if n == 4: curve(d, lambda x: oy - 8 - 50 * (1 - math.exp(-(x - ox - 10) / 18)) - 45 * max(0, (x - ox - 75) / 55) ** 2.2 - 0.22 * (x - ox - 10), ox + 10, ox + 130)
        if n == 5: d.line(ox + 6, oy - 75, ox + 130, oy - 75, 1.8)
        save(med, 43, f'option-{n}', d)

def up_arrow(d, x, y1, y2):
    d.line(x, y1, x, y2, 1.1); d.raw(f'<polyline points="{x-4},{y2+7} {x},{y2} {x+4},{y2+7}" fill="none" stroke="#111" stroke-width="1.1"/>')

@reg(44)
def q44(med):
    d = D(340, 215); S = lambda x, y: ((x - 330) * 0.3 + 10, (y - 900) * 0.3 + 10)
    Lc, Tc, Rc, Bc = S(345, 1140), S(705, 975), S(1335, 1195), S(975, 1360)
    d.raw(f'<polygon points="{Lc[0]},{Lc[1]} {Tc[0]},{Tc[1]} {Rc[0]},{Rc[1]} {Bc[0]},{Bc[1]}" fill="white" stroke="#111" stroke-width="1.6"/>')
    d.raw(f'<polyline points="{Lc[0]},{Lc[1]+1.5} {Bc[0]},{Bc[1]+1.5} {Rc[0]},{Rc[1]+1.5}" fill="none" stroke="#111" stroke-width="3"/>')
    P, Q = S(635, 1235), S(985, 1075)
    for (x, yb, yt) in ((495, 1170, 1045), (612, 1112, 990), (712, 1050, 920), (688, 1222, 1115), (808, 1185, 1060), (875, 1300, 1175), (990, 1245, 1120), (1092, 1180, 1060), (912, 1110, 1015)):
        a, b = S(x, yb), S(x, yt); up_arrow(d, a[0], a[1], b[1])
    d.line(*P, *Q, 3.4); d.raw(f'<line x1="{P[0]}" y1="{P[1]}" x2="{Q[0]}" y2="{Q[1]}" stroke="#999" stroke-width="1.6"/>')
    a1, a2 = S(592, 1212), S(912, 1062); mx, my = (a1[0] + a2[0]) / 2, (a1[1] + a2[1]) / 2
    ux, uy = a2[0] - a1[0], a2[1] - a1[1]; Lg = math.hypot(ux, uy); ux, uy = ux / Lg, uy / Lg
    d.line(a1[0] + ux * 8, a1[1] + uy * 8, mx - ux * 7, my - uy * 7, 1.3); d.line(mx + ux * 7, my + uy * 7, a2[0] - ux * 8, a2[1] - uy * 8, 1.3)
    ang = math.degrees(math.atan2(uy, ux)); d.arrowhead(*a2, ang, 9); d.arrowhead(*a1, ang + 180, 9); d.text(mx, my + 5, it('l'), size=15)
    d.text(P[0] - 3, P[1] + 15, it('P'), size=16, anchor='end'); d.text(Q[0] + 2, Q[1] - 6, it('Q'), size=16, anchor='start')
    p1, p2, p3 = S(570, 1400), S(455, 1480), S(365, 1540)
    d.raw(f'<path d="M{P[0]},{P[1]} Q{p1[0]},{p1[1]} {p2[0]},{p2[1]}" fill="none" stroke="#111" stroke-width="1.5"/>'); d.line(*p2, *p3, 1.3, '4 3')
    d.text(p2[0] + 8, p2[1] + 12, it('I'), size=16)
    q1, q2, q3 = S(1040, 985), S(1230, 965), S(1395, 945)
    d.raw(f'<path d="M{Q[0]},{Q[1]} Q{q1[0]},{q1[1]} {q2[0]},{q2[1]}" fill="none" stroke="#111" stroke-width="1.5"/>'); d.line(*q2, *q3, 1.3, '4 3')
    d.text(q2[0] + 10, q2[1] + 18, it('I'), size=16)
    for C, (x0, _) in ((Bc, S(650, 0)), (Rc, S(1065, 0))):
        d.line(x0, C[1], C[0], C[1], 1.0, '4 3')
        th = math.atan2(Tc[1] - Rc[1], Tc[0] - Rc[0]); rr = 28
        d.raw(f'<path d="M{C[0]-rr},{C[1]} A{rr},{rr} 0 0 1 {C[0]+rr*math.cos(th):.1f},{C[1]+rr*math.sin(th):.1f}" fill="none" stroke="#111" stroke-width="1.1"/>')
        d.text(C[0] - rr - 7, C[1] - 3, it('θ'), size=14)
    d.text(S(660, 0)[0], S(0, 945)[1], it('B'), size=16); d.text(S(1030, 0)[0], S(0, 1215)[1], it('B'), size=16)
    save(med, 44, 'diagram', d)

@reg(45)
def q45(med):
    d = D(180, 180); cx, cy = 85, 90
    d.raw(f'<circle cx="{cx}" cy="{cy}" r="78" fill="#aaa" stroke="#111" stroke-width="1.6"/>'); d.circle(cx, cy, 39, sw=1.5)
    d.dot(cx, cy, 2.2); d.text(cx - 3, cy + 4, '+' + it('q'), size=14, anchor='end')
    a = math.radians(50); d.arrow(cx, cy, cx + 39 * math.cos(a), cy - 39 * math.sin(a), 1.3, 8); d.text(cx + 2, cy - 18, it('R'), size=14, anchor='end')
    a = math.radians(-45); e = (cx + 78 * math.cos(a), cy - 78 * math.sin(a)); d.arrow(cx, cy, *e, 1.3, 9)
    d.raw(f'<rect x="{cx+43}" y="{cy+11}" width="27" height="18" fill="white"/>'); d.text(cx + 56, cy + 26, '2' + it('R'), size=14)
    d.text(cx + 62, cy - 55, '+' + it('q'), size=14, anchor='start')
    save(med, 45, 'diagram', d)
    ox, oy = 35, 150; xR, x2 = ox + 45, ox + 90; end = ox + 150
    for n in range(1, 6):
        d = D(225, 190); gaxes(d, ox, oy, 170, 135, it('E'), it('r'))
        d.text(xR, oy + 22, it('R'), size=16); d.text(x2, oy + 22, '2' + it('R'), size=16)
        d.line(xR, oy, x2, oy, 3.0)
        top = {1: (120, 55, 55), 2: (120, 60, 22), 3: (125, 0, 55), 4: (120, 40, 10), 5: (None, 125, 60)}[n]
        y0, yR, y2v = top
        if n == 5: d.line(ox, oy, xR, oy - yR, 1.8)
        elif n == 3: curve(d, lambda x: oy - y0 * math.exp(-(x - ox - 3) / 11), ox + 3, xR - 5)
        else:
            k = (y0 / yR) ** 0.5
            curve(d, lambda x: oy - y0 / (1 + (k - 1) * (x - ox - 6) / (xR - ox - 6)) ** 2, ox + 6, xR)
        d.line(xR, oy, xR, oy - yR, 1.0, '3 3'); d.line(x2, oy, x2, oy - y2v, 1.0, '3 3')
        curve(d, lambda x: oy - y2v * (x2 - ox) ** 2 / (x - ox) ** 2 * (1 if n != 2 and n != 4 else ((x2 - ox) / (x - ox)) ** -1), x2, end)
        save(med, 45, f'option-{n}', d)

@reg(46)
def q46(med):
    d = D(230, 165); L, M, Rr, T, B = 60, 160, 210, 10, 155; cy = 72
    d.poly([(M, T), (L, T), (L, cy - 5)], w=1.6); d.poly([(L, cy + 5), (L, B), (Rr, B), (Rr, T), (M, T)], w=1.6)
    d.line(L - 12, cy - 4, L + 12, cy - 4, 1.8); d.line(L - 5, cy + 4, L + 5, cy + 4, 3.6)
    d.text(L - 16, cy - 2, '12 V', size=15, anchor='end'); d.text(L - 16, cy + 18, '2 Ω', size=15, anchor='end')
    d.line(M, T, M, B, 1.6)
    for x, lab in ((M, 'X'), (Rr, 'Y')):
        d.rect(x - 16, 60, 32, 34, sw=1.5, fill='white'); d.text(x, 83, it(lab), size=16)
    save(med, 46, 'diagram', d)

def stand(d, x, y, h=60, w=12):
    d.raw(f'<clipPath id="st{int(x)}"><rect x="{x-w/2}" y="{y}" width="{w}" height="{h}"/></clipPath><g clip-path="url(#st{int(x)})">')
    for k in range(-2, int(h / 6) + 3): d.line(x - w / 2, y + k * 6 + w, x + w / 2, y + k * 6, 0.9)
    d.raw('</g>'); d.rect(x - w / 2, y, w, h, sw=1.4)

@reg(47)
def q47(med):
    d = D(250, 205); c1, r1 = (70, 86), 58; c2, r2 = (c1[0] + r1 + 29 + 29, 99), 29
    stand(d, c1[0], c1[1] + r1, 55); stand(d, c2[0], c2[1] + r2, 45)
    d.circle(*c1, r1, sw=1.6); d.circle(*c2, r2, sw=1.4)
    a = math.radians(45); d.arrow(c1[0] - 12, c1[1] + 12, c1[0] + r1 * math.cos(a), c1[1] - r1 * math.sin(a), 1.3, 9)
    d.text(c1[0] + 22, c1[1] + 8, '2' + it('r'), size=15)
    d.arrow(c2[0] - 5, c2[1] + 5, c2[0] + r2 * math.cos(a), c2[1] - r2 * math.sin(a), 1.2, 8); d.text(c2[0] + 10, c2[1] + 6, it('r'), size=15)
    gy = c2[1]; d.arrow(c1[0] + r1 + 10, gy, c1[0] + r1 + 1, gy, 1.2, 7); d.arrow(c2[0] - r2 - 10, gy, c2[0] - r2 - 1, gy, 1.2, 7)
    d.line(c1[0] + r1 + 9, gy, c2[0] - r2 - 9, gy, 1.2); d.text((c1[0] + r1 + c2[0] - r2) / 2, gy + 20, it('r'), size=15)
    d.text(c1[0], c1[1] - r1 - 6, '+3' + it('Q'), size=15)
    save(med, 47, 'diagram', d)

@reg(49)
def q49(med):
    d = D(250, 195); nl, nr, nt, nb = 75, 107, 8, 55; bl, br, by = 30, 152, 160
    pts = [(nl, nt), (nl, nb), (bl, by), (br, by), (nr, nb), (nr, nt)]
    d.raw(f'<clipPath id="fl"><polygon points="{" ".join(f"{x},{y}" for x, y in pts)}"/></clipPath><g clip-path="url(#fl)">')
    for i, y in enumerate(range(nt + 12, by, 5)): d.line(0, y, 250, y, 0.8, '5 3' if i % 2 else '6 2')
    d.raw('</g>'); d.poly(pts, w=1.6); d.line(nl, nt + 10, nr, nt + 10, 0.9)
    dim(d, 175, nt + 10, by, 1.2, 9); d.text(180, (nt + by) / 2 + 12, '0.25 m', size=15, anchor='start')
    y = by + 12; d.line(bl + 8, y, br - 8, y, 1.2); d.arrowhead(bl, y, 180, 9); d.arrowhead(br, y, 0, 9); d.text((bl + br) / 2, y + 20, '0.20 m', size=15)
    save(med, 49, 'diagram', d)

@reg(50)
def q50(med):
    d = D(270, 150)
    for i in range(8):
        for j in range(7):
            x, y = 100 + i * 20, 12 + j * 20; d.line(x - 3.2, y - 3.2, x + 3.2, y + 3.2, 1.0); d.line(x - 3.2, y + 3.2, x + 3.2, y - 3.2, 1.0)
    d.raw('<rect x="174" y="20" width="16" height="18" fill="white"/>'); d.text(182, 36, it('B'), size=16)
    ty = 72; d.raw(f'<polygon points="20,{ty-28} 20,{ty+28} {20+28*math.sqrt(3)*1.0:.1f},{ty}" fill="white" stroke="#111" stroke-width="1.8"/>')
    d.arrow(20 + 48.5, ty, 132, ty, 1.6, 10); d.raw(f'<rect x="96" y="{ty-24}" width="12" height="14" fill="white"/>'); d.text(102, ty - 11, it('v'), size=15)
    save(med, 50, 'diagram', d)
    ox, oy = 35, 110
    for n in range(1, 6):
        neg = n in (4, 5); d = D(240, 185 if neg else 150)
        gaxes(d, ox, oy, 180, 95, it('I'), '' if neg else it('t'), zeros=False); d.text(ox - 6, oy + 5, '0', size=16, anchor='end')
        if neg: d.text(ox + 186, oy - 6, it('t'), size=19, anchor='start')
        if n == 1: d.poly([(ox, oy), (ox + 45, oy - 50), (ox + 120, oy - 50), (ox + 165 - 10, oy)], w=1.8)
        if n == 2: d.poly([(ox, oy - 30), (ox + 45, oy - 30), (ox + 45, oy - 55), (ox + 120, oy - 55), (ox + 120, oy - 32), (ox + 160, oy - 32), (ox + 160, oy)], w=1.8)
        if n == 3: d.poly([(ox, oy), (ox + 45, oy - 55), (ox + 45, oy), (ox + 125, oy), (ox + 165, oy - 55), (ox + 165, oy)], w=1.8)
        if n == 4: d.poly([(ox, oy - 55), (ox + 45, oy - 55), (ox + 45, oy), (ox + 120, oy), (ox + 120, oy + 55), (ox + 165, oy + 55), (ox + 165, oy)], w=1.8); d.line(ox, oy - 55, ox, oy, 1.8)
        if n == 5: d.poly([(ox, oy), (ox + 45, oy - 55), (ox + 45, oy), (ox + 125, oy), (ox + 165, oy + 55), (ox + 165, oy)], w=1.8)
        save(med, 50, f'option-{n}', d)

if __name__ == '__main__':
    qs = [int(a) for a in sys.argv[2:]] or sorted(R)
    for q in qs: R[q](sys.argv[1])
