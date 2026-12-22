"""Generator for the 2019 Paper I (new syllabus) pictures, read by hand (ADR-0039).

The questions are in content/papers/2019.json; each function here draws one question's
diagram and picture options, measured against the scan, under ../2019/<medium>/qNN/.
Run:  python3 -I tools/draw_2019.py ta 5 8
"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from svglib import *
from shape import outline_native
from draw_2026 import ntext, FAM, spring, ground
from draw_2025 import gaxes, curve, dim, charge
from draw_2024 import hatch_ground
from draw_2022 import res_lab, mid_head
from draw_2020 import vtext, hatch_ellipse, PATS

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '2019')
R = {}
WORDS = {
    'level': {'ta': 'மட்டம்', 'si': 'මට්ටම'},
    'equi': {'ta': 'சமவழுத்த', 'si': 'සමවිභව'},
    'equi2': {'ta': 'மேற்பரப்புகள்', 'si': 'පෘෂ්ඨ'},
    'eye': {'ta': 'கண்', 'si': 'ඇස'},
    'vel': {'ta': 'வேகம்', 'si': 'ප්‍රවේගය'},
    'time': {'ta': 'நேரம்', 'si': 'කාලය'},
    'metal': {'ta': 'உலோகத் துண்டு', 'si': 'ලෝහ කැබැල්ල'},
    'wood': {'ta': 'மரக் குற்றி', 'si': 'ලී කුට්ටිය'},
    'wlevel': {'ta': 'நீர் மட்டம்', 'si': 'ජල මට්ටම'},
    'disp': {'ta': 'இடப்பெயர்ச்சி', 'si': 'විස්ථාපනය'},
    'car1': {'ta': 'கார் 1', 'si': '1 මෝටර් රථය'},
    'car2': {'ta': 'கார் 2', 'si': '2 මෝටර් රථය'},
        'vsrc2': {'ta': '(புறமாற்றத்தக்கது)', 'si': '(ප්‍රතිවර්ත කළ හැකි)'},
}
def W(k, med): return WORDS[k][med]
def save(med, q, name, d):
    p = f'{OUT}/{med}/q{q:02d}'; os.makedirs(p, exist_ok=True)
    open(f'{p}/{name}.svg', 'w').write(outline_native(d.svg()))
def reg(q):
    def f(fn): R[q] = fn; return fn
    return f
def mixed(d, x, y, parts, med, size=16, anchor='start'):
    """A label of Latin and native pieces: parts is a list of (text, native?) drawn left to right.
    Widths are estimated, so keep pieces short."""
    w = [len(t) * size * (0.62 if nat else 0.5) for t, nat in parts]
    x0 = x - (sum(w) if anchor == 'end' else sum(w) / 2 if anchor == 'middle' else 0)
    for (t, nat), wi in zip(parts, w):
        (ntext(d, x0, y, t, med, size=size, anchor='start') if nat else d.text(x0, y, t, size=size + 1, anchor='start'))
        x0 += wi + size * 0.25
def cap_h(d, x, y, gap=7, h=24):
    """Capacitor on a horizontal wire: the wire is cut by the caller around x."""
    d.raw(f'<rect x="{x-gap/2}" y="{y-3}" width="{gap}" height="6" fill="white"/>')
    d.line(x - gap / 2, y - h / 2, x - gap / 2, y + h / 2, 2); d.line(x + gap / 2, y - h / 2, x + gap / 2, y + h / 2, 2)
def cell_pm(d, x, y, signs=True):
    """Cell on a horizontal wire, long (+) plate left, with + and - marks above."""
    d.raw(f'<rect x="{x-4}" y="{y-3}" width="8" height="6" fill="white"/>')
    d.cell(x, y, gap=7, long=24, short=12)
    if signs: d.text(x - 12, y - 8, '+', size=15); d.text(x + 12, y - 8, '−', size=15)

@reg(5)
def q5(med):
    shapes = {
        1: lambda u: 0.9 * (0.12 / (u + 0.12)) / (0.12 / 0.16) if u > 0.04 else None,
        2: lambda u: -0.9 * (0.12 / (u + 0.12)) / (0.12 / 0.16) if u > 0.04 else None,
        3: lambda u: 0.75 * (1 - (u / 0.78) ** 2),
        4: lambda u: -0.62 * (1 - (u / 0.82) ** 2) if u < 0.82 else 0.62 * ((u / 0.82) ** 2 - 1) * 0.35,
        5: lambda u: 0.6,
    }
    for k, f in shapes.items():
        d = D(200, 200); ox, oy, w, h = 46, 105, 136, 85
        d.line(ox, oy + h, ox, oy - h + 10, 1.8); d.arrowhead(ox, oy - h, -90, 11)
        d.arrow(ox, oy, ox + w, oy, 1.8, 11)
        d.text(ox + 8, oy - h + 8, it('V') + '(' + it('r') + ')', size=17, anchor='start')
        d.text(ox + w + 4, oy + 6, it('r'), size=18, anchor='start'); d.text(ox - 8, oy + 6, '0', size=17, anchor='end')
        pts = []
        for i in range(121):
            u = i / 120 * 0.95; v = f(u)
            if v is None: continue
            pts.append((ox + 6 + u * (w - 20), oy - v * (h - 10)))
        d.poly(pts, w=1.9)
        save(med, 5, f'option-{k}', d)

@reg(8)
def q8(med):
    d = D(240, 230); cx, cy, r = 115, 96, 82
    d.circle(cx, cy, r, sw=1.9, fill='none')
    d.line(cx, cy, cx + r, cy, 1.3, '4 4'); d.line(cx, cy, cx, cy + r, 1.3, '4 4')
    d.poly([(cx, cy + 10), (cx + 10, cy + 10), (cx + 10, cy)], w=1.2)
    d.text(cx - 4, cy - 8, it('O'), size=18, anchor='end'); d.text(cx + r + 8, cy + 6, it('B'), size=18, anchor='start')
    d.text(cx + 8, cy + r + 18, it('A'), size=18, anchor='start')
    a = math.radians(215); px, py = cx + r * math.cos(a), cy - r * math.sin(a); d.dot(px, py, 3.5)
    tx, ty = -math.sin(a), -math.cos(a)   # tangent for anticlockwise motion (screen y down)
    d.arrow(px, py, px + 62 * tx, py + 62 * ty, 1.6, 10); d.text(px + 62 * tx - 16, py + 62 * ty + 2, it('v'), size=18)
    save(med, 8, 'diagram', d)
    def base(lab_v, k, up_left=True, flipped=False):
        d = D(170, 130)
        if k == 1:
            d.arrow(80, 110, 80, 20, 1.8, 11); d.text(90, 72, it('v'), size=19, anchor='start')
        elif k == 2:
            d.arrow(125, 65, 40, 65, 1.8, 11); d.text(82, 52, it('v'), size=19)
        elif not flipped:
            bx, by = 115, 100; tx, ty = 55, 40
            d.line(20, by, bx, by, 1.4); d.arrow(bx, by, tx, ty, 1.8, 11)
            d.raw(f'<path d="M{bx-24},{by} A24,24 0 0 1 {bx-24*math.cos(math.radians(45)):.1f},{by-24*math.sin(math.radians(45)):.1f}" fill="none" stroke="#111" stroke-width="1.2"/>')
            d.text(bx - 42, by - 6, '45°', size=15)
            d.text(tx + 26, ty - 4, lab_v, size=19, anchor='start')
        else:
            sx, sy = 45, 35; ex, ey = 105, 95
            d.line(sx, sy, 150, sy, 1.4); d.arrow(sx, sy, ex, ey, 1.8, 11)
            d.raw(f'<path d="M{sx+24},{sy} A24,24 0 0 1 {sx+24*math.cos(math.radians(45)):.1f},{sy+24*math.sin(math.radians(45)):.1f}" fill="none" stroke="#111" stroke-width="1.2"/>')
            d.text(sx + 44, sy + 20, '45°', size=15, anchor='start')
            d.text(ex - 32, ey + 4, lab_v, size=19, anchor='end')
        return d
    r2v = '√2' + it('v')
    for k, lab, fl in [(1, None, False), (2, None, False), (3, it('v'), False), (4, r2v, False), (5, r2v, True)]:
        save(med, 8, f'option-{k}', base(lab, k, flipped=fl))

@reg(10)
def q10(med):
    d = D(230, 150)
    for n, y in ((3, 30), (2, 60), (1, 120)):
        d.line(40, y, 180, y, 1.6)
        if med == 'ta': mixed(d, 44, y - 6, [(W('level', med), True), (str(n), False)], med, size=15)
        else: mixed(d, 44, y - 6, [(str(n), False), (W('level', med), True)], med, size=15)
        d.text(186, y + 12, it('E') + sub(str(n)), size=18, anchor='start')
    save(med, 10, 'diagram', d)

@reg(16)
def q16(med):
    d = D(380, 80); y, h = 20, 12
    d.rect(30, y, 170, h, sw=1.6); d.rect(200, y, 150, h, sw=1.6)
    d.raw(f'<clipPath id="c16"><rect x="200" y="{y}" width="150" height="{h}"/></clipPath><g clip-path="url(#c16)">' +
          ''.join(f'<line x1="{x}" y1="{y+h}" x2="{x+h}" y2="{y}" stroke="#111" stroke-width="1.1"/>' for x in range(196, 352, 7)) + '</g>')
    d.text(115, y + h + 30, it('A'), size=19); d.text(275, y + h + 30, it('B'), size=19)
    save(med, 16, 'diagram', d)

@reg(17)
def q17(med):
    d = D(300, 300); x0, y0, a = 50, 70, 90
    labs = [['+' + it('q'), '+3' + it('q'), '+' + it('q')], ['+' + it('q'), None, '−' + it('q')], ['+' + it('q'), '+3' + it('q'), '+' + it('q')]]
    for i in range(3):
        for j in range(3):
            x, y = x0 + j * a, y0 + i * a
            if labs[i][j] is None:
                d.dot(x, y, 2.5); d.text(x, y + 24, it('A'), size=18); continue
            d.dot(x, y, 5); d.text(x, y + 24, labs[i][j], size=18)
    yt = 28
    for j in range(2):
        xa, xb = x0 + j * a, x0 + (j + 1) * a
        d.arrow(xa + 30, yt, xa + 2, yt, 1.3, 9); d.arrow(xb - 30, yt, xb - 2, yt, 1.3, 9); d.text((xa + xb) / 2, yt + 6, it('a'), size=18)
    xr = x0 + 2 * a + 26
    for i in range(2):
        ya, yb = y0 + i * a, y0 + (i + 1) * a
        dim(d, xr, ya + 2, yb - 2); d.raw(f'<rect x="{xr-8}" y="{(ya+yb)/2-12}" width="16" height="22" fill="white"/>'); d.text(xr, (ya + yb) / 2 + 6, it('a'), size=18)
    save(med, 17, 'diagram', d)

@reg(18)
def q18(med):
    def rails(d, xl, xr, ys):
        d.line(xl, ys[0], xl, ys[-1], 1.8); d.line(xr, ys[0], xr, ys[-1], 1.8)
        for y in ys: d.line(xl, y, xr, y, 1.8)
    W_, H_ = 220, 200; xl, xr = 30, 190
    # (1) three capacitors in series, two cells in series
    d = D(W_, H_); rails(d, xl, xr, [50, 150])
    for x in (70, 110, 150): cap_h(d, x, 50)
    for x in (75, 145): cell_pm(d, x, 150)
    save(med, 18, 'option-1', d)
    # (2) three capacitors in series, two cells in parallel
    d = D(W_, H_); rails(d, xl, xr, [40, 105, 160])
    for x in (70, 110, 150): cap_h(d, x, 40)
    for y in (105, 160): cell_pm(d, 110, y)
    save(med, 18, 'option-2', d)
    # (3) three capacitors in parallel, two cells in series
    d = D(W_, H_); xl3, xr3 = 60, 160; rails(d, xl3, xr3, [30, 70, 110, 160])
    for y in (30, 70, 110): cap_h(d, 110, y)
    for x in (88, 132): cell_pm(d, x, 160)
    save(med, 18, 'option-3', d)
    # (4) three capacitors in parallel, two cells in parallel
    d = D(W_, H_); rails(d, xl3, xr3, [20, 55, 95, 135, 175])
    for y in (20, 55, 95): cap_h(d, 110, y)
    for y in (135, 175): cell_pm(d, 110, y)
    save(med, 18, 'option-4', d)
    # (5) two capacitors in series parallel with one, two cells in series
    d = D(W_, H_); rails(d, xl, xr, [40, 100, 160])
    for x in (75, 145): cap_h(d, x, 40)
    cap_h(d, 110, 100)
    for x in (75, 145): cell_pm(d, x, 160)
    save(med, 18, 'option-5', d)

@reg(20)
def q20(med):
    d = D(300, 330); cx, cy = 150, 160; ro, ri, k, th = 115, 72, 0.42, 34
    d.line(cx, 300, cx, cy + ri * k - 2, 1.8)            # wire below the ring (front)
    # ring: outer wall, top surface and inner rim; windings as radial lines and wall lines
    d.raw(f'<path d="M{cx-ro},{cy} L{cx-ro},{cy+th} A{ro},{ro*k} 0 0 0 {cx+ro},{cy+th} L{cx+ro},{cy}" fill="white" stroke="#111" stroke-width="1.8"/>')
    d.raw(f'<ellipse cx="{cx}" cy="{cy}" rx="{ro}" ry="{ro*k}" fill="white" stroke="#111" stroke-width="1.8"/>')
    d.raw(f'<ellipse cx="{cx}" cy="{cy}" rx="{ri}" ry="{ri*k}" fill="white" stroke="#111" stroke-width="1.6"/>')
    d.raw(f'<path d="M{cx-ri},{cy} A{ri},{ri*k} 0 0 1 {cx+ri},{cy} L{cx+ri},{cy+th*0.55} A{ri},{ri*k} 0 0 0 {cx-ri},{cy+th*0.55} Z" fill="white" stroke="none"/>')
    d.raw(f'<path d="M{cx-ri},{cy} L{cx-ri},{cy+th*0.55} M{cx+ri},{cy} L{cx+ri},{cy+th*0.55}" stroke="#111" stroke-width="1.2" fill="none"/>')
    d.raw(f'<path d="M{cx-ri},{cy+th*0.55} A{ri},{ri*k} 0 0 0 {cx+ri},{cy+th*0.55}" fill="none" stroke="#111" stroke-width="1.2"/>')
    for i in range(36):
        a = 2 * math.pi * i / 36; c, sn = math.cos(a), math.sin(a)
        d.line(cx + ri * c, cy + ri * k * sn, cx + ro * c, cy + ro * k * sn, 0.9)
        if sn > 0.05: d.line(cx + ro * c, cy + ro * k * sn, cx + ro * c, cy + ro * k * sn + th, 0.9)
    # cross-section patch on the front wall
    a0, a1 = math.radians(112), math.radians(122)
    pts = [(cx + ro * math.cos(a), cy + ro * k * math.sin(a)) for a in (a0, a1)]
    d.poly([pts[0], pts[1], (pts[1][0], pts[1][1] + th), (pts[0][0], pts[0][1] + th)], w=1.2, close=True, fill='#555')
    d.line(70, 290, pts[0][0] - 4, pts[0][1] + th / 2, 1.2); d.dot(pts[0][0] - 2, pts[0][1] + th / 2, 2.5)
    d.text(62, 300, it('A'), size=19, anchor='end')
    # wire above the ring, current arrow, radius arrow
    d.line(cx, cy - ri * k + 2, cx, 50, 1.8); d.arrowhead(cx, 22, -90, 13); d.line(cx, 50, cx, 30, 1.8)
    d.line(cx, cy - 4, cx, cy + ri * k - 2, 1.8)
    d.text(cx + 12, 34, it('i'), size=20, anchor='start')
    d.arrow(cx, 300, cx + ro + 10, 300, 1.4, 10); d.text(cx + 30, 322, it('R'), size=18)
    save(med, 20, 'diagram', d)

@reg(21)
def q21(med):
    d = D(470, 200)
    d.raw('<path d="M30,45 Q150,0 270,45" fill="none" stroke="#111" stroke-width="1.4" stroke-dasharray="2 4"/>')
    d.raw('<path d="M30,140 Q150,205 270,140" fill="none" stroke="#111" stroke-width="1.4" stroke-dasharray="2 4"/>')
    d.dot(95, 30, 3.5); d.text(95, 18, it('A'), size=18); d.dot(210, 30, 3.5); d.text(210, 18, it('C'), size=18)
    d.dot(150, 172, 3.5); d.text(150, 196, it('B'), size=18)
    d.arrow(330, 85, 278, 48, 1.6, 11); d.arrow(330, 105, 278, 140, 1.6, 11)
    ntext(d, 340, 92, W('equi', med), med, size=15, anchor='start'); ntext(d, 340, 114, W('equi2', med), med, size=15, anchor='start')
    save(med, 21, 'diagram', d)

@reg(25)
def q25(med):
    d = D(300, 290); cx, cy = 150, 130
    # outer arm of the spiral, an inner circle and the eye
    pts = []
    for i in range(121):
        t = math.radians(-60 + 300 * i / 120); r = 112 - 0.05 * (300 * i / 120)
        pts.append((cx + r * math.cos(t), cy - r * math.sin(t)))
    d.poly(pts, w=1.7)
    d.circle(cx, cy, 40, sw=1.6, fill='none'); d.circle(cx, cy, 11, sw=1.5, fill='none')
    a = math.radians(205); d.arrow(cx + 2, cy, cx + 104 * math.cos(a), cy - 104 * math.sin(a), 1.4, 10); d.arrowhead(cx, cy, 25, 9)
    d.raw(f'<g transform="rotate(-27 {cx-55} {cy+18})">'); d.text(cx - 55, cy + 14, '80 km', size=16); d.raw('</g>')
    a = math.radians(40); d.arrow(cx, cy, cx + 40 * math.cos(a), cy - 40 * math.sin(a), 1.3, 8)
    d.raw(f'<g transform="rotate(-40 {cx+60} {cy-40})">'); d.text(cx + 60, cy - 36, '40 km', size=16); d.raw('</g>')
    d.line(cx + 6, cy + 6, 235, 210, 1.3); ntext(d, 240, 228, W('eye', med), med, size=16, anchor='start')
    save(med, 25, 'diagram', d)

@reg(27)
def q27(med):
    d = D(260, 220); cx, cy, rx, ry = 120, 140, 100, 38
    d.raw(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="none" stroke="#111" stroke-width="1.8"/>')
    d.line(cx, 40, cx, 215, 1.3, '5 4'); d.dot(cx, cy, 3); d.dot(cx, 30, 3.5)
    d.text(cx - 10, 36, it('P'), size=19, anchor='end')
    d.line(cx + 8, 34, cx + 8, cy - 8, 1.3); d.arrowhead(cx + 8, 30, -90, 9); d.arrowhead(cx + 8, cy, 90, 9)
    d.text(cx + 16, 80, it('d'), size=18, anchor='start')
    d.arrow(cx, cy, cx - rx + 2, cy + 8, 1.3, 10); d.text(cx - 50, cy - 2, it('r'), size=18)
    save(med, 27, 'diagram', d)

@reg(29)
def q29(med):
    d = D(310, 280); cx, cy = 130, 120
    d.circle(cx, cy, 100, sw=1.7, fill='none'); d.circle(cx, cy, 55, sw=1.7, fill='none')
    d.arrow(cx, cy, cx, cy - 98, 1.4, 10); d.text(cx - 8, cy - 70, it('R'), size=18, anchor='end')
    a = math.radians(40); d.arrow(cx, cy, cx + 53 * math.cos(a), cy - 53 * math.sin(a), 1.4, 9); d.text(cx + 10, cy - 30, it('r'), size=17)
    d.line(cx, cy, cx + 145, cy, 1.2, '6 5'); d.arrowhead(cx + 155, cy, 0, 10); d.text(cx + 162, cy + 6, it('x'), size=18, anchor='start')
    d.dot(cx, cy + 55, 3); d.line(cx, cy + 55, cx, cy + 135, 1.5); d.raw(f'<circle cx="{cx}" cy="{cy+138}" r="3" fill="white" stroke="#111" stroke-width="1.4"/>')
    d.text(cx + 8, cy + 156, it('V'), size=18, anchor='start')
    a = math.radians(-35); gx, gy = cx + 100 * math.cos(a), cy - 100 * math.sin(a); d.dot(gx, gy, 3)
    d.line(gx, gy, gx + 40, gy, 1.5); d.line(gx + 40, gy, gx + 40, gy + 16, 1.5); ground(d, gx + 40, gy + 16)
    save(med, 29, 'diagram', d)
    def panel(k):
        d = D(240, 170); ox, oy, xr, xR, top = 40, 140, 90, 175, 30
        d.arrow(ox, oy, ox, 14, 1.8, 11); d.arrow(ox, oy, ox + 170, oy, 1.8, 11)
        d.text(ox - 6, 26, it('E'), size=18, anchor='end'); d.text(ox + 174, oy + 6, it('x'), size=18, anchor='start')
        d.text(ox - 8, oy + 6, '0', size=17, anchor='end'); d.text(xr, oy + 20, it('r'), size=17); d.text(xR, oy + 20, it('R'), size=17)
        f = lambda x, end: oy - (oy - top) * ((xr / x) ** 2 - end) / (1 - end)
        if k in (1, 2, 3): d.line(ox, oy, xr, oy, 2.2)
        if k == 1:
            d.line(xr, oy, xr, top, 1.2, '4 4'); curve(d, lambda x: f(x, (xr / xR) ** 2), xr, xR, 60, 1.9)
        if k == 2:
            d.line(xr, oy, xr, top, 1.2, '4 4'); curve(d, lambda x: oy - (oy - top) * (xr / x) ** 2, xr, xR, 60, 1.9)
            d.line(xR, oy, xR, oy - (oy - top) * (xr / xR) ** 2, 1.2, '3 3')
        if k == 3:
            d.line(xr, oy, xr, top, 1.2, '4 4'); d.line(xR, oy, xR, top, 1.2, '4 4'); d.line(xr, top, xR, top, 1.9)
        if k == 4:
            d.line(ox, oy, xr, top, 1.9); d.line(xr, oy, xr, top, 1.2, '4 4'); curve(d, lambda x: f(x, (xr / xR) ** 2), xr, xR, 60, 1.9)
        if k == 5:
            d.line(ox, top, xr, top, 1.9); d.line(xr, oy, xr, top, 1.2, '4 4')
            curve(d, lambda x: oy - (oy - top) * (xr / x) ** 2, xr, xR, 60, 1.9); d.line(xR, oy, xR, oy - (oy - top) * (xr / xR) ** 2, 1.2, '3 3')
        if k in (1, 4): d.line(xR, oy, xR + 1, oy, 1)
        if k in (2, 3, 5): d.line(xR, oy, ox + 165, oy, 2.2)
        return d
    for k in range(1, 6): save(med, 29, f'option-{k}', panel(k))

@reg(30)
def q30(med):
    d = D(390, 250); ox, oy = 90, 200
    d.arrow(ox, oy, ox, 20, 1.8, 11); d.arrow(ox, oy, ox + 220, oy, 1.8, 11)
    d.text(ox, 14, it('P') + ' (N m' + sup('−2') + ')', size=17); d.text(ox + 224, oy + 6, it('V') + ' (m' + sup('3') + ')', size=17, anchor='start')
    xa, xc, yb, ya = 150, 260, 60, 150
    d.line(ox, yb, xa, yb, 1.2, '4 4'); d.line(ox, ya, xa, ya, 1.2, '4 4'); d.line(xa, ya, xa, oy, 1.2, '4 4'); d.line(xc, ya, xc, oy, 1.2, '4 4')
    d.rect(xa, yb, xc - xa, ya - yb, sw=1.8)
    mid_head(d, xa, ya, xa, yb, 0.5, 11); mid_head(d, xc, ya, xc, yb, 0.5, 11); mid_head(d, xa, yb, xc, yb, 0.55, 11); mid_head(d, xa, ya, xc, ya, 0.55, 11)
    d.text(ox - 6, yb + 6, '6 × 10' + sup('4'), size=16, anchor='end'); d.text(ox - 6, ya + 6, '2 × 10' + sup('4'), size=16, anchor='end')
    d.text(xa, oy + 24, '3 × 10' + sup('−3'), size=16); d.text(xc, oy + 24, '6 × 10' + sup('−3'), size=16)
    d.text(xa - 6, yb - 8, it('B'), size=18); d.text(xc + 6, yb - 8, it('C'), size=18)
    d.text(xa - 10, ya + 20, it('A'), size=18); d.text(xc + 12, ya + 6, it('D'), size=18, anchor='start')
    save(med, 30, 'diagram', d)

@reg(26)
def q26(med):
    d = D(560, 560)
    d.raw('<rect x="80" y="15" width="460" height="530" rx="22" fill="white" stroke="#111" stroke-width="2"/>')
    d.raw('<rect x="98" y="32" width="424" height="205" rx="16" fill="white" stroke="#111" stroke-width="1.6"/>')
    cx, cy = 310, 262
    def P(f, r): a = math.radians(140 - 100 * f); return cx + r * math.cos(a), cy - r * math.sin(a)
    def arc(r, w=1.4):
        (x0, y0), (x1, y1) = P(0, r), P(1, r)
        d.raw(f'<path d="M{x0:.1f},{y0:.1f} A{r},{r} 0 0 1 {x1:.1f},{y1:.1f}" fill="none" stroke="#111" stroke-width="{w}"/>')
    # ohm scale (outer): non-linear, infinity at the left
    ro = 190; arc(ro); rc = 23
    fo = lambda R_: 1 / (1 + R_ / rc)
    for R_ in [2000, 1000, 500, 300, 200, 150, 100, 70, 50, 40, 30, 25, 20, 15, 10, 8, 6, 5, 4, 3, 2, 1, 0]:
        big = R_ in (2000, 1000, 500, 200, 100, 50, 30, 20, 10, 5, 0)
        x0, y0 = P(fo(R_), ro); x1, y1 = P(fo(R_), ro + (11 if big else 6)); d.line(x0, y0, x1, y1, 1)
    for i in range(1, 40):
        f = fo(10) + (1 - fo(10)) * i / 40
        x0, y0 = P(f, ro); x1, y1 = P(f, ro + 4); d.line(x0, y0, x1, y1, 0.8)
    for R_, lab in [(1000, '1K'), (200, '200'), (100, '100'), (50, '50'), (30, '30'), (20, '20'), (10, '10'), (5, '5'), (0, '0')]:
        x, y = P(fo(R_), ro + 22); d.text(x, y + 5, lab, size=12)
    x, y = P(0, ro + 6); d.text(x - 6, y + 22, 'Ω', size=15, anchor='end'); x, y = P(1, ro + 6); d.text(x + 6, y + 22, 'Ω', size=15, anchor='start')
    # linear DCV-A / ACV-A scale (inner), 50 divisions, three rows of numbers
    ri = 160; arc(ri)
    for i in range(51):
        f = i / 50; x0, y0 = P(f, ri); x1, y1 = P(f, ri + (12 if i % 10 == 0 else 8 if i % 5 == 0 else 5)); d.line(x0, y0, x1, y1, 1)
    for row, (r, labs) in enumerate([(147, ['0', '2', '4', '6', '8', '10']), (131, ['0', '10', '20', '30', '40', '50']), (115, ['0', '50', '100', '150', '200', '250'])]):
        for i, lab in enumerate(labs):
            if row and i == 0: continue
            x, y = P(i / 5, r); d.text(x, y + 4, lab, size=11)
    x, y = P(0, 128); d.text(x - 12, y + 6, 'DCV·A', size=12, anchor='end'); d.text(x - 4, y + 24, 'ACV·A', size=12, anchor='end')
    x, y = P(1, 128); d.text(x + 12, y + 6, 'DCV·A', size=12, anchor='start'); d.text(x + 4, y + 24, 'ACV·A', size=12, anchor='start')
    # needle at 7 on the 0-10 row
    x, y = P(0.7, 186); d.line(cx + (x - cx) * 0.38, cy + (y - cy) * 0.38, x, y, 1.6); d.arrowhead(x, y, math.degrees(math.atan2(y - cy, x - cx)), 9)
    d.raw(f'<circle cx="{cx+(x-cx)*0.38:.1f}" cy="{cy+(y-cy)*0.38:.1f}" r="5" fill="white" stroke="#111" stroke-width="1.4"/>')
    # range selector
    sx, sy, sr = 350, 420, 42
    d.circle(sx, sy, sr, sw=1.8, fill='white')
    a = math.radians(212); ux, uy = math.cos(a), -math.sin(a)
    px, py = -uy, ux; L = sr + 14
    knob = [(sx - ux * 30 + px * 9, sy - uy * 30 + py * 9), (sx + ux * L + px * 9, sy + uy * L + py * 9), (sx + ux * L - px * 9, sy + uy * L - py * 9), (sx - ux * 30 - px * 9, sy - uy * 30 - py * 9)]
    d.poly(knob, w=1.5, close=True, fill='white')
    d.raw('<clipPath id="c26"><polygon points="' + ' '.join(f'{x:.1f},{y:.1f}' for x, y in knob) + '"/></clipPath><g clip-path="url(#c26)">' +
          ''.join(f'<line x1="{sx+ux*(t)-px*12:.1f}" y1="{sy+uy*(t)-py*12:.1f}" x2="{sx+ux*(t+6)+px*12:.1f}" y2="{sy+uy*(t+6)+py*12:.1f}" stroke="#111" stroke-width="1"/>' for t in range(-34, int(L) + 4, 4)) + '</g>')
    d.poly([(sx + ux * (L - 2) + px * 5, sy + uy * (L - 2) + py * 5), (sx + ux * (L - 2) - px * 5, sy + uy * (L - 2) - py * 5), (sx + ux * (L - 12), sy + uy * (L - 12))], w=1, close=True, fill='white')
    pos = [(-112, '10μA'), (-96, '10mA'), (-80, '200mA'), (-63, '500mA'), (-42, '2A'), (-17, '10V'), (3, '20V'), (22, '50V'), (41, '100V'), (60, '250V'),
           (79, '×10K'), (95, '×1K'), (111, '×100'), (127, '×10'), (143, '×1'), (165, '100V'), (183, '20V'), (198, '10V'), (213, '2V'), (232, '0·02V')]
    for ang, lab in pos:
        a = math.radians(ang); x, y = sx + 58 * math.cos(a), sy - 58 * math.sin(a); d.dot(x, y, 2)
        tx, ty = sx + 64 * math.cos(a), sy - 64 * math.sin(a); right = -90 < ang < 90
        d.raw(f'<g transform="rotate({-ang if right else 180-ang:.0f} {tx:.1f} {ty:.1f})">'); d.text(tx, ty + 4, lab, size=11, anchor='start' if right else 'end'); d.raw('</g>')
    for a0, a1, lab, la in [(-124, -55, 'DC·A', -88), (-8, 70, 'ACV', 30), (72, 152, 'OHMS', 112), (158, 240, 'DC·V', 225)]:
        r = 106; x0, y0 = sx + r * math.cos(math.radians(a0)), sy - r * math.sin(math.radians(a0)); x1, y1 = sx + r * math.cos(math.radians(a1)), sy - r * math.sin(math.radians(a1))
        d.raw(f'<path d="M{x0:.1f},{y0:.1f} A{r},{r} 0 0 0 {x1:.1f},{y1:.1f}" fill="none" stroke="#111" stroke-width="1.4"/>')
        a = math.radians(la); tx, ty = sx + 118 * math.cos(a), sy - 118 * math.sin(a)
        d.raw(f'<g transform="rotate({-90-la if la < 0 else 90-la if la < 180 else 270-la:.0f} {tx:.1f} {ty:.1f})">'); d.text(tx, ty + 4, lab, size=11); d.raw('</g>')
    # sockets and leads
    for y, lab in [(318, '2 A'), (400, '+V/mA/Ω'), (490, '− COM')]:
        d.circle(140, y, 10, sw=1.6); d.dot(140, y, 3); d.text(130 if y != 318 else 140, y + 28, lab, size=14, anchor='start' if y != 318 else 'middle')
        if y != 318:
            d.raw(f'<path d="M130,{y} C110,{y} 100,{y-14} 70,{y-14} M130,{y+3} C108,{y+3} 98,{y-10} 70,{y-10}" fill="none" stroke="#111" stroke-width="1.3"/>')
    save(med, 26, 'diagram', d)

def water(d, x, y, w, h, cid, dash=(10, 8), gap=12):
    """Liquid shown as rows of short dashes, clipped to the rectangle."""
    d.raw(f'<clipPath id="{cid}"><rect x="{x}" y="{y}" width="{w}" height="{h}"/></clipPath><g clip-path="url(#{cid})">')
    for j, yy in enumerate(range(int(y) + gap // 2, int(y + h), gap)):
        off = (j % 2) * (dash[0] + dash[1]) / 2
        d.line(x - off, yy, x + w + 20, yy, 1.1, f'{dash[0]} {dash[1]}')
    d.raw('</g>')

@reg(34)
def q34(med):
    d = D(300, 290); y0 = 100
    water(d, 20, y0, 260, 180, 'c34')
    d.line(20, y0, 280, y0, 1.4)
    tx1, tx2, top, bot = 128, 172, 20, 255
    d.raw(f'<path d="M{tx1},{top} L{tx1},{bot-22} A22,22 0 0 0 {tx2},{bot-22} L{tx2},{top}" fill="white" stroke="#111" stroke-width="1.9"/>')
    d.raw(f'<path d="M{tx1-6},{top-6} Q{tx1},{top-6} {tx1},{top+4} M{tx2+6},{top-6} Q{tx2},{top-6} {tx2},{top+4}" fill="none" stroke="#111" stroke-width="1.9"/>')
    d.circle(150, bot - 14, 10, sw=1.2, fill='#333')
    d.raw('<rect x="222" y="150" width="20" height="24" fill="white"/>'); d.text(232, 168, it('ρ'), size=20)
    save(med, 34, 'diagram', d)

def tank(d, x, y, w, h, cid, lean=0, side=1):
    """Water tank with a balloon on a string tied to the middle of the floor; lean tips the string."""
    d.rect(x, y, w, h, sw=1.6, fill='white'); water(d, x + 2, y + 2, w - 4, h - 4, cid, (6, 5), 9)
    fx, fy = x + w / 2, y + h
    bx, by = fx + lean * w * 0.32, y + 16
    d.raw(f'<line x1="{fx}" y1="{fy}" x2="{bx:.1f}" y2="{by+8:.1f}" stroke="#111" stroke-width="1.5"/>')
    d.circle(bx, by, 9, sw=1.5)

@reg(35)
def q35(med):
    d = D(640, 230)
    # truck with the tank in its box
    d.poly([(30, 60), (210, 60), (210, 190), (30, 190)], w=1.6, close=True)
    d.poly([(210, 75), (262, 75), (295, 128), (300, 190), (210, 190)], w=1.6, close=True)
    d.poly([(218, 85), (258, 85), (284, 128), (218, 128)], w=1.3, close=True)
    for x in (70, 255):
        d.circle(x, 192, 18, sw=1.6); d.circle(x, 192, 6, sw=1.3)
    tank(d, 110, 70, 64, 110, 'c35t')
    # velocity - time graph
    ox, oy = 340, 190
    d.arrow(ox, oy, ox, 25, 1.6, 10); d.arrow(ox, oy, ox + 210, oy, 1.6, 10)
    ntext(d, ox - 4, 20, W('vel', med), med, size=15, anchor='middle'); ntext(d, ox + 214, oy + 5, W('time', med), med, size=15, anchor='start')
    d.text(ox - 6, oy + 6, '0', size=15, anchor='end')
    p1, p2, p3 = ox + 45, ox + 150, ox + 190
    d.poly([(ox, oy), (p1, 50), (p2, 50), (p3, oy)], w=1.8)
    d.line(p1, 50, p1, oy, 1.1, '4 4'); d.line(p2, 50, p2, oy, 1.1, '4 4')
    for a, b, k in ((ox, p1, 1), (p1, p2, 2), (p2, p3, 3)):
        d.line(a + 4, oy + 12, b - 4, oy + 12, 1.1); d.arrowhead(a, oy + 12, 180, 7); d.arrowhead(b, oy + 12, 0, 7)
        d.text((a + b) / 2, oy + 32, it('t') + sub(str(k)), size=16)
    save(med, 35, 'diagram', d)
    leans = {1: (0, 0, 0), 2: (-1, 0, 1), 3: (-1, -1, -1), 4: (1, 0, -1), 5: (1, 1, 1)}
    for k, ls in leans.items():
        d = D(240, 140)
        for i, l in enumerate(ls):
            tank(d, 12 + i * 78, 12, 60, 96, f'c35{k}{i}', lean=l)
            d.text(42 + i * 78, 130, it('t') + sub(str(i + 1)), size=16)
        save(med, 35, f'option-{k}', d)

@reg(36)
def q36(med):
    opts = {1: (it('v'), None), 2: (None, ('', it('v'), '2')), 3: (('', it('v'), '2'), ('3', it('v'), '4')), 4: (('', it('v'), '3'), ('2', it('v'), '3')), 5: (('2', it('v'), '3'), ('5', it('v'), '6'))}
    def frac(d, x, y, f):
        if isinstance(f, str): d.text(x, y + 6, f, size=18); return
        n1, v, den = f; d.text(x, y - 2, n1 + v, size=16); d.line(x - 11, y + 2, x + 11, y + 2, 1.1); d.text(x, y + 19, den, size=16)
    for k, (left, right) in opts.items():
        d = D(330, 100); xs = [80, 135, 190, 245]; y = 66
        for x, lab in zip(xs, [it('m')] * 3 + ['2' + it('m')]):
            d.circle(x, y, 20, sw=1.6); d.text(x, y + 6, lab, size=17)
        if left:
            d.arrow(xs[0] + 6, 34, xs[0] - 26, 34, 1.5, 10); frac(d, xs[0] - 10, 16, left) if isinstance(left, str) else frac(d, xs[0] - 40, 30, left)
        if right:
            d.arrow(xs[3] - 6, 34, xs[3] + 26, 34, 1.5, 10); frac(d, xs[3] + 44, 30, right)
        save(med, 36, f'option-{k}', d)

@reg(37)
def q37(med):
    d = D(450, 260); xl, xr, yt, yb, xc = 70, 330, 30, 210, 230
    d.line(xl, yt, xr, yt, 1.8); d.text(xr + 6, yt + 6, it('V') + sub('CC') + ' = +5 V', size=16, anchor='start')
    d.line(xl, yt, xl, yb, 1.8); d.line(xl, yb, 330, yb, 1.8)
    d.resistor(xl, yt, xl, 140, n=6, amp=5, length=30); d.text(xl - 10, 90, '3·3 kΩ', size=15, anchor='end')
    d.resistor(xl, 140, xl, yb, n=6, amp=5, length=30); d.text(xl - 10, 166, '1·7 kΩ', size=15, anchor='end')
    d.raw(f'<rect x="{xl-1}" y="45" width="2" height="1"/>')
    d.dot(xl, 140, 3); d.resistor(xl, 140, 190, 140, n=6, amp=4, length=26); d.text(130, 128, it('R') + sub('B'), size=15)
    d.resistor(xc, yt, xc, 75, n=6, amp=4, length=26); d.dot(xc, yt, 3); d.text(xc + 10, 56, it('R') + sub('C'), size=15, anchor='start')
    # LED
    d.line(xc, 75, xc, 88, 1.8); d.circle(xc, 100, 12, sw=1.5)
    d.poly([(xc - 7, 94), (xc + 7, 94), (xc, 106)], w=1.3, close=True, fill='#111'); d.line(xc - 7, 106, xc + 7, 106, 1.5)
    d.line(xc, 112, xc, 120, 1.8)
    d.arrow(xc + 14, 100, xc + 30, 110, 1.2, 7); d.arrow(xc + 14, 108, xc + 30, 118, 1.2, 7); d.text(xc + 36, 112, '2 V, 10 mA', size=16, anchor='start')
    # npn transistor
    d.circle(xc - 6, 145, 22, sw=1.5); d.line(190, 145, xc - 14, 145, 1.8); d.line(xc - 14, 132, xc - 14, 158, 2.2)
    d.line(xc - 14, 138, xc, 124, 1.6); d.line(xc, 124, xc, 120, 1.8); d.line(xc - 14, 152, xc, 166, 1.6); d.arrowhead(xc, 166, 45, 8); d.line(xc, 166, xc, yb, 1.8)
    d.text(xc + 6, 128, it('C'), size=15, anchor='start'); d.text(xc - 22, 162, it('B'), size=15, anchor='end'); d.text(xc + 6, 180, it('E'), size=15, anchor='start')
    d.dot(xc, yb, 3); d.line(xc, yb, xc, yb + 14, 1.8); ground(d, xc, yb + 14)
    save(med, 37, 'diagram', d)

@reg(38)
def q38(med):
    d = D(430, 200); wl = 85
    water(d, 20, wl, 300, 110, 'c38')
    d.rect(110, 55, 100, 60, sw=1.7, fill='none'); d.raw('<rect x="111" y="86" width="98" height="28" fill="white"/>'); d.rect(110, 55, 100, 60, sw=1.7)
    d.line(20, wl, 110, wl, 1.5); d.line(210, wl, 330, wl, 1.5)
    d.rect(140, 43, 34, 12, sw=1.2, fill='#444')
    d.line(330, wl, 340, wl, 1.5)
    for (x1, y1, x2, y2, k, ty) in [(250, 30, 172, 47, 'metal', 34), (250, 55, 170, 72, 'wood', 59)]:
        d.arrow(x1, y1, x2, y2, 1.2, 8); ntext(d, x1 + 4, ty, W(k, med), med, size=14, anchor='start')
    ntext(d, 345, wl + 5, W('wlevel', med), med, size=14, anchor='start')
    save(med, 38, 'diagram', d)

@reg(39)
def q39(med):
    d = D(470, 220); y1, y2, y3 = 90, 130, 190
    d.line(40, y1, 130, y1, 1.8); d.line(160, y1, 230, y1, 1.8); d.line(260, y1, 400, y1, 1.8)
    for x in (130, 160): d.line(x, y1, x, 20, 1.6)
    for x in (230, 260): d.line(x, y1, x, 20, 1.6)
    for x in (145, 245): d.line(x, 10, x, 30, 1, '3 3')
    d.line(40, y2, 150, y2, 1.8); d.line(150, y2, 200, y3, 1.8); d.line(200, y3, 400, y3, 1.8)
    hatch_ellipse(d, 60, (y1 + y2) / 2, 7, (y2 - y1) / 2, 'c39a', 5); hatch_ellipse(d, 375, (y1 + y3) / 2, 9, (y3 - y1) / 2, 'c39b', 6)
    d.arrow(28, 78, 52, 100, 1.2, 8); d.text(24, 76, it('A'), size=18, anchor='end')
    d.arrow(412, 110, 386, 120, 1.2, 8); d.text(414, 108, '2' + it('A'), size=18, anchor='start')
    save(med, 39, 'diagram', d)

@reg(40)
def q40(med):
    d = D(540, 280); ox, oy = 60, 150
    d.line(ox, 260, ox, 30, 1.8); d.arrowhead(ox, 26, -90, 11); d.arrow(ox, oy, ox + 320, oy, 1.8, 11)
    ntext(d, ox, 18, W('disp', med), med, size=15, anchor='start'); ntext(d, ox + 326, oy + 5, W('time', med), med, size=15, anchor='start')
    d.text(ox - 8, oy + 6, '0', size=17, anchor='end')
    # car 1: from (ox, oy+80) rising; car 2: from (ox, oy-90) falling
    f1 = lambda x: oy + 80 - 0.85 * (x - ox); f2 = lambda x: oy - 90 + 0.45 * (x - ox)
    d.line(ox, f1(ox), ox + 200, f1(ox + 200), 1.8); d.line(ox, f2(ox), ox + 290, f2(ox + 290), 1.8)
    xp = ox + 80 / 0.85; xr = ox + 90 / 0.45; xq = ox + 170 / 1.3
    d.text(xp + 2, oy + 22, it('P'), size=18); d.text(xr + 2, oy + 22, it('R'), size=18); d.text(xq - 4, f1(xq) - 10, it('Q'), size=18)
    ntext(d, ox + 208, f1(ox + 200) + 4, W('car1', med), med, size=15, anchor='start'); ntext(d, ox + 296, f2(ox + 290) + 8, W('car2', med), med, size=15, anchor='start')
    save(med, 40, 'diagram', d)

@reg(43)
def q43(med):
    d = D(470, 200)
    A, B, C, D_, E = (30, 175), (130, 75), (230, 175), (330, 75), (430, 175)
    d.poly([A, B, C, D_, E, A], w=1.8); d.line(*B, *D_, 1.8)
    for (px, py), (ux, uy), (vx, vy) in [(B, (-1, 1), (1, 1)), (C, (-1, -1), (1, -1)), (D_, (-1, 1), (1, 1))]:
        k = 9 / math.sqrt(2); d.poly([(px + ux * k, py + uy * k), (px + (ux + vx) * k, py + (uy + vy) * k), (px + vx * k, py + vy * k)], w=1.1)
    for (x, y), k, dx, dy in [(A, 'A', -8, 8), (B, 'B', 0, -10), (C, 'C', 0, 24), (D_, 'D', 0, -10), (E, 'E', 8, 8)]:
        d.text(x + dx, y + dy, it(k), size=17, anchor='end' if k == 'A' else 'start' if k == 'E' else 'middle')
    d.text(130, 150, it('n') + sub('1'), size=17); d.text(230, 110, it('n') + sub('2'), size=17); d.text(330, 150, it('n') + sub('3'), size=17)
    p0, p1 = (80, 125), (180, 125)
    d.line(5, 118, *p0, 1.4); mid_head(d, 5, 118, *p0, 0.6, 9)
    d.line(*p0, 178, 127, 1.4); d.line(178, 127, 282, 123, 1.4); d.line(282, 123, 383, 128, 1.4)
    d.line(383, 128, 465, 120, 1.4); mid_head(d, 383, 128, 465, 120, 0.7, 9)
    d.line(p0[0] - 22, p0[1] - 22, p0[0] + 18, p0[1] + 18, 1.1, '4 3')
    d.raw(f'<path d="M{p0[0]-14},{p0[1]-14} A20,20 0 0 0 {p0[0]-19},{p0[1]-6}" fill="none" stroke="#111" stroke-width="1.1"/>')
    d.text(p0[0] - 26, p0[1] - 14, it('i'), size=17)
    save(med, 43, 'diagram', d)

@reg(44)
def q44(med):
    u = 30; d = D(790, 230)
    for j, (k, kind) in enumerate(zip('PQRS', ['tri', 'rect', 'circ', 'sq'])):
        d.raw(f'<g transform="translate({j * 195} 0)">'); ox, oy = 40, 200
        d.arrow(ox, oy, ox, 18, 1.6, 10); d.arrow(ox, oy, ox + 150, oy, 1.6, 10)
        d.text(ox - 8, 26, it('y'), size=17, anchor='end'); d.text(ox + 154, oy + 6, it('x'), size=17, anchor='start')
        d.text(ox - 8, oy + 18, '0', size=14, anchor='end'); d.text(100, 22, '(' + it(k) + ')', size=17)
        for i in range(1, 6): d.line(ox - 4, oy - i * u, ox, oy - i * u, 1.2); d.text(ox - 8, oy - i * u + 5, str(i), size=13, anchor='end')
        for i in range(1, 5): d.line(ox + i * u, oy, ox + i * u, oy + 4, 1.2); d.text(ox + i * u, oy + 18, str(i), size=13)
        X = lambda v: ox + v * u; Y = lambda v: oy - v * u
        if kind == 'tri':
            d.poly([(X(1), Y(1)), (X(3), Y(1)), (X(2), Y(4))], w=1.8, close=True); axis, drops, top, arr = 2, (1, 2, 3), 4.5, ((2.5, 2.5), (2.4, 2.8))
        if kind == 'rect':
            d.rect(X(1), Y(5), u, 4 * u, sw=1.8); axis, drops, top, arr = 1.5, (1, 2), 5.5, ((2, 2.4), (2, 2.8))
        if kind == 'circ':
            d.circle(X(2.5), Y(2.5), 1.5 * u, sw=1.8, fill='none'); axis, drops, top, arr = 2.5, (1, 4), 4.5, ((4, 2.4), (4, 2.8))
        if kind == 'sq':
            d.rect(X(1), Y(2.5), 1.5 * u, 1.5 * u, sw=1.8); axis, drops, top, arr = 1.75, (1, 2.5), 3.2, ((2.5, 1.6), (2.5, 2.0))
        d.line(X(axis), oy, X(axis), Y(top), 1.3, '3 3')
        for v in drops:
            ytop = {'tri': 1, 'rect': 1, 'circ': 2.5, 'sq': 1}[kind]
            if v != axis: d.line(X(v), oy, X(v), Y(ytop), 1.1, '4 3')
        (a1, b1), (a2, b2) = arr; d.arrowhead(X(a2), Y(b2), math.degrees(math.atan2(Y(b2) - Y(b1), X(a2) - X(a1))), 9)
        d.text(X(a2) + 8, Y(b2) + 4, it('I'), size=16, anchor='start')
        d.raw('</g>')
    save(med, 44, 'diagram', d)

def cell_at(d, x, y, ang, plus_left=True, lab=None, lab_off=(0, -18)):
    """Cell centred at (x, y) on a wire at angle ang (degrees); + plate (long) towards -ang side if plus_left."""
    d.raw(f'<g transform="rotate({ang:.1f} {x} {y})"><rect x="{x-5}" y="{y-3}" width="10" height="6" fill="white"/>')
    if plus_left: d.line(x - 4, y - 12, x - 4, y + 12, 2); d.line(x + 4, y - 6, x + 4, y + 6, 4)
    else: d.line(x + 4, y - 12, x + 4, y + 12, 2); d.line(x - 4, y - 6, x - 4, y + 6, 4)
    d.raw('</g>')

@reg(45)
def q45(med):
    d = D(300, 320); cx, cy, rr = 150, 150, 120
    d.circle(cx, cy, rr, sw=1.7, fill='none'); px, py = cx, cy + 10
    nodes = [(cx, cy - rr), (cx + rr * math.cos(math.radians(210)), cy - rr * math.sin(math.radians(210))), (cx + rr * math.cos(math.radians(-30)), cy - rr * math.sin(math.radians(-30)))]
    for n in nodes: d.dot(*n, 3); d.line(px, py, *n, 1.6)
    d.dot(px, py, 3.5); d.text(px - 2, py + 22, it('P'), size=17)
    # top branch: r1 then E1 (- on top)
    d.resistor(px, py, px, py - 60, n=6, amp=5, length=34); d.text(px - 14, py - 28, it('r') + sub('1'), size=16, anchor='end')
    cell_at(d, px, cy - rr + 30, 90, plus_left=False); d.text(px + 14, cy - rr + 22, '−', size=15, anchor='start'); d.text(px + 14, cy - rr + 44, '+', size=15, anchor='start')
    d.text(px + 26, cy - rr + 38, it('E') + sub('1'), size=16, anchor='start')
    for (nx, ny), sgn, rl, el in [(nodes[1], -1, '2', '2'), (nodes[2], 1, '3', '3')]:
        ux, uy = (nx - px), (ny - py); L = math.hypot(ux, uy); ux, uy = ux / L, uy / L
        a = (px + ux * 12, py + uy * 12); b = (px + ux * 62, py + uy * 62)
        d.resistor(*a, *b, n=6, amp=5, length=34)
        cx2, cy2 = px + ux * (L - 28), py + uy * (L - 28); ang = math.degrees(math.atan2(uy, ux))
        cell_at(d, cx2, cy2, ang, plus_left=True)
        d.text(px + ux * 40 + 2, py + uy * 40 + 22, it('r') + sub(rl), size=16)
        d.text(cx2 + 12 * sgn, cy2 - 22, it('E') + sub(el), size=16, anchor='start' if sgn > 0 else 'end')
        d.text(cx2 - ux * 14, cy2 - uy * 14 - 12, '+', size=14)
    d.dot(cx, cy + rr, 3); d.line(cx, cy + rr, cx, cy + rr + 20, 1.6); ground(d, cx, cy + rr + 20)
    save(med, 45, 'diagram', d)

@reg(46)
def q46(med):
    d = D(460, 290); xl, xr, yt, yb = 70, 330, 50, 230
    d.line(xl, yt, xr, yt, 1.8); d.line(xl, yb, xr, yb, 1.8); d.line(xl, yt, xl, 110, 1.8); d.line(xl, 170, xl, yb, 1.8); d.line(xr, yt, xr, yb, 1.8)
    d.resistor(150, yt, 240, yt, n=6, amp=5, length=34); d.text(195, yt - 14, it('R'), size=18)
    d.circle(xl, 140, 30, sw=1.7); d.line(xl - 12, 134, xl + 12, 134, 1.6); d.line(xl - 12, 144, xl + 12, 144, 1.4, '4 3')
    d.arrow(xl - 26, 168, xl + 26, 112, 1.4, 10)
    d.text(xl + 34, 176, it('V') + sub('VR'), size=17, anchor='start')
    for x in (265,): d.raw(f'<circle cx="{x}" cy="{yt}" r="3.5" fill="white" stroke="#111" stroke-width="1.4"/>'); d.raw(f'<circle cx="{x}" cy="{yb}" r="3.5" fill="white" stroke="#111" stroke-width="1.4"/>')
    d.line(265, yb - 4, 265, yt + 22, 1.4); d.arrowhead(265, yt + 8, -90, 11); d.text(250, 150, it('V'), size=18, anchor='end')
    d.arrow(290, yt - 12, 318, yt - 12, 1.3, 8); d.text(300, yt - 20, it('I'), size=17)
    d.raw(f'<rect x="{xr-35}" y="80" width="70" height="120" fill="none" stroke="#111" stroke-width="1.2" stroke-dasharray="4 3"/>')
    d.raw(f'<rect x="{xr-14}" y="100" width="28" height="12" fill="white"/>'); d.line(xr - 13, 100, xr + 13, 100, 2); d.line(xr - 7, 110, xr + 7, 110, 4)
    d.text(xr - 16, 98, '+', size=14, anchor='end'); d.text(xr - 16, 124, '−', size=14, anchor='end'); d.text(xr + 16, 114, it('E') + sub('0'), size=17, anchor='start')
    d.raw(f'<rect x="{xr-3}" y="135" width="6" height="50" fill="white"/>'); d.resistor(xr, 128, xr, 192, n=6, amp=5, length=34); d.text(xr + 14, 166, it('r'), size=17, anchor='start')
    if med == 'ta': mixed(d, 8, 262, [('மாறும்', True), ('dc', False), ('வோல்ற்றளவு முதல்', True)], med, size=14)
    else: mixed(d, 8, 262, [('විචල්‍ය', True), ('dc', False), ('වෝල්ටීයතා ප්‍රභවය', True)], med, size=14)
    ntext(d, 8, 282, W('vsrc2', med), med, size=14, anchor='start')
    save(med, 46, 'diagram', d)
    lines = {1: lambda v: v, 2: lambda v: -v, 3: lambda v: v + 22, 4: lambda v: v - 22}
    for k in range(1, 6):
        d = D(190, 170); ox, oy = 80, 95
        d.arrow(ox, 160, ox, 12, 1.6, 10); d.arrow(10, oy, 175, oy, 1.6, 10)
        d.text(ox - 6, 22, it('I'), size=17, anchor='end'); d.text(176, oy - 6, it('V'), size=17, anchor='end'); d.text(ox + 6, oy + 20, '0', size=15, anchor='start')
        if k == 5: d.poly([(ox - 60, oy - 60), (ox, oy), (ox + 60, oy - 60)], w=1.8)
        else:
            f = lambda v, g=lines[k]: g(v)
            d.line(ox - 62, oy - f(-62), ox + 62, oy - f(62), 1.8)
        save(med, 46, f'option-{k}', d)

@reg(47)
def q47(med):
    d = D(560, 300)
    # circuit
    d.raw('<circle cx="70" cy="110" r="4" fill="white" stroke="#111" stroke-width="1.4"/><circle cx="70" cy="190" r="4" fill="white" stroke="#111" stroke-width="1.4"/>')
    d.line(70, 106, 70, 60, 1.8); d.line(70, 60, 190, 60, 1.8); d.line(190, 60, 190, 110, 1.8); d.rect(180, 110, 20, 60, sw=1.7); d.text(190, 147, it('L'), size=17)
    d.line(190, 170, 190, 240, 1.8); d.line(190, 240, 70, 240, 1.8); d.line(70, 240, 70, 194, 1.8)
    d.arrow(58, 180, 58, 118, 1.4, 9); d.text(50, 156, it('V'), size=17, anchor='end'); d.arrow(120, 60, 140, 60, 1.4, 9); d.text(130, 48, it('I'), size=17)
    # voltage and current waveforms
    ox, T = 300, 100
    oyv, a = 75, 40
    d.arrow(ox, oyv + 50, ox, 12, 1.4, 9); d.arrow(ox, oyv, ox + 230, oyv, 1.4, 9); d.text(ox - 6, 22, it('V'), size=16, anchor='end'); d.text(ox + 234, oyv + 5, it('t'), size=16, anchor='start')
    d.text(ox - 6, oyv - a + 5, it('V') + sub('m'), size=14, anchor='end'); d.text(ox - 6, oyv + a + 5, '−' + it('V') + sub('m'), size=14, anchor='end'); d.text(ox - 8, oyv + 5, '0', size=14, anchor='end')
    pts = []
    for i in range(4):
        x0 = ox + i * T / 2; y = oyv - a if i % 2 == 0 else oyv + a; pts += [(x0, y), (x0 + T / 2, y)]
    d.poly(pts, w=1.7)
    for i, lab in [(1, 'T/2'), (2, 'T'), (3, '3T/2'), (4, '2T')]:
        x = ox + i * T / 2; d.text(x + 4, oyv + 16, lab, size=12, anchor='start')
    oyi = 225
    d.arrow(ox, oyi + 50, ox, 150, 1.4, 9); d.arrow(ox, oyi, ox + 230, oyi, 1.4, 9); d.text(ox - 6, 160, it('I'), size=16, anchor='end'); d.text(ox + 234, oyi + 5, it('t'), size=16, anchor='start')
    d.text(ox - 6, oyi - a + 5, it('I') + sub('m'), size=14, anchor='end'); d.text(ox - 6, oyi + a + 5, '−' + it('I') + sub('m'), size=14, anchor='end'); d.text(ox - 8, oyi + 5, '0', size=14, anchor='end')
    for c in (0, T):
        x = ox + c
        d.line(x + T / 4, oyi, x + T / 2, oyi - a, 1.7); d.line(x + T / 2, oyi - a, x + T / 2, oyi + a, 1.7); d.line(x + T / 2, oyi + a, x + 3 * T / 4, oyi, 1.7)
    for i, lab in [(1, 'T/4'), (3, '3T/4'), (5, '5T/4'), (7, '7T/4')]:
        d.text(ox + i * T / 4, oyi + 22 if i in (1, 5) else oyi - 8, lab, size=12)
    for i in range(1, 5):
        x = ox + i * T / 2; d.line(x, oyv + a, x, oyi + a, 1, '3 3')
    save(med, 47, 'diagram', d)

@reg(48)
def q48(med):
    d = D(470, 200)
    for j, down in enumerate((False, True)):
        x0 = 30 + j * 220; xa, xb = x0 + 30, x0 + 140; y = 95
        d.line(xa, 25, xa, 170, 1.8); d.line(xb, 25, xb, 170, 1.8)
        d.arrowhead(xa, 55, -90, 10); d.arrowhead(xb, 55 if not down else 60, 90 if down else -90, 10)
        d.text(xa - 8, 62, it('I'), size=16, anchor='end'); d.text(xb + 8, 62, it('I'), size=16, anchor='start')
        d.line(xa, y, xb + 40, y, 1.1, '4 3'); d.arrowhead(xb + 48, y, 0, 9); d.text(xb + 52, y + 5, it('x'), size=16, anchor='start')
        d.text(xa - 8, y + 4, '0', size=14, anchor='end')
        d.line(xa + 8, y + 14, xb - 8, y + 14, 1.1); d.arrowhead(xa, y + 14, 180, 8); d.arrowhead(xb, y + 14, 0, 8); d.text((xa + xb) / 2, y + 30, it('d'), size=16)
        d.text((xa + xb) / 2, 192, f'({"ab"[j]})', size=16)
    save(med, 48, 'diagram', d)
    def shape(d, ox, oy, w, kind):
        d.line(ox, oy + 60, ox, oy - 70, 1.5); d.arrowhead(ox, oy - 74, -90, 9); d.arrow(ox, oy, ox + w + 30, oy, 1.5, 9)
        d.text(ox - 6, oy - 62, it('B'), size=15, anchor='end'); d.text(ox - 6, oy + 5, '0', size=14, anchor='end'); d.text(ox + w + 34, oy + 5, it('x'), size=15, anchor='start')
        d.line(ox + w, oy - 70, ox + w, oy + 60, 1.1, '4 3'); d.text(ox + w + 6, oy + 18, it('d'), size=15, anchor='start')
        e = 6
        if kind == 'U0': f = lambda x: oy - 4.0 * (1 / (x - ox) + 1 / (ox + w - x) - 4 / w) * w * 0.5 * 0.9
        if kind == 'U+': f = lambda x: oy - 25 - 4.0 * (1 / (x - ox) + 1 / (ox + w - x) - 4 / w) * w * 0.5 * 0.9
        if kind == 'S-': f = lambda x: oy - 3.2 * (1 / (x - ox) - 1 / (ox + w - x)) * w * 0.5
        if kind == 'S+': f = lambda x: oy + 3.2 * (1 / (x - ox) - 1 / (ox + w - x)) * w * 0.5
        pts = [(x, f(x)) for x in [ox + e + (w - 2 * e) * i / 100 for i in range(101)]]
        pts = [(x, max(oy - 64, min(oy + 58, y))) for x, y in pts]
        d.poly(pts, w=1.8)
    combos = {1: ('U0', 'S-'), 2: ('S-', 'U0'), 3: ('U+', 'S-'), 4: ('S-', 'U+'), 5: ('S-', 'S+')}
    for k, (a, b) in combos.items():
        d = D(400, 190)
        shape(d, 30, 90, 110, a); shape(d, 225, 90, 110, b)
        d.text(85, 182, '(a)', size=15); d.text(280, 182, '(b)', size=15)
        save(med, 48, f'option-{k}', d)

@reg(49)
def q49(med):
    d = D(460, 430)
    L, Rn, M = (90, 170), (390, 170), (240, 170)
    UL, UR, T, LL, LR, Bt = (165, 95), (315, 95), (240, 20), (165, 245), (315, 245), (240, 320)
    edges = [(L, UL, 'R', -1), (UL, T, '4R', -1), (T, UR, '4R', -1), (UR, Rn, 'R', -1), (UL, UR, '8R', 1), (UL, M, '2R', 1), (UR, M, '2R', -1),
             (L, M, 'R', 1), (M, Rn, 'R', 1), (L, LL, 'R', 1), (LL, M, '2R', -1), (M, LR, '2R', 1), (LR, Rn, 'R', 1), (LL, Bt, '4R', 1), (Bt, LR, '4R', 1), (LL, LR, '8R', 1)]
    for a, b, lab, side in edges:
        lab = (lab[:-1] if len(lab) > 1 else '') + it('R')
        res_lab(d, a, b, side=side, length=34, lab=lab, off=14, size=14)
    for p in (L, Rn, M, UL, UR, T, LL, LR, Bt): d.dot(*p, 3.2)
    d.line(L[0], L[1], 30, L[1], 1.8); d.line(30, L[1], 30, 390, 1.8); d.line(30, 390, 228, 390, 1.8)
    d.line(Rn[0], Rn[1], 430, Rn[1], 1.8); d.line(430, Rn[1], 430, 390, 1.8); d.line(430, 390, 244, 390, 1.8)
    d.line(232, 376, 232, 404, 2); d.line(240, 382, 240, 398, 4.5)
    d.text(224, 378, '+', size=14, anchor='end'); d.text(248, 378, '−', size=14, anchor='start'); d.text(236, 422, it('V'), size=17)
    d.arrowhead(30, 270, -90, 10); d.text(20, 276, it('I'), size=17, anchor='end')
    save(med, 49, 'diagram', d)

@reg(50)
def q50(med):
    d = D(300, 320); cx, ty, by, rx, ry = 150, 110, 290, 120, 32
    d.raw(f'<ellipse cx="{cx}" cy="{ty}" rx="{rx}" ry="{ry}" fill="none" stroke="#111" stroke-width="1.8"/>')
    d.line(cx - rx, ty, cx, by, 1.8); d.line(cx + rx, ty, cx, by, 1.8)
    d.line(cx, 10, cx, by - 2, 1.2, '5 4'); d.dot(cx, ty, 2.5)
    d.raw(f'<ellipse cx="{cx}" cy="38" rx="34" ry="11" fill="none" stroke="#111" stroke-width="1.4"/>'); d.arrowhead(cx - 4, 49, 0, 9)
    # block on the right wall
    t = 0.42; bx, byk = cx + rx * (1 - t), ty + (by - ty) * t
    ang = math.degrees(math.atan2(by - ty, -rx))
    d.raw(f'<g transform="rotate({ang+180:.1f} {bx:.1f} {byk:.1f})"><rect x="{bx-8:.1f}" y="{byk-16:.1f}" width="16" height="14" fill="#555" stroke="#111" stroke-width="1"/></g>')
    d.line(cx + 6, byk, bx - 4, byk, 1.2); d.arrowhead(cx, byk, 180, 8); d.arrowhead(bx - 2, byk, 0, 8); d.text((cx + bx) / 2, byk - 8, it('d'), size=17)
    for sgn in (-1, 1):
        a0 = math.atan2(-(by - ty), sgn * rx); r = 30
        x1, y1 = cx + r * math.cos(a0), by + r * math.sin(a0)
        d.raw(f'<path d="M{cx},{by-r} A{r},{r} 0 0 {1 if sgn > 0 else 0} {x1:.1f},{y1:.1f}" fill="none" stroke="#111" stroke-width="1.2"/>')
        d.text(cx + sgn * 10, by - 12, it('θ'), size=15)
    save(med, 50, 'diagram', d)

if __name__ == '__main__':
    qs = [int(a) for a in sys.argv[2:]] or sorted(R)
    for q in qs: R[q](sys.argv[1])
