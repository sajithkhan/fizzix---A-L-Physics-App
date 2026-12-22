"""Generator for the 2020 (2021 exam) Paper I pictures, read by hand (ADR-0039).

The questions are in content/papers/2020.json; each function here draws one question's
diagram and picture options, measured against the scan, under ../2020/<medium>/qNN/.
Run:  python3 -I tools/draw_2020.py ta 2 4
"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from svglib import *
from shape import outline_native
from draw_2026 import ntext, FAM, spring, ground
from draw_2025 import gaxes, curve, dim, crosses, charge
from draw_2024 import and_gate, or_gate, hatch_ground
from draw_2022 import res_lab, mid_head
from draw_2021 import hatch_v

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '2020')
R = {}
WORDS = {
    'figa': {'ta': 'உரு (a)', 'si': '(a) රූපය'},
    'figb': {'ta': 'உரு (b)', 'si': '(b) රූපය'},
    'screen': {'ta': 'திரை', 'si': 'තිරය'},
    'disp': {'ta': 'இடப்பெயர்ச்சி', 'si': 'විස්ථාපනය'},
    'water': {'ta': 'நீர்', 'si': 'ජලය'},
    'oil': {'ta': 'தேங்காய் எண்ணெய்', 'si': 'පොල්තෙල්'},
    'balance': {'ta': 'விற்றராசு', 'si': 'දුනු තරාදිය'},
    'string': {'ta': 'இழை', 'si': 'තන්තුව'},
    'block': {'ta': 'செப்புக் குற்றி', 'si': 'තඹ කුට්ටිය'},
    'beaker': {'ta': 'நீர் முகவை', 'si': 'ජල බීකරය'},
    'path': {'ta': 'பாதை', 'si': 'පථය'},
    'alu': {'ta': 'அலுமினியத் தகடு', 'si': 'ඇලුමිනියම් තහඩුව'},
    'reg1': {'ta': 'பிரதேசம் I', 'si': 'I ප්‍රදේශය'},
    'reg2': {'ta': 'பிரதேசம் II', 'si': 'II ප්‍රදේශය'},
    'area': {'ta': 'பரப்பளவு', 'si': 'වර්ගඵලය'},
}
def W(k, med): return WORDS[k][med]
def save(med, q, name, d):
    p = f'{OUT}/{med}/q{q:02d}'; os.makedirs(p, exist_ok=True)
    open(f'{p}/{name}.svg', 'w').write(outline_native(d.svg()))
def reg(q):
    def f(fn): R[q] = fn; return fn
    return f
def vtext(d, x, y, t, med, size=15):
    """Native-script label written upwards (rotated -90 degrees) about (x, y)."""
    d.raw(f'<g transform="rotate(-90 {x} {y})">'); ntext(d, x, y, t, med, size=size); d.raw('</g>')
def hatch_ellipse(d, cx, cy, rx, ry, cid, step=7):
    d.raw(f'<clipPath id="{cid}"><ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}"/></clipPath>')
    d.raw(f'<g clip-path="url(#{cid})">' + ''.join(
        f'<line x1="{cx-rx-ry+i:.1f}" y1="{cy+ry:.1f}" x2="{cx-rx+i:.1f}" y2="{cy-ry:.1f}" stroke="#111" stroke-width="1.1"/>'
        for i in range(0, int(2 * rx + 2 * ry) + step, step)) + '</g>')
    d.raw(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="none" stroke="#111" stroke-width="1.8"/>')

def micrometer(d, x0, cid, ref_val, labels, main):
    """Sleeve from x0 with its reference line, thimble scale (labels top to bottom, 5 divisions apart)
    placed so that the reference line reads ref_val divisions above the last label."""
    top, bot, y_ref = 72, 192, 132
    d.line(x0, top, x0 + 175, top, 1.8); d.line(x0, bot, x0 + 175, bot, 1.8)
    hatch_ellipse(d, x0, (top + bot) / 2, 14, (bot - top) / 2, cid)
    # thimble: bevel then body with a double edge line
    bx, ex = x0 + 175, x0 + 205
    d.poly([(bx, top), (ex, top - 14), (ex, bot + 14), (bx, bot)], w=1.8, close=True, fill='white')
    d.line(ex + 6, top - 14, ex + 6, bot + 14, 1.8); d.line(ex, top - 14, ex + 6, top - 14, 1.8); d.line(ex, bot + 14, ex + 6, bot + 14, 1.8)
    rx = x0 + 340
    d.line(ex + 6, top - 20, rx, top - 20, 1.8); d.line(ex + 6, bot + 20, rx - 10, bot + 20, 1.8)
    d.line(ex + 6, top - 20, ex + 6, top - 14, 1.8); d.line(ex + 6, bot + 14, ex + 6, bot + 20, 1.8)
    d.raw(f'<path d="M{rx},{top-20} C{rx+30},{top+20} {rx+5},{(top+bot)/2} {rx-10},{bot+20}" fill="none" stroke="#111" stroke-width="1.8"/>')
    hatch_ellipse(d, rx - 5, (top + bot) / 2 + 38, 12, 34, cid + 'r')
    # thimble scale: one tick per division, 9 px apart, values fall downwards
    step = 6; y_last = y_ref + ref_val * step
    for k in range(-21, 6):
        y = y_last + k * step
        if y < top - 10 or y > bot + 10: continue
        ln = 18 if k % 5 == 0 else 11
        d.line(ex - ln, y, ex, y, 1.2)
    for i, lab in enumerate(labels):
        y = y_last - (len(labels) - 1 - i) * 5 * step
        d.text(ex + 12, y + 6, lab, size=16, anchor='start')
    # sleeve reference line and main scale
    d.line(x0 + 20, y_ref, bx, y_ref, 1.5)
    d.text(x0 + 70, top + 22, 'mm', size=16)
    for v, lab in main:
        x = bx - 4 - (main[-1][0] - v) * 0
    return bx, y_ref

def figlab(d, x, y, k, med, size=16):
    """'உரு (a)' / '(a) රූපය': the native word is outlined, the letter stays Latin."""
    if med == 'ta': ntext(d, x - 4, y, 'உரு', med, size=size, anchor='end'); d.text(x, y, f'({k})', size=size + 1, anchor='start')
    else: d.text(x - 4, y, f'({k})', size=size + 1, anchor='end'); ntext(d, x, y, 'රූපය', med, size=size, anchor='start')

@reg(2)
def q2(med):
    d = D(800, 290)
    bx, yr = micrometer(d, 30, 'h2a', 7, ['10', '5', '0', '45'], [])
    d.text(bx - 10, yr - 6, '0', size=16, anchor='end'); d.line(bx - 2, yr - 22, bx - 2, yr, 1.2)
    figlab(d, 200, 278, 'a', med)
    bx, yr = micrometer(d, 430, 'h2b', 5, ['40', '35', '30', '25'], [])
    for xx, up, lab in [(bx - 88, 1, '2'), (bx - 56, 1, '3'), (bx - 72, 0, None), (bx - 40, 0, None)]:
        if up: d.line(xx, yr - 18, xx, yr, 1.4); d.text(xx, yr - 24, lab, size=16)
        else: d.line(xx, yr, xx, yr + 18, 1.4)
    d.line(bx - 110, yr, bx, yr, 1.5)
    figlab(d, 600, 278, 'b', med)
    save(med, 2, 'diagram', d)

@reg(4)
def q4(med):
    d = D(400, 290); ox, oy, sx, sy = 60, 240, 70, 60
    gaxes(d, ox, oy, 290, 220, '', '', zeros=False)
    d.text(ox - 4, 18, it('v') + ' (m s' + sup('−1') + ')', size=17, anchor='middle')
    d.text(ox - 8, oy + 4, '0', size=16, anchor='end'); d.text(ox, oy + 24, '0', size=16)
    for i in (1, 2, 3):
        d.line(ox - 5, oy - i * sy, ox + 5, oy - i * sy, 1.4); d.text(ox - 9, oy - i * sy + 6, f'{i}·0', size=16, anchor='end')
        d.line(ox + i * sx, oy - 5, ox + i * sx, oy + 5, 1.4)
    for i in (1, 2, 3, 4): d.text(ox + i * sx, oy + 24, f'{i}·0', size=16)
    d.line(ox + 4 * sx, oy - 5, ox + 4 * sx, oy + 5, 1.4)
    d.text(ox + 298, oy + 6, it('t') + ' (s)', size=17, anchor='start')
    d.poly([(ox, oy - 3 * sy), (ox + 3 * sx, oy - 3 * sy), (ox + 3 * sx, oy - sy), (ox + 4 * sx, oy - sy)], w=2)
    d.line(ox + 3 * sx, oy - sy, ox + 3 * sx, oy, 1.4, '6 5'); d.line(ox + 4 * sx, oy - sy, ox + 4 * sx, oy, 1.4, '6 5')
    save(med, 4, 'diagram', d)

@reg(5)
def q5(med):
    d = D(360, 150); x1, x2, yt, yb = 50, 320, 30, 100
    d.line(x1, yt, x2, yt, 1.4, '7 6'); d.text(x1 - 12, yt + 7, it('P'), size=19, anchor='end'); d.text(x2 + 12, yt + 7, it('Q'), size=19, anchor='start')
    d.line(x1, yb, x2, yb, 4); d.text(x1 - 12, yb + 7, it('A'), size=19, anchor='end'); d.text(x2 + 12, yb + 7, it('B'), size=19, anchor='start')
    xm = (x1 + x2) / 2; dim(d, xm, yt, yb); d.text(xm + 10, yt + 40, it('y'), size=19, anchor='start')
    d.arrow(xm - 18, yb + 26, x1, yb + 26, 1.5, 11); d.arrow(xm + 18, yb + 26, x2, yb + 26, 1.5, 11); d.text(xm, yb + 32, it('L'), size=19)
    save(med, 5, 'diagram', d)

@reg(8)
def q8(med):
    d = D(500, 330); ay, lx, f, sx = 160, 190, 130, 420
    d.line(10, ay, sx, ay, 1.3)
    d.line(lx, 25, lx, 305, 1.6)
    d.raw(f'<path d="M{lx},{ay-60} Q{lx+16},{ay} {lx},{ay+60} Q{lx-16},{ay} {lx},{ay-60} Z" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.text(lx, 18, it('L'), size=19)
    for x in (lx - f, lx + f): d.dot(x, ay, 3.5); d.text(x, ay + 26, it('F'), size=18)
    yy = ay - 42; d.line(45, ay - 85, lx, yy, 1.8); mid_head(d, 45, ay - 85, lx, yy, 0.55)
    d.text(38, ay - 82, it('X'), size=19, anchor='end'); d.text(lx - 6, yy - 8, it('Y'), size=18, anchor='end')
    d.line(sx, 30, sx, 315, 3)
    d.text(sx + 8, 30, it('S'), size=19, anchor='start'); ntext(d, sx + 14, 90, W('screen', med), med, size=16, anchor='start')
    for i, k in enumerate('ABCDE'):
        y = ay + i * 36; d.dot(sx, y, 4); d.text(sx + 12, y + 7, it(k), size=18, anchor='start')
    save(med, 8, 'diagram', d)

@reg(9)
def q9(med):
    d = D(350, 250); ox, oy, lam, amp = 60, 120, 230, 60
    d.arrow(ox, oy + 105, ox, 10, 1.8, 11); d.arrow(ox, oy, ox + 260, oy, 1.8, 11)
    d.text(ox + 268, oy + 6, it('x'), size=19, anchor='start'); d.text(ox - 6, oy + 18, '0', size=17, anchor='end')
    vtext(d, ox - 18, 70, W('disp', med), med)
    f = lambda x: oy - amp * math.sin(2 * math.pi * (x - ox) / lam)
    curve(d, f, ox, ox + lam, 120, 1.9)
    for k, frac, dx, dy in [('A', 0, 12, 20), ('B', 0.1, -4, -12), ('C', 0.4, 10, -12), ('D', 0.5, -6, 24), ('E', 0.6, 0, 24), ('F', 0.9, 8, 24)]:
        x = ox + frac * lam; y = f(x)
        if k != 'A': d.dot(x, y, 4)
        d.text(x + dx, y + dy, it(k), size=17)
    save(med, 9, 'diagram', d)

def wire(d, x, y, into, r=17):
    d.circle(x, y, r, sw=1.8)
    if into: s = r * 0.62; d.line(x - s, y - s, x + s, y + s, 1.8); d.line(x - s, y + s, x + s, y - s, 1.8)
    else: d.dot(x, y, 4)

@reg(12)
def q12(med):
    d = D(370, 250); x0, y0, s = 45, 35, 70
    grid = [[1, 1, 0], [1, None, 0], [0, 1, 1]]
    for j, row in enumerate(grid):
        for i, v in enumerate(row):
            if v is not None: wire(d, x0 + i * s, y0 + j * s, v)
    d.dot(x0 + s - 8, y0 + s - 4, 2.5); d.text(x0 + s + 6, y0 + s + 8, it('C'), size=19)
    xr = x0 + 2 * s + 34
    for j in range(2):
        dim(d, xr, y0 + j * s, y0 + (j + 1) * s); d.text(xr + 8, y0 + j * s + 40, '10 cm', size=16, anchor='start')
    yb = y0 + 2 * s + 30
    for i in range(2):
        a, b = x0 + i * s, x0 + (i + 1) * s
        d.arrow((a + b) / 2, yb, a, yb, 1.4, 10); d.arrow((a + b) / 2, yb, b, yb, 1.4, 10); d.text((a + b) / 2, yb + 22, '10 cm', size=16)
    save(med, 12, 'diagram', d)

@reg(14)
def q14(med):
    d = D(430, 250); xl, xr = 30, 400
    for y, v, kind, lab in [(40, '2 V', 'r', '3 Ω'), (130, '3 V', 'c', it('C')), (220, '6 V', 'r', '5 Ω')]:
        cx = 150; d.line(xl, y, cx - 4, y, 1.8); d.cell(cx, y); d.text(cx + 8, y - 16, v, size=18, anchor='start')
        if kind == 'r':
            d.resistor(cx + 4, y, xr, y, length=40, amp=6); d.text(280, y - 14, lab, size=18)
        else:
            d.line(cx + 4, y, 270, y, 1.8); d.line(270, y - 15, 270, y + 15, 2.2); d.line(280, y - 15, 280, y + 15, 2.2)
            d.line(280, y, xr, y, 1.8); d.text(292, y - 16, lab, size=19, anchor='start')
    d.line(xl, 40, xl, 220, 1.8); d.line(xr, 40, xr, 220, 1.8)
    save(med, 14, 'diagram', d)

def strip(d, x1, x2, y, left, right, h=11):
    d.rect(x1, y - h / 2, x2 - x1, h, sw=1.5)
    if left: d.rect(x1, y - h / 2 - 3, 7, h + 6, sw=1, fill='#111')
    if right: d.rect(x2 - 7, y - h / 2 - 3, 7, h + 6, sw=1, fill='#111')

@reg(17)
def q17(med):
    d = D(560, 400); x1, x2 = 200, 535; ys = [60, 105, 150, 195]
    strip(d, x1 - 10, x2, ys[0], False, True); strip(d, x1, x2, ys[1], True, True)
    strip(d, x1, x2, ys[2], True, True); strip(d, x1 - 10, x2, ys[3], False, True)
    d.line(60, ys[0], 146, ys[0], 1.8); d.cell(150, ys[0]); d.line(154, ys[0], x1 - 10, ys[0], 1.8)
    d.dot(x1 - 10, ys[0], 4); d.text(x1 - 6, ys[0] - 14, it('B'), size=18, anchor='start')
    d.text(140, ys[0] - 22, it('E') + sub('0') + ', ' + it('r') + ' = 0', size=17)
    d.line(60, ys[0], 60, 105, 1.8); d.rect(50, 105, 20, 50, sw=1.6); d.text(60, 137, it('R'), size=18); d.line(60, 155, 60, ys[3], 1.8)
    d.line(60, ys[3], 150, ys[3], 1.8); d.line(150, ys[3], 172, ys[3] - 9, 1.8); d.line(176, ys[3], x1 - 10, ys[3], 1.8)
    d.dot(x1 - 10, ys[3], 4); d.text(x1 - 14, ys[3] - 12, it('A'), size=18)
    yb = 320; d.line(x1 - 10, ys[3], x1 - 10, yb, 1.8); d.line(x1 - 10, yb, 246, yb, 1.8); d.cell(250, yb)
    d.text(244, yb + 34, it('E'), size=18); d.line(254, yb, 375, yb, 1.8); d.meter(390, yb, it('G'))
    d.line(405, yb, 470, yb, 1.8)
    d.raw(f'<path d="M470,{yb} C505,{yb} 520,280 495,240 C470,200 480,170 488,{ys[2]+12}" fill="none" stroke="#111" stroke-width="1.8"/>')
    d.arrowhead(489, ys[2] + 8, -80, 11); d.text(478, ys[2] + 26, it('J'), size=18, anchor='end')
    d.line(290, yb, 290, 365, 1.8); d.line(290, 365, 318, 365, 1.8)
    d.raw('<path d="M322,357 Q317,365 322,373 M334,357 Q339,365 334,373" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.line(338, 365, 360, 365, 1.8); d.resistor(360, 365, 470, 365, length=40, amp=5); d.line(470, 365, 470, yb, 1.8)
    d.text(415, 392, '1 Ω', size=17)
    save(med, 17, 'diagram', d)

def wave(d, x0, y, highs, u=24, h=24, n=9):
    pts = [(x0, y)]
    for a, b in highs: pts += [(x0 + a * u, y), (x0 + a * u, y - h), (x0 + b * u, y - h), (x0 + b * u, y)]
    pts.append((x0 + n * u, y)); d.poly(pts, w=1.8)

@reg(18)
def q18(med):
    d = D(560, 200); x0 = 40
    for k, (y, hs) in enumerate([(50, [(1, 2), (3, 4), (5, 6), (7, 8)]), (110, [(2, 7)]), (170, [(1, 2), (7, 8)])]):
        wave(d, x0, y, hs); lab = 'ABC'[k]
        d.text(x0 - 6, y + 4, '0', size=14, anchor='end'); d.text(x0 - 6, y - 20, '1', size=14, anchor='end')
        d.text(x0 - 20, y + 6, it(lab), size=18, anchor='end')
    gx = 370; d.line(gx - 40, 50, gx, 50, 1.6); d.line(gx - 40, 90, gx, 90, 1.6)
    d.text(gx - 46, 56, it('A'), size=18, anchor='end'); d.text(gx - 46, 96, it('B'), size=18, anchor='end')
    ox, oy = and_gate(d, gx, 70, 40, 52)
    d.poly([(ox, oy), (ox + 30, oy), (ox + 30, 128), (ox + 52, 128)], w=1.6)
    d.line(gx - 40, 168, ox + 56, 168, 1.6); d.text(gx - 46, 174, it('C'), size=18, anchor='end')
    px, py = or_gate(d, ox + 48, 148, 52, 52); d.line(px, py, px + 34, py, 1.6); d.text(px + 40, py + 6, it('X'), size=18, anchor='start')
    save(med, 18, 'diagram', d)
    opts = {1: [(2, 3), (4, 5), (6, 7)], 2: [(1, 2), (3, 4), (5, 6), (7, 8)], 3: [(2, 7)], 4: [(1, 2), (7, 8)], 5: [(3, 4), (5, 6)]}
    for n, hs in opts.items():
        d = D(240, 50); wave(d, 10, 40, hs); save(med, 18, f'option-{n}', d)

@reg(19)
def q19(med):
    u = 28; X, cy = 280, 160; d = D(500, 330)
    d.line(20, cy, 480, cy, 1.3, '8 6')
    for k, r, cx in [('A', u, X - u), ('B', 2 * u, X - 2 * u), ('D', 3 * u, X - 3 * u), ('C', 2 * u, X + 2 * u)]:
        d.circle(cx, cy, r, sw=1.8, fill='none')
        a = math.radians(125 if k != 'C' else 70); lx, ly = cx + r * math.cos(a), cy - r * math.sin(a)
        d.text(lx - (6 if k != 'C' else -6), ly - 4, it(k), size=18, anchor='end' if k != 'C' else 'start')
    d.dot(X, cy, 4); d.text(X + 6, cy + 22, it('X'), size=18, anchor='start')
    save(med, 19, 'diagram', d)

PATS = ('<defs><pattern id="wat" width="10" height="6" patternUnits="userSpaceOnUse">'
        '<line x1="1" y1="3" x2="7" y2="3" stroke="#111" stroke-width="1"/></pattern>'
        '<pattern id="oil" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="0.9" fill="#111"/></pattern></defs>')

@reg(20)
def q20(med):
    d = D(420, 420); d.raw(PATS); cx, ya, ri, ro = 180, 250, 70, 100; yw, yo, ym, yb = 120, 90, 180, ya + ro
    L1, L2, R1, R2 = cx - ro, cx - ri, cx + ri, cx + ro
    d.raw(f'<path d="M{L1},{yw} L{L2},{yw} L{L2},{ya} A{ri},{ri} 0 0 0 {cx},{ya+ri} L{cx},{yb} A{ro},{ro} 0 0 1 {L1},{ya} Z" fill="url(#wat)" stroke="none"/>')
    d.raw(f'<path d="M{R2},{yo} L{R1},{yo} L{R1},{ya} A{ri},{ri} 0 0 1 {cx},{ya+ri} L{cx},{yb} A{ro},{ro} 0 0 0 {R2},{ya} Z" fill="url(#oil)" stroke="none"/>')
    d.raw(f'<path d="M{L1},20 L{L1},{ya} A{ro},{ro} 0 0 0 {R2},{ya} L{R2},20 M{L2},20 L{L2},{ya} A{ri},{ri} 0 0 0 {R1},{ya} L{R1},20" fill="none" stroke="#111" stroke-width="1.8"/>')
    d.line(L1, yw, L2, yw, 1.4); d.line(R1, yo, R2, yo, 1.4); d.line(cx, ya + ri, cx, yb, 1.4)
    for y, a, b in [(yw, 30, L2 + 40), (yo, R1 - 40, 360), (ym, L2 - 10, R2 + 20), (yb, 30, 360)]: d.line(a, y, b, y, 1.1, '4 4')
    dim(d, 40, yw, yb); d.text(30, (yw + yb) / 2 + 6, it('h') + sub('1'), size=18, anchor='end')
    dim(d, 352, yo, yb); d.text(362, (yo + yb) / 2 + 6, it('h') + sub('2'), size=18, anchor='start')
    dim(d, L2 + 16, yw, ym); d.text(L2 + 24, (yw + ym) / 2 + 6, it('h') + sub('3'), size=18, anchor='start')
    dim(d, R1 - 16, yo, ym); d.text(R1 - 24, (yo + ym) / 2 + 6, it('h') + sub('4'), size=18, anchor='end')
    d.dot(cx - 3, yb - 4, 2.5); d.dot(cx + 3, yb - 4, 2.5)
    d.arrow(cx - 30, yb + 32, cx - 4, yb - 2, 1.2, 9); d.arrow(cx + 30, yb + 32, cx + 4, yb - 2, 1.2, 9)
    d.text(cx - 34, yb + 48, it('P'), size=18); d.text(cx + 34, yb + 48, it('Q'), size=18)
    ntext(d, 22, 60, W('water', med), med, size=16, anchor='start'); d.arrow(48, 66, L1 + 18, yw + 22, 1.2, 9)
    ntext(d, 410, 40, W('oil', med), med, size=16, anchor='end'); d.arrow(350, 48, R1 + 16, yo + 26, 1.2, 9)
    save(med, 20, 'diagram', d)

@reg(22)
def q22(med):
    d = D(470, 200); gy = 160
    hatch_ground(d, 20, 450, gy); d.rect(170, gy - 50, 170, 50, sw=1.8); d.rect(215, gy - 95, 95, 45, sw=1.8)
    d.text(262, gy - 64, it('A'), size=19); d.text(262, gy - 18, it('B'), size=19)
    px, py, pr = 400, gy - 60, 24
    d.line(310, py - pr, px, py - pr, 1.4); d.line(340, py + pr, px, py + pr, 1.4)
    d.circle(px, py, pr, sw=1.8); d.dot(px, py, 4); d.line(px, py, 455, py, 1.4); d.line(455, 30, 455, gy, 2)
    d.arrow(170, gy - 25, 95, gy - 25, 1.6, 11); d.text(88, gy - 19, it('F'), size=19, anchor='end')
    save(med, 22, 'diagram', d)

def ground_line(d, x1, x2, y): hatch_ground(d, x1, x2, y, step=9, h=8)

@reg(23)
def q23(med):
    d = D(260, 190); gy = 165; px, py = 170, 45
    ground_line(d, 15, 250, gy)
    d.raw(f'<path d="M30,{gy} Q{px-60},{py} {px},{py}" fill="none" stroke="#111" stroke-width="1.8"/>')
    t = 0.45; bx = (1-t)**2*30 + 2*(1-t)*t*(px-60) + t*t*px; by = (1-t)**2*gy + 2*(1-t)*t*py + t*t*py
    tx = 2*(1-t)*(px-60-30) + 2*t*(px-(px-60)); ty = 2*(1-t)*(py-gy) + 0
    d.arrowhead(bx, by, math.degrees(math.atan2(ty, tx)), 10)
    d.rect(px - 4, py - 6, 8, 8, sw=1, fill='#111'); d.rect(px - 4, py + 4, 8, 8, sw=1, fill='#111')
    d.arrow(px, py + 14, px, py + 60, 1.6, 10); d.text(px, py - 12, it('P'), size=18)
    save(med, 23, 'diagram', d)
    g, u, H = 240, 70, 120; gy = 180; S = 1.0
    def traj(x0, vx, vy, n=60):
        T = (-vy + math.sqrt(vy * vy + 2 * g * H)) / g   # vy positive is downward
        return [(x0 + vx * T * i / n, gy - H + vy * T * i / n + g * (T * i / n) ** 2 / 2) for i in range(n + 1)]
    for n in range(1, 6):
        d = D(290, 210); ground_line(d, 10, 280, gy)
        x0 = {1: 40, 2: 140}.get(n, 35)
        d.poly(traj(x0, u, 0), w=1.4, dash='3 4')
        if n != 2: d.text(x0 - 10, gy - H + 4, it('P'), size=17, anchor='end')
        if n == 1:
            d.line(x0, gy - H - 10, x0, gy, 1.8); d.arrowhead(x0, gy - H - 12, -90, 9); d.arrowhead(x0, gy - H / 2, 90, 10)
        elif n == 2:
            pts = traj(x0, -u, 0); d.poly(pts, w=1.8); mid = pts[25]; nx = pts[26]
            d.arrowhead(mid[0], mid[1], math.degrees(math.atan2(nx[1] - mid[1], nx[0] - mid[0])), 10)
            d.text(x0, gy - H - 10, it('P'), size=17)
        else:
            vx, vy = {3: (2 * u, 0), 4: (2 * u, -100), 5: (u, -100)}[n]
            pts = traj(x0, vx, vy); d.poly(pts, w=1.8); a, b = pts[34], pts[35]
            d.arrowhead(a[0], a[1], math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])), 10)
        save(med, 23, f'option-{n}', d)

@reg(25)
def q25(med):
    d = D(330, 250); B, C = (70, 200), (270, 200); A = (170, 200 - 100 * math.sqrt(3))
    for p1, p2 in [(A, B), (A, C), (B, C)]: d.line(*p1, *p2, 1.5, '2 4')
    charge(d, *A, 1, 11); charge(d, *B, 1, 11); charge(d, *C, -1, 11)
    d.text(A[0] + 16, A[1] + 4, '+3' + it('q'), size=17, anchor='start')
    d.text(B[0], B[1] + 32, '+4' + it('q'), size=17); d.text(C[0] + 10, C[1] + 32, '−' + it('q'), size=17)
    d.text(110, 115, it('a'), size=17); d.text(230, 115, it('a'), size=17); d.text(170, 192, it('a'), size=17)
    save(med, 25, 'diagram', d)

def arrow_lab(d, x1, y1, x2, y2, key, med, anchor='start'):
    d.arrow(x1, y1, x2, y2, 1.3, 10); ntext(d, x1 + (6 if anchor == 'start' else -6), y1 + 6, W(key, med), med, size=15, anchor=anchor)

@reg(26)
def q26(med):
    d = D(430, 500); cx = 160
    d.line(cx - 22, 20, cx + 22, 20, 1.8)
    for i in range(5): d.line(cx - 18 + i * 9, 20, cx - 12 + i * 9, 10, 1.1)
    d.line(cx, 20, cx, 40, 1.5); d.circle(cx, 46, 6, sw=1.5)
    d.rect(cx - 10, 54, 20, 72, sw=1.6); d.line(cx, 60, cx, 120, 1.2)
    for y in range(62, 120, 5): d.line(cx - 5, y, cx + 5, y, 1)
    d.raw(f'<path d="M{cx},126 L{cx},136 Q{cx+8},144 {cx},150 Q{cx-6},152 {cx-6},146" fill="none" stroke="#111" stroke-width="1.5"/>')
    d.line(cx, 150, cx, 205, 1.5)
    d.rect(cx - 45, 205, 90, 60, sw=1.8)
    d.raw(f'<clipPath id="c26"><rect x="{cx-45}" y="205" width="90" height="60"/></clipPath><g clip-path="url(#c26)">' +
          ''.join(f'<line x1="{cx-45+i}" y1="265" x2="{cx-45+i+60}" y2="205" stroke="#111" stroke-width="1.2"/>' for i in range(-60, 100, 14)) + '</g>')
    bx1, bx2, bt, bb = 60, 260, 255, 360
    d.raw(f'<rect x="{bx1+2}" y="290" width="{bx2-bx1-4}" height="{bb-292}" fill="url(#wat)"/>')
    d.raw(f'<path d="M{bx1-6},{bt} Q{bx1},{bt+4} {bx1},{bt+14} L{bx1},{bb-12} Q{bx1},{bb} {bx1+12},{bb} L{bx2-12},{bb} Q{bx2},{bb} {bx2},{bb-12} L{bx2},{bt+14} Q{bx2},{bt+4} {bx2+6},{bt}" fill="none" stroke="#111" stroke-width="1.8"/>')
    d.line(bx1, 290, bx2, 290, 1.2)
    d.rect(40, 362, 240, 8, sw=1.5)
    for (a, b) in [((60, 372), (260, 410)), ((260, 372), (60, 410)), ((60, 416), (260, 452)), ((260, 416), (60, 452))]:
        d.line(*a, *b, 3.2)
    d.rect(45, 409, 220, 6, sw=1.2); d.raw('<path d="M70,412 ' + ' '.join(f'Q{75+i*8},{404 if i%2 else 420} {80+i*8},412' for i in range(22)) + '" fill="none" stroke="#111" stroke-width="1"/>')
    d.circle(272, 412, 7, sw=1.5); d.line(50, 456, 255, 456, 3.2)
    d.raw(PATS)
    arrow_lab(d, 300, 90, cx + 12, 90, 'balance', med); arrow_lab(d, 300, 180, cx + 3, 180, 'string', med)
    arrow_lab(d, 300, 220, cx + 47, 225, 'block', med); arrow_lab(d, 300, 320, bx2 + 2, 320, 'beaker', med)
    save(med, 26, 'diagram', d)

def herm(d, ox, oy, knots, sx, sy, w=1.8, n=20):
    pts = []
    for (x0, y0, m0), (x1, y1, m1) in zip(knots, knots[1:]):
        h = x1 - x0
        for i in range(n + 1):
            t = i / n; h00 = 2*t**3 - 3*t**2 + 1; h10 = t**3 - 2*t**2 + t; h01 = -2*t**3 + 3*t**2; h11 = t**3 - t**2
            y = h00 * y0 + h10 * h * m0 + h01 * y1 + h11 * h * m1
            pts.append((ox + (x0 + t * h) * sx, oy - y * sy))
    d.poly(pts, w=w)

@reg(27)
def q27(med):
    d = D(600, 270); xA, xB, xC, xD, cy = 90, 230, 360, 490, 130
    d.raw(f'<ellipse cx="{xA}" cy="{cy}" rx="16" ry="70" fill="none" stroke="#111" stroke-width="1.8"/>')
    d.poly([(xA, cy - 70), (xB, cy - 70), (xC, cy - 30), (xD, cy - 30)], w=1.8); d.poly([(xA, cy + 70), (xB, cy + 70), (xC, cy + 30), (xD, cy + 30)], w=1.8)
    d.raw(f'<path d="M{xD},{cy-30} A10,30 0 0 1 {xD},{cy+30}" fill="none" stroke="#111" stroke-width="1.8"/>')
    d.raw(f'<path d="M{xD},{cy-30} A10,30 0 0 0 {xD},{cy+30}" fill="none" stroke="#111" stroke-width="1.2" stroke-dasharray="4 3"/>')
    crosses(d, xA + 4, cy - 70, xB, cy - 70, -1); crosses(d, xB + 4, cy - 70, xC, cy - 30, -1); crosses(d, xC + 6, cy - 30, xD - 4, cy - 30, -1)
    crosses(d, xA + 4, cy + 70, xB, cy + 70, 1); crosses(d, xB + 4, cy + 70, xC, cy + 30, 1); crosses(d, xC + 6, cy + 30, xD - 4, cy + 30, 1)
    for x, k in zip((xA, xB, xC, xD), 'ABCD'):
        d.line(x, 20, x, 238, 1.1, '6 5'); d.text(x, 260, k, size=17)
    d.line(xA - 20, cy, xD + 12, cy, 1.1, '8 5'); d.arrow(xA + 4, cy, xA + 60, cy, 1.4, 10); d.text(xA + 68, cy + 6, it('l'), size=19, anchor='start')
    d.raw(f'<polygon points="22,{cy-8} 46,{cy-8} 46,{cy-16} 64,{cy} 46,{cy+16} 46,{cy+8} 22,{cy+8}" fill="white" stroke="#111" stroke-width="1.6"/>')
    d.raw(f'<polygon points="{xD+22},{cy-8} {xD+44},{cy-8} {xD+44},{cy-16} {xD+62},{cy} {xD+44},{cy+16} {xD+44},{cy+8} {xD+22},{cy+8}" fill="white" stroke="#111" stroke-width="1.6"/>')
    d.text(40, cy + 44, '100 °C', size=16); d.text(xD + 46, cy + 44, '20 °C', size=16)
    save(med, 27, 'diagram', d)
    K = {1: [(0, .85, -.32), (1, .55, -.3), (2, .36, -.14), (3, .2, -.16)],
         2: [(0, .82, -.14), (1, .67, -.16), (1.4, .58, -.3), (2, .43, -.2), (3, .2, -.23)],
         3: [(0, .85, -.12), (1, .72, -.16), (2, .45, -.42), (2.02, .44, -.22), (3, .22, -.22)],
         4: [(0, .86, -.1), (1, .76, -.1), (2, .5, -.38), (3, .14, -.36)],
         5: [(0, .85, -.25), (1, .6, -.25), (1.15, .6, 0), (2, .43, -.25), (3, .2, -.25)]}
    for n, kn in K.items():
        d = D(230, 220); ox, oy, sx, sy = 40, 185, 55, 170
        gaxes(d, ox, oy, 180, 175, it('θ'), it('l'), zeros=False)
        for i, k in enumerate('BCD', 1):
            d.line(ox + i * sx, oy - 165, ox + i * sx, oy, 1.1, '6 5'); d.text(ox + i * sx - 6, oy - 6, it(k), size=16, anchor='end')
        d.text(ox - 6, oy - 6, it('A'), size=16, anchor='end')
        herm(d, ox, oy, kn, sx, sy)
        save(med, 27, f'option-{n}', d)

@reg(28)
def q28(med):
    d = D(330, 280); A, B, C = (190, 70), (100, 250), (290, 250)
    d.line(*A, *B, 1.3, '4 4'); d.line(*A, *C, 1.3, '4 4'); d.line(B[0] + 9, B[1], C[0] - 9, C[1], 1.4)
    charge(d, *A, 1, 9); charge(d, *B, -1, 9); charge(d, *C, 1, 9)
    d.text(A[0] + 4, A[1] - 16, '+' + it('Q'), size=16, anchor='start'); d.text(A[0] + 12, A[1] + 18, it('A'), size=17, anchor='start')
    d.text(B[0] + 12, B[1] - 10, '−' + it('Q'), size=16, anchor='start'); d.text(B[0], B[1] + 26, it('B'), size=17)
    d.text(C[0] - 12, C[1] - 10, '+' + it('Q'), size=16, anchor='end'); d.text(C[0], C[1] + 26, it('C'), size=17)
    ax, ay = A[0] - 8, A[1]
    def cur(p1, c, p2, lab, lp):
        d.raw(f'<path d="M{p1[0]},{p1[1]} Q{c[0]},{c[1]} {p2[0]},{p2[1]}" fill="none" stroke="#111" stroke-width="1.6"/>')
        d.arrowhead(*p2, math.degrees(math.atan2(p2[1] - c[1], p2[0] - c[0])), 10); d.text(*lp, it(lab), size=17)
    cur((ax, ay - 4), (130, 10), (90, 30), 'a', (80, 30))
    d.arrow(ax, ay, 95, ay, 1.6, 10); d.text(84, ay + 6, it('b'), size=17)
    cur((ax, ay + 4), (110, 70), (100, 130), 'c', (90, 130))
    d.arrow(ax + 2, ay + 4, 130, 150, 1.6, 10); d.text(124, 168, it('d'), size=17)
    cur((ax + 6, ay + 8), (180, 160), (155, 175), 'e', (160, 196))
    save(med, 28, 'diagram', d)

@reg(29)
def q29(med):
    d = D(320, 240)
    for i in range(8):
        for j in range(6):
            x, y = 20 + i * 40, 20 + j * 40; d.line(x - 4, y - 4, x + 4, y + 4, 1.3); d.line(x - 4, y + 4, x + 4, y - 4, 1.3)
    d.circle(160, 120, 68, sw=2, fill='none')
    save(med, 29, 'diagram', d)
    for n in range(1, 6):
        d = D(220, 190); ox, oy = 40, 160
        gaxes(d, ox, oy, 165, 140, it('E'), it('R'))
        if n == 1: d.line(ox, oy - 1, ox + 140, oy - 1, 3)
        if n == 2: curve(d, lambda x: oy - 120 * (1 - math.exp(-(x - ox) / 45)), ox, ox + 140)
        if n == 3: d.line(ox, oy - 80, ox + 140, oy - 80, 1.9)
        if n == 4: curve(d, lambda x: oy - 120 * ((x - ox) / 140) ** 2, ox, ox + 140)
        if n == 5: d.line(ox, oy, ox + 130, oy - 120, 1.9)
        save(med, 29, f'option-{n}', d)

@reg(30)
def q30(med):
    d = D(420, 330); ox, oy, sx, sy = 50, 160, 2.4, 13
    d.arrow(ox, oy + 140, ox, 12, 1.8, 11); d.arrow(ox, oy, ox + 335, oy, 1.8, 11)
    d.text(ox + 6, 22, it('F') + ' (N)', size=17, anchor='start'); d.text(ox + 340, oy + 6, it('t') + ' (s)', size=17, anchor='start')
    for v in range(-10, 11, 2):
        y = oy - v * sy; d.line(ox - 5, y, ox + 5, y, 1.3); d.text(ox - 8, y + 5, str(v).replace('-', '−'), size=14, anchor='end')
    for t in range(20, 121, 20):
        x = ox + t * sx; d.line(x, oy - 5, x, oy + 5, 1.3); d.text(x + (8 if t in (40, 100) else 0), oy + 20, str(t), size=14)
    P = lambda t, f: (ox + t * sx, oy - f * sy)
    d.poly([P(0, 0), P(20, 8), P(60, -8), P(80, -8), P(120, 8)], w=2)
    for t, f in [(20, 8), (60, -8), (80, -8), (120, 8)]: d.line(*P(t, f), *P(t, 0), 1.1, '3 3')
    d.line(*P(0, 8), *P(20, 8), 1.1, '3 3'); d.line(*P(0, -8), *P(60, -8), 1.1, '3 3')
    save(med, 30, 'diagram', d)

@reg(33)
def q33(med):
    d = D(330, 240); xl, xr, yt, yb = 20, 310, 70, 200
    d.line(xl, yt, xl, yb, 1.8); d.line(xl, yb, 160, yb, 1.8); d.cell(164, yb); d.line(168, yb, xr, yb, 1.8); d.line(xr, yb, xr, yt, 1.8)
    d.text(176, yb + 28, it('E') + ', ' + it('r'), size=17, anchor='start')
    d.line(xl, yt, 90, yt, 1.8); d.dot(90, yt, 4); d.line(90, yt, 128, 45, 1.8); d.text(78, 52, it('K'), size=18)
    d.dot(136, 40, 4); d.dot(136, 82, 4)
    d.resistor(136, 40, 280, 40, length=40); d.resistor(136, 82, 280, 82, length=40)
    d.line(280, 40, 280, 82, 1.8); d.line(280, yt, xr, yt, 1.8)
    d.text(210, 26, '8 Ω', size=17); d.text(210, 108, '2 Ω', size=17)
    save(med, 33, 'diagram', d)

@reg(37)
def q37(med):
    d = D(500, 305); S = 50; d.raw('<g transform="translate(120,0)">')
    for i in range(6):
        for j in range(6):
            x, y = 110 + i * S, 40 + j * S
            d.line(x - 4, y - 4, x + 4, y + 4, 1.2); d.line(x - 4, y + 4, x + 4, y - 4, 1.2)
    cx, cy, r = 160, 140, 120
    d.raw(f'<rect x="{cx+30}" y="{cy+16}" width="{175}" height="7" fill="white" stroke="#111" stroke-width="1.4"/>')
    d.line(65, 285, cx + 30, cy + 20, 1.6); d.arrowhead(cx + 30, cy + 20, -45, 10)
    d.raw(f'<path d="M{cx-60},{cy-r+18} A{r},{r} 0 0 1 {cx+r},{cy+16}" fill="none" stroke="#111" stroke-width="1.8"/>')
    a = math.radians(-60); d.arrowhead(cx + r * math.cos(a), cy + r * math.sin(a), 30, 10)
    d.dot(cx, cy, 3); d.arrow(cx, cy, cx + r * math.cos(math.radians(-48)), cy + r * math.sin(math.radians(-48)), 1.5, 10)
    d.text(cx + 30, cy - 46, it('r'), size=19)
    ntext(d, 40, 22, W('path', med), med, size=15, anchor='start'); d.line(80, 26, cx - 62, cy - r + 20, 1.1)
    ntext(d, 60, 296, W('alu', med), med, size=15, anchor='end'); d.raw('</g>')
    save(med, 37, 'diagram', d)

@reg(38)
def q38(med):
    d = D(390, 290); xl, x1, x2, yt, yb = 60, 170, 250, 30, 220
    d.line(xl, yt, 95, yt, 1.8); d.meter(110, yt, it('A')); d.line(125, yt, x2, yt, 1.8)
    d.line(xl, yt, xl, 112, 1.8); d.cell(xl, 116, horizontal=False); d.line(xl, 120, xl, yb, 1.8); d.text(xl - 18, 122, '20 V', size=16, anchor='end')
    d.line(xl, yb, x2, yb, 1.8); d.dot(x1, yt, 3.5); d.dot(x1, yb, 3.5)
    d.resistor(x1, yt, x1, 125, length=40); d.resistor(x1, 125, x1, yb, length=40); d.dot(x1, 125, 3.5)
    d.text(x1 - 14, 80, '40 Ω', size=16, anchor='end'); d.text(x1 - 14, 180, '60 Ω', size=16, anchor='end')
    d.line(x2, yt, x2, 40, 1.8); d.resistor(x2, 40, x2, 190, length=110, n=14, amp=6); d.line(x2, 190, x2, yb, 1.8)
    d.text(x2 + 12, 52, it('Y'), size=17, anchor='start'); d.text(x2 + 12, 180, it('X'), size=17, anchor='start'); d.text(x2 - 14, 108, it('R'), size=17, anchor='end')
    d.line(x1, 125, 215, 125, 1.6); d.line(215, 125, 215, 214, 1.6); d.raw('<path d="M215,214 A6,6 0 0 1 215,226" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.line(215, 226, 215, 255, 1.6); d.line(215, 255, 350, 255, 1.6)
    d.line(350, 255, 350, 158, 1.6); d.meter(350, 143, it('V')); d.line(350, 128, 350, 100, 1.6)
    d.text(366, 132, '+', size=16); d.text(366, 166, '−', size=16)
    d.line(350, 100, x2 + 12, 100, 1.6); d.arrowhead(x2 + 6, 100, 180, 11); d.text(x2 + 30, 92, it('K'), size=17)
    ground(d, x1, yb + 18); d.line(x1, yb, x1, yb + 18, 1.6)
    save(med, 38, 'diagram', d)

@reg(39)
def q39(med):
    d = D(400, 220); ax, bx, y0 = 50, 350, 60
    for x, side in ((ax, -1), (bx, 1)):
        d.line(x, y0 - 30, x, y0 + 40, 2)
        for yy in range(y0 - 30, y0 + 40, 8): d.line(x, yy + 8, x + 10 * side, yy, 1.1)
    d.text(ax - 18, y0 + 18, it('A'), size=18, anchor='end'); d.text(bx + 18, y0 + 4, it('B'), size=18, anchor='start')
    d.line(ax, y0, bx, y0, 1.2, '5 4'); mx = (ax + bx) / 2; sag = 32
    d.line(ax, y0, mx, y0 + sag, 2.2); d.line(mx, y0 + sag, bx, y0, 2.2)
    d.arrow(mx - 30, y0 - 24, ax, y0 - 24, 1.4, 10); d.arrow(mx + 30, y0 - 24, bx, y0 - 24, 1.4, 10); d.text(mx, y0 - 18, '2 m', size=17)
    dim(d, mx, y0, y0 + sag, 1.2, 7); d.line(mx, y0 + sag, mx, 150, 1.6)
    d.rect(mx - 12, 150, 24, 26, sw=1.6)
    d.raw(f'<clipPath id="c39"><rect x="{mx-12}" y="150" width="24" height="26"/></clipPath><g clip-path="url(#c39)">' +
          ''.join(f'<line x1="{mx-12+i}" y1="176" x2="{mx+14+i}" y2="150" stroke="#111" stroke-width="1.1"/>' for i in range(-30, 30, 6)) + '</g>')
    d.text(mx - 20, 170, '2·4 kg', size=17, anchor='end')
    d.arrow(mx + 70, 130, mx + 6, y0 + sag / 2 + 2, 1.3, 9); d.text(mx + 74, 140, '2 cm', size=17, anchor='start')
    save(med, 39, 'diagram', d)

@reg(41)
def q41(med):
    d = D(460, 280); d.raw(PATS); wl, top, gy = 110, 60, 240
    y1, y2 = 185, 205
    d.raw(f'<rect x="5" y="{top}" width="{wl-5}" height="{gy-top}" fill="url(#wat)"/>')
    d.line(5, top, wl, top, 1.2); d.line(wl, 30, wl, y1, 1.8); d.line(wl, y2, wl, gy, 1.8)
    pipe_t = f'M{wl},{y1} L230,{y1} Q245,{y1-6} 260,{y1-6} L280,{y1-6} Q295,{y1-6} 310,{y1} L440,{y1}'
    pipe_b = f'M{wl},{y2} L230,{y2} Q245,{y2+6} 260,{y2+6} L280,{y2+6} Q295,{y2+6} 310,{y2} L440,{y2}'
    d.raw(f'<path d="{pipe_t} L370,{y1} L370,{y2} {pipe_b[1:].replace("M","L",0)}" fill="none" stroke="none"/>')
    d.raw(f'<path d="M{wl},{y1} L230,{y1} Q245,{y1-6} 260,{y1-6} L264,{y1-6} L264,100 L276,100 L276,{y1-6} L280,{y1-6} Q295,{y1-6} 310,{y1} L370,{y1} L370,{y2} L310,{y2} Q295,{y2+6} 280,{y2+6} L260,{y2+6} Q245,{y2+6} 230,{y2} L{wl},{y2} Z" fill="url(#oil)" stroke="none"/>')
    d.raw(f'<path d="{pipe_t}" fill="none" stroke="#111" stroke-width="1.6"/>'); d.raw(f'<path d="{pipe_b}" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.raw(f'<rect x="262" y="{y1-12}" width="16" height="10" fill="white"/>')
    d.line(264, y1 - 6, 264, 40, 1.6); d.line(276, y1 - 6, 276, 40, 1.6); d.line(264, 40, 264, 10, 1.3, '3 3'); d.line(276, 40, 276, 10, 1.3, '3 3')
    d.line(264, 100, 276, 100, 1.2)
    d.rect(364, y1 - 22, 20, 6, sw=1, fill='#111'); d.rect(370, y1 - 16, 8, y2 - y1 + 16, sw=1, fill='#111')
    d.arrow(420, 115, 385, 150, 1.4, 10); d.text(424, 112, it('T'), size=18, anchor='start')
    dim(d, wl + 20, top, y1 + 10); d.text(wl + 28, 125, it('h'), size=19, anchor='start')
    for x, k in [(190, 'A'), (270, 'B'), (374, 'D'), (420, 'C')]: d.text(x, y2 + 30, it(k), size=18)
    save(med, 41, 'diagram', d)

@reg(42)
def q42(med):
    K = {1: [(0, 0, 2.4), (.48, .72, 0), (1, 0, -3.2)],
         2: [(0, 0, 1.4), (.42, .58, 1.4), (.5, .66, 0), (.56, .62, -1.6), (.9, .06, -1.6)],
         3: [(0, 0, .3), (.45, .52, 2), (.5, .58, 0), (.55, .55, -1.5), (.9, .04, -1.5)],
         4: [(0, 0, .3), (.48, .62, 2.6), (.5, .68, 0), (.56, .68, 0), (.6, .55, -3), (.75, .1, -.5), (.92, .05, 0)],
         5: [(0, 0, 4), (.3, .66, .3), (.5, .7, 0), (.55, .66, -2.6), (.75, .15, -.6), (.92, .05, 0)]}
    for n, kn in K.items():
        d = D(240, 190); ox, oy, sx, sy = 40, 160, 160, 140
        gaxes(d, ox, oy, 175, 150, it('v'), it('t'))
        herm(d, ox, oy, kn, sx, sy)
        last = kn[-1]
        if last[1] > 0: d.line(ox + last[0] * sx, oy - last[1] * sy, ox + last[0] * sx, oy, 1.8)
        save(med, 42, f'option-{n}', d)

def region(d, x, y, num, med):
    """'பிரதேசம் I' / 'I ප්‍රදේශය': the numeral stays Latin."""
    if med == 'ta': ntext(d, x + 6, y, 'பிரதேசம்', med, size=15, anchor='end'); d.text(x + 10, y, num, size=16, anchor='start')
    else: d.text(x - 6, y, num, size=16, anchor='end'); ntext(d, x - 2, y, 'ප්‍රදේශය', med, size=15, anchor='start')

@reg(44)
def q44(med):
    d = D(330, 330); x2, top, bot = 150, 40, 310; y1, y2 = 230, 300
    d.rect(x2, top, 160, bot - top, sw=1.8); d.line(20, y1, x2, y1, 1.6); d.line(20, y2, x2, y2, 1.6)
    for yy in (y1 + 13, y2 - 13):
        for i in range(6):
            x = 35 + i * 20; d.line(x - 4, yy - 4, x + 4, yy + 4, 1.2); d.line(x - 4, yy + 4, x + 4, yy - 4, 1.2)
    ym = (y1 + y2) / 2; r = (ym - 70) / 2; cy = ym - r
    d.line(20, ym, x2, ym, 1.4, '7 5'); d.arrowhead(60, ym, 0, 9); d.arrowhead(118, ym, 0, 9)
    d.line(x2 - 4, ym - 6, x2 + 4, ym - 6, 1.4); d.line(x2 - 4, ym + 6, x2 + 4, ym + 6, 1.4)
    d.raw(f'<path d="M{x2},{ym} A{r},{r} 0 0 0 {x2},{cy-r}" fill="none" stroke="#111" stroke-width="1.4" stroke-dasharray="7 5"/>')
    for a in (-60, 0, 60):
        t = math.radians(a); d.arrowhead(x2 + r * math.cos(t), cy - r * math.sin(t), -90 - a, 9)
    region(d, 85, y1 - 10, 'I', med); region(d, x2 + 80, top - 10, 'II', med)
    save(med, 44, 'diagram', d)

@reg(45)
def q45(med):
    d = D(300, 330); d.raw(PATS); bx1, bx2, ws, bb = 30, 270, 190, 310
    d.raw(f'<rect x="{bx1+2}" y="{ws}" width="{bx2-bx1-4}" height="{bb-ws-10}" fill="url(#wat)"/>')
    d.raw(f'<path d="M{bx1-6},{ws-28} Q{bx1},{ws-24} {bx1},{ws-14} L{bx1},{bb-12} Q{bx1},{bb} {bx1+12},{bb} L{bx2-12},{bb} Q{bx2},{bb} {bx2},{bb-12} L{bx2},{ws-14} Q{bx2},{ws-24} {bx2+6},{ws-28}" fill="none" stroke="#111" stroke-width="1.8"/>')
    d.line(bx1, ws, bx2, ws, 1.4); tx = 150
    d.raw(f'<rect x="{tx-6}" y="{ws-35}" width="12" height="{35+70}" fill="white"/>')
    d.raw(f'<rect x="{tx-4}" y="{ws-35}" width="8" height="{35+70}" fill="url(#wat)"/>')
    d.line(tx - 6, 30, tx - 6, ws + 70, 1.6); d.line(tx + 6, 30, tx + 6, ws + 70, 1.6)
    dim(d, tx - 40, 30, ws); d.text(tx - 48, 115, '40 mm', size=16, anchor='end')
    dim(d, tx + 30, ws - 35, ws, 1.2, 8); d.text(tx + 40, ws - 12, '8 mm', size=16, anchor='start')
    d.line(tx, 30, tx, 30, 1)
    save(med, 45, 'diagram', d)

ICE = ('<pattern id="ice" width="12" height="12" patternUnits="userSpaceOnUse">'
       '<ellipse cx="6" cy="6" rx="4.5" ry="3.5" fill="none" stroke="#111" stroke-width="1"/></pattern>')

@reg(46)
def q46(med):
    d = D(460, 330); d.raw(PATS.replace('</defs>', ICE + '</defs>'))
    def bath(x1, x2, y1, y2, pat):
        d.raw(f'<rect x="{x1}" y="{y1}" width="{x2-x1}" height="{y2-y1}" rx="8" fill="url(#{pat})" stroke="#111" stroke-width="1.8"/>')
    bath(120, 200, 50, 310, 'ice'); bath(290, 370, 50, 310, 'wat')
    ya, yb, yc = 150, 260, 110   # 0 degC column top, capillary level, 40 degC column top
    for x, yt in ((160, ya), (330, yc)):
        d.raw(f'<rect x="{x-14}" y="30" width="28" height="{yb-22}" fill="white" stroke="none"/>')
        d.raw(f'<rect x="{x-12}" y="{yt}" width="24" height="{yb-yt+2}" fill="url(#oil)"/>')
        d.line(x - 14, 30, x - 14, yb + 8, 1.6); d.line(x + 14, 30, x + 14, yb - 4, 1.6); d.line(x - 12, yt, x + 12, yt, 1.2)
    d.raw(f'<rect x="146" y="{yb-4}" width="198" height="12" fill="white"/><rect x="146" y="{yb-2}" width="198" height="8" fill="url(#oil)"/>')
    d.line(146, yb + 8, 344, yb + 8, 1.6); d.line(174, yb - 4, 316, yb - 4, 1.6); d.line(344, yb + 8, 344, 30, 1.6); d.line(316, yb - 4, 316, 30, 1.6)
    d.text(160, 22, it('T') + sub('1'), size=18); d.text(330, 22, it('T') + sub('2'), size=18)
    for y, a, b in [(ya, 90, 210), (yb, 90, 400), (yc, 260, 380)]: d.line(a, y, b, y, 1.1, '2 3')
    d.line(a := 90, ya, 316, ya, 1.1, '2 3')
    dim(d, 100, ya, yb); d.text(92, (ya + yb) / 2 + 6, '80 cm', size=16, anchor='end')
    dim(d, 380, yc, ya, 1.2, 8); d.text(390, (yc + ya) / 2 + 6, '1·6 cm', size=16, anchor='start')
    d.arrow(240, 200, 166, 200, 1.3, 9); d.text(244, 206, '0 °C', size=16, anchor='start')
    d.arrow(420, 220, 336, 220, 1.3, 9); d.text(424, 226, '40 °C', size=16, anchor='start')
    save(med, 46, 'diagram', d)

@reg(47)
def q47(med):
    d = D(560, 190); yt, yb, x0, s = 50, 150, 50, 95
    d.dot(x0, yt, 3.5); d.dot(x0, yb, 3.5); d.text(x0 - 10, yt + 6, it('A'), size=18, anchor='end'); d.text(x0 - 10, yb + 6, it('B'), size=18, anchor='end')
    for i in range(4):
        a, b = x0 + i * s, x0 + (i + 1) * s
        d.resistor(a, yt, b, yt, length=30, amp=5); d.resistor(a, yb, b, yb, length=30, amp=5)
        d.text((a + b) / 2, yt - 14, '1 Ω', size=16); d.text((a + b) / 2, yb + 28, '1 Ω', size=16)
        d.resistor(b, yt, b, yb, length=34, amp=5); d.text(b + 10, 106, '1 Ω', size=16, anchor='start'); d.dot(b, yt, 3); d.dot(b, yb, 3)
    xe = x0 + 4 * s; d.line(xe, yt, xe + 40, yt, 1.3, '6 5'); d.line(xe, yb, xe + 40, yb, 1.3, '6 5')
    d.arrow(xe + 50, 100, xe + 85, 100, 1.4, 10); d.text(xe + 100, 106, '∞', size=20)
    save(med, 47, 'diagram', d)

@reg(48)
def q48(med):
    d = D(330, 310); cx, cy, R = 165, 160, 110
    d.circle(cx, cy, R, sw=1.4, fill='none'); d.b[-1] = d.b[-1].replace('/>', ' stroke-dasharray="7 6"/>')
    P = [(cx + R * math.cos(math.radians(a)), cy - R * math.sin(math.radians(a))) for a in (90, 210, 330)]
    for i in range(3):
        d.line(*P[i], *P[(i + 1) % 3], 1.3, '6 5'); d.line(cx, cy, *P[i], 1.3, '6 5'); d.dot(*P[i], 6)
    d.text(P[0][0], P[0][1] - 14, it('m'), size=19); d.text(P[1][0] - 16, P[1][1] + 14, it('m'), size=19, anchor='end'); d.text(P[2][0] + 16, P[2][1] + 14, it('m'), size=19, anchor='start')
    d.text(118, 112, it('a'), size=18); d.text(212, 112, it('a'), size=18); d.text(cx, P[1][1] + 22, it('a'), size=18)
    for a0 in (80, 200):
        a1 = a0 - 30; r2 = R + 14
        x0, y0 = cx + r2 * math.cos(math.radians(a0)), cy - r2 * math.sin(math.radians(a0)); x1, y1 = cx + r2 * math.cos(math.radians(a1)), cy - r2 * math.sin(math.radians(a1))
        d.raw(f'<path d="M{x0:.1f},{y0:.1f} A{r2},{r2} 0 0 1 {x1:.1f},{y1:.1f}" fill="none" stroke="#111" stroke-width="1.6"/>')
        d.arrowhead(x1, y1, -a1 + 180 + 90 - 180, 10)
    save(med, 48, 'diagram', d)

def hblock(d, x, y, w, h, lab, cid):
    d.rect(x, y, w, h, sw=1.8)
    d.raw(f'<clipPath id="{cid}"><rect x="{x}" y="{y}" width="{w}" height="{h}"/></clipPath><g clip-path="url(#{cid})">' +
          ''.join(f'<line x1="{x+i}" y1="{y+h}" x2="{x+i+h}" y2="{y}" stroke="#111" stroke-width="1"/>' for i in range(-h, w + 10, 14)) + '</g>')
    d.raw(f'<rect x="{x+w/2-9}" y="{y+h/2-12}" width="18" height="22" fill="white"/>'); d.text(x + w / 2, y + h / 2 + 7, it(lab), size=17)

def hspring(d, x1, x2, y, cap):
    n, r = 4, 11; pts = [(x1, y)]
    a, b = x1 + 8, x2 - 8
    for i in range(n * 30 + 1):
        t = i / 30 * 2 * math.pi; pts.append((a + (b - a - 2 * r * 0.4) * i / (n * 30) + r * 0.4 * (1 - math.cos(t)), y - r * math.sin(t)))
    pts.append((x2, y)); d.poly(pts, w=1.4)
    d.line(cap, y - 9, cap, y + 9, 1.6)

@reg(49)
def q49(med):
    d = D(610, 170); gy = 150
    d.line(110, gy, 530, gy, 1.6)
    hblock(d, 140, gy - 70, 50, 70, 'A', 'c49a'); hblock(d, 400, gy - 80, 80, 80, 'B', 'c49b')
    hspring(d, 190, 245, gy - 40, 245); hspring(d, 345, 400, gy - 40, 345)
    d.text(130, gy - 38, it('m') + sub('A') + ' = 2 kg', size=18, anchor='end'); d.text(490, gy - 56, it('m') + sub('B') + ' = 6 kg', size=18, anchor='start')
    d.arrow(160, 30, 200, 30, 1.6, 10); d.text(206, 36, '2 m s' + sup('−1'), size=18, anchor='start')
    save(med, 49, 'diagram', d)

@reg(50)
def q50(med):
    d = D(480, 340); d.raw(PATS); w, h, sk = 22, 210, 12; xs = [190, 245, 300, 355, 410]; yb = 290
    for x, k in zip(xs, 'PQRST'):
        d.poly([(x, yb), (x, yb - h), (x + w, yb - h - sk), (x + w, yb - sk)], close=True, fill='url(#oil)', w=1.6)
        d.text(x + w + 6, yb + 14, it(k), size=17, anchor='start')
    d.line(xs[1] + w - 2, 25, xs[1] + w - 2, yb - h - sk + 2, 1.6); d.dot(xs[1] + w - 2, 25, 4); d.text(xs[1] + w - 2, 16, it('X'), size=17)
    d.line(xs[2] + 4, 25, xs[2] + 4, yb - h - 2, 1.6); d.dot(xs[2] + 4, 25, 4); d.text(xs[2] + 4, 16, it('Y'), size=17)
    for p in [(xs[1] + w - 2, yb - h - sk + 2), (xs[2] + 4, yb - h - 2), (xs[4] + w - 4, yb - h - sk + 4), (xs[0] + 4, yb - 2), (xs[3] + w - 4, yb - sk + 2)]: d.dot(*p, 3.5)
    d.raw(f'<path d="M{xs[2]+4},{yb-h-2} C{xs[2]+40},{yb-h-60} {xs[4]},{yb-h-60} {xs[4]+w-4},{yb-h-sk+4}" fill="none" stroke="#111" stroke-width="1.6"/>')
    d.raw(f'<path d="M{xs[0]+4},{yb-2} C{xs[0]+40},{yb+50} {xs[3]},{yb+40} {xs[3]+w-4},{yb-sk+2}" fill="none" stroke="#111" stroke-width="1.6"/>')
    yd = yb - h - 26; d.arrow(xs[0] + 30, yd, xs[0] + w, yd, 1.3, 8); d.arrow(xs[1] - 6, yd, xs[1] + w - 4, yd, 1.3, 8)
    d.raw(f'<rect x="{xs[0]+w+2}" y="{yd-12}" width="20" height="22" fill="white"/>'); d.text(xs[0] + w + 12, yd + 6, it('d'), size=17)
    ntext(d, 120, 160, W('area', med), med, size=16, anchor='end'); d.text(124, 160, it('A'), size=18, anchor='start'); d.arrow(142, 154, xs[0] - 2, 154, 1.3, 10)
    save(med, 50, 'diagram', d)

if __name__ == '__main__':
    qs = [int(a) for a in sys.argv[2:]] or sorted(R)
    for q in qs: R[q](sys.argv[1])
