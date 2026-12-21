import math
SW=2.2
def esc(t): return t.replace('&','&amp;').replace('<','&lt;').replace('>','&gt;')
class D:
    def __init__(s,w,h): s.w,s.h,s.b=w,h,[]
    def line(s,x1,y1,x2,y2,w=SW,dash=None):
        d=f' stroke-dasharray="{dash}"' if dash else ''
        s.b.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="#111" stroke-width="{w}" stroke-linecap="square"{d}/>')
    def poly(s,pts,w=SW,close=False,fill='none',dash=None):
        p=' '.join(f'{x:.1f},{y:.1f}' for x,y in pts); t='polygon' if close else 'polyline'
        d=f' stroke-dasharray="{dash}"' if dash else ''
        s.b.append(f'<{t} points="{p}" fill="{fill}" stroke="#111" stroke-width="{w}" stroke-linejoin="miter"{d}/>')
    def rect(s,x,y,w,h,sw=SW,fill='none'): s.b.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}" stroke="#111" stroke-width="{sw}"/>')
    def circle(s,x,y,r,sw=SW,fill='white'): s.b.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="#111" stroke-width="{sw}"/>')
    def dot(s,x,y,r=3.5): s.b.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#111"/>')
    def text(s,x,y,t,size=19,italic=False,anchor='middle',bold=False,family='Liberation Serif, Times New Roman, serif'):
        st=' font-style="italic"' if italic else ''; bw=' font-weight="bold"' if bold else ''
        s.b.append(f'<text x="{x}" y="{y}" font-family="{family}" font-size="{size}"{st}{bw} text-anchor="{anchor}" fill="#111">{t}</text>')
    def raw(s,x): s.b.append(x)
    def arrowhead(s,x,y,ang,size=12):
        a=math.radians(ang); l=size; w=size*0.42
        p1=(x-l*math.cos(a)+w*math.sin(a), y-l*math.sin(a)-w*math.cos(a))
        p2=(x-l*math.cos(a)-w*math.sin(a), y-l*math.sin(a)+w*math.cos(a))
        s.b.append(f'<polygon points="{x:.1f},{y:.1f} {p1[0]:.1f},{p1[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}" fill="#111"/>')
    def arrow(s,x1,y1,x2,y2,w=SW,size=12):
        ang=math.degrees(math.atan2(y2-y1,x2-x1)); a=math.radians(ang)
        s.line(x1,y1,x2-size*0.8*math.cos(a),y2-size*0.8*math.sin(a),w); s.arrowhead(x2,y2,ang,size)
    def resistor(s,x1,y1,x2,y2,n=6,amp=6,length=34):
        # straight wires with a zigzag of `length` in the middle
        L=math.hypot(x2-x1,y2-y1); ux,uy=(x2-x1)/L,(y2-y1)/L; px,py=-uy,ux
        a=(L-length)/2; pts=[(x1,y1),(x1+ux*a,y1+uy*a)]
        for i in range(n):
            t=a+length*(i+0.5)/n; sgn=1 if i%2==0 else -1
            pts.append((x1+ux*t+px*amp*sgn,y1+uy*t+py*amp*sgn))
        pts+= [(x1+ux*(a+length),y1+uy*(a+length)),(x2,y2)]
        s.poly(pts,w=1.8)
    def cell(s,x,y,horizontal=True,gap=8,long=26,short=13,wire=None):
        # cell centred at x,y; long plate first (left/top), short thick plate second
        if horizontal:
            s.line(x-gap/2,y-long/2,x-gap/2,y+long/2,2.2); s.line(x+gap/2,y-short/2,x+gap/2,y+short/2,4.5)
        else:
            s.line(x-long/2,y-gap/2,x+long/2,y-gap/2,2.2); s.line(x-short/2,y+gap/2,x+short/2,y+gap/2,4.5)
    def meter(s,x,y,label,r=15):
        s.circle(x,y,r); s.text(x,y+6.5,label,size=18)
    def svg(s):
        return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {s.w} {s.h}" width="{s.w}" height="{s.h}"><rect width="100%" height="100%" fill="white"/>'+''.join(s.b)+'</svg>'
def sup(t): return f'<tspan dy="-0.45em" font-size="70%">{t}</tspan><tspan dy="0.315em">\u200b</tspan>'
def sub(t): return f'<tspan dy="0.3em" font-size="70%">{t}</tspan><tspan dy="-0.21em">\u200b</tspan>'
def it(t): return f'<tspan font-style="italic">{t}</tspan>'
