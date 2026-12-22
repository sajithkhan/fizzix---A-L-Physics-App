"""Generator for the redrawn 2026 Paper I diagrams (ADR-0038).

Each function draws one question's pictures, measured against the scan. The SVGs it writes
under ../2026/<medium>/qNN/ are the source of truth and are committed; this script is kept so
a drawing can be adjusted and written again:  python3 -I tools/draw_2026.py ta 19 20
Q3 and Q7 were drawn first (the approved sample) and are kept as files: Sinhala copies Tamil.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from svglib import *
from shape import outline_native
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '2026')
def save(med,q,name,d):
    p=f'{OUT}/{med}/q{q:02d}'; os.makedirs(p,exist_ok=True)
    open(f'{p}/{name}.svg','w').write(outline_native(d.svg()))
R={}
def reg(q):
    def f(fn): R[q]=fn; return fn
    return f

@reg(19)
def q19(med):
    d=D(440,400); ox,oy,sx,sy=70,215,40,22
    X=lambda t:ox+t*sx; Y=lambda v:oy-v*sy
    d.arrow(ox,Y(-6)+12,ox,Y(6)-48); d.arrow(ox,oy,X(6)+50,oy)
    d.text(ox-2,Y(6)-56,f'{it("v")} (m s{sup("−1")})',size=18)
    d.text(X(6)+58,oy+6,f'{it("t")} (s)',size=18,anchor='start')
    d.line(ox,Y(6),X(2),Y(6),1.3,'5 4'); d.line(X(2),Y(6),X(2),oy,1.3,'5 4')
    d.line(X(6),oy,X(6),Y(-6),1.3,'5 4'); d.line(ox,Y(-6),X(6),Y(-6),1.3,'5 4')
    d.poly([(X(0),Y(0)),(X(2),Y(6)),(X(6),Y(-6))])
    d.text(ox-8,Y(6)+6,'6',anchor='end'); d.text(ox-8,oy-4,'0',anchor='end'); d.text(ox-8,Y(-6)+6,'−6',anchor='end')
    for t in (2,4,6): d.text(X(t)+{2:0,4:-13,6:13}[t],oy+24,str(t))
    d.text(ox+8,oy+22,'0')
    save(med,19,'diagram',d)

@reg(20)
def q20(med):
    d=D(420,270); L,Rr,T,M,B=40,380,55,165,235; n=190
    d.line(L,T,105,T); d.cell(110,T); d.line(115,T,Rr,T)
    d.text(110,T-22,'20 V')
    d.line(L,T,L,B); d.line(Rr,T,Rr,M); d.line(Rr,M,Rr,B)
    d.resistor(Rr,T,Rr,M); d.text(Rr+12,(T+M)/2+6,'8 Ω',anchor='start')
    d.resistor(n,T,n,M); d.text(n+12,(T+M)/2+6,'4 Ω',anchor='start')
    d.resistor(L,M,n,M); d.text((L+n)/2,M+26,'6 Ω')
    d.line(n,M,Rr,M); d.meter((n+Rr)/2,M,'A',16)
    d.resistor(L,B,Rr,B); d.text((L+Rr)/2,B+26,'12 Ω')
    for x,y in [(n,T),(L,M),(n,M),(Rr,M)]: d.dot(x,y)
    save(med,20,'diagram',d)


import shutil, re
def copy_sample(med,q,src_name,name):
    # the approved sample drawings: Tamil is the source, Sinhala has the same labels
    if med=='ta': return
    s=open(f'{OUT}/ta/q{q:02d}/{name}.svg').read()
    p=f'{OUT}/{med}/q{q:02d}'; os.makedirs(p,exist_ok=True); open(f'{p}/{name}.svg','w').write(s)

@reg(3)
def q3(med): copy_sample(med,3,'q3_diagram','diagram')

@reg(7)
def q7(med):
    copy_sample(med,7,'q7_diagram','diagram')
    for n in range(1,6): copy_sample(med,7,f'q7_option{n}',f'option-{n}')

@reg(2)
def q2(med):
    d=D(800,420); x0=190; mm=16.8; xv=x0+12.6*mm
    P=lambda s: d.raw(f'<path d="{s}" fill="none" stroke="#111" stroke-width="2.2" stroke-linejoin="round"/>')
    # fixed body + upper (inside) jaw
    P('M55,415 L55,120 L118,120 L118,45 Q121,22 138,22 Q152,45 154,100 L154,150 Q156,172 175,180')
    # moving upper jaw on the slider
    P('M286,180 L286,100 Q292,42 334,24 Q322,70 323,108 Q326,120 345,120')
    # fixed beam top edge (under the jaws) and slider sleeve
    d.line(175,180,362,180); d.line(345,120,790,120); d.line(362,148,790,148); d.line(362,182,790,182); d.line(362,120,362,182)
    # thumb screw
    d.rect(541,82,38,30,sw=2); [d.line(x,84,x,110,1.2) for x in range(546,578,5)]; d.rect(553,112,14,8,sw=2)
    # main scale strip
    d.line(55,290,790,290)
    for k in range(0,36):
        x=x0+k*mm
        if x>785: break
        h=40 if k%10==0 else (28 if k%5==0 else 18)
        d.line(x,290,x,290-h,1.5)
        if k%10==0: d.text(x-9,290-h-4,str(k//10),size=21)
    # vernier plate and lower moving jaw
    P(f'M388,415 L388,290 M388,365 L470,365 M500,350 L470,415')
    d.line(500,350,790,350)
    d.raw('<path d="M715,350 A42,42 0 0 0 799,350" fill="none" stroke="#111" stroke-width="2.2"/>')
    for k in range(0,21):
        x=xv+k*0.95*mm; h=22 if k%2==0 else 13
        d.line(x,290,x,290+h,1.4)
        if k%2==0: d.text(x,332,str(k//2),size=15)
    # fixed lower jaw outline
    P('M165,415 L165,312 Q165,300 177,300 L378,300 L378,415')
    save(med,2,'diagram',d)


def ceiling(d,x1,x2,y,step=9,h=10):
    d.line(x1,y,x2,y)
    for x in range(int(x1)+4,int(x2),step): d.line(x,y,x+h*0.8,y-h,1.2)
def spring(d,x,y1,y2,turns=9,r=12,lead=14):
    # coil drawn as a prolate cycloid (loops), vertical between y1 and y2
    a=y1+lead; b=y2-lead; T=2*math.pi*turns; s=(b-a)/T; q=0.42*(b-a)/turns
    pts=[(x,y1)]
    n=turns*40
    for i in range(n+1):
        t=T*i/n
        pts.append((x+r*math.sin(t), a+s*t+q*(1-math.cos(t))))
    pts.append((x,y2))
    d.poly(pts,w=1.7)

@reg(21)
def q21(med):
    d=D(200,380); cx=100
    ceiling(d,20,180,30)
    spring(d,cx,30,200)
    d.line(cx,200,cx,215); d.rect(60,215,80,55); d.text(cx,250,it('M'),size=22)
    d.line(cx,270,cx,320); d.rect(75,320,50,38); d.text(cx,346,it('m'),size=22)
    save(med,21,'diagram',d)

@reg(23)
def q23(med):
    d=D(440,330); L,Rr,T,M,B=130,330,20,160,300
    d.raw('''<defs><pattern id="dots" width="12" height="11" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="2" fill="none" stroke="#444" stroke-width="1"/><circle cx="9" cy="8.5" r="2" fill="none" stroke="#444" stroke-width="1"/></pattern>
<pattern id="dash" width="14" height="8" patternUnits="userSpaceOnUse"><line x1="1" y1="2" x2="8" y2="2" stroke="#444" stroke-width="1.2"/><line x1="8" y1="6" x2="14" y2="6" stroke="#444" stroke-width="1.2"/></pattern></defs>''')
    d.raw(f'<rect x="{L}" y="{T}" width="{Rr-L}" height="{M-T}" fill="url(#dots)"/>')
    d.raw(f'<rect x="{L}" y="{M}" width="{Rr-L}" height="{B-M}" fill="url(#dash)"/>')
    d.line(L,T,Rr,T,1.6,'7 5'); d.line(L,M,Rr,M,1.6,'7 5')
    d.poly([(L,T),(L,B),(Rr,B),(Rr,T)])
    d.arrow(Rr+3,M-8,Rr+60,M-8,1.6,11); d.text(Rr+8,M+18,it('B'),size=21,anchor='start')
    d.arrow(Rr+3,B-4,Rr+60,B-4,1.6,11); d.text(Rr+8,B+22,it('A'),size=21,anchor='start')
    for a,b in ((T,M),(M,B)):
        d.arrow(L-25,(a+b)/2,L-25,a+1,1.4,10); d.arrow(L-25,(a+b)/2,L-25,b-1,1.4,10)
        d.text(L-38,(a+b)/2+7,'0·5 m',size=19,anchor='end')
    save(med,23,'diagram',d)


FAM={'ta':'Noto Sans Tamil','si':'Noto Sans Sinhala'}
WORDS={
 'iron':{'ta':'இரும்பு','si':'යකඩ'},'brass':{'ta':'பித்தளை','si':'පිත්තල'},
}
def W(k,med): return WORDS[k][med] or WORDS[k]['ta']
def ntext(d,x,y,t,med,size=17,anchor='middle'):
    d.text(x,y,t,size=size,anchor=anchor,family=FAM[med])

@reg(25)
def q25(med):
    d=D(420,200); x0,y0=250,70
    d.line(20,y0,410,y0)
    d.line(x0,10,x0,180,1.4,'6 5')
    th=math.radians(40)  # angle with the normal
    L=150; xs,ys=x0-L*math.sin(th),y0+L*math.cos(th)
    d.line(xs,ys,x0,y0)
    mx,my=x0-0.5*L*math.sin(th),y0+0.5*L*math.cos(th)
    d.arrowhead(mx+8*math.sin(th),my-8*math.cos(th),math.degrees(math.atan2(y0-ys,x0-xs)),13)
    d.raw(f'<path d="M{x0},{y0+42} A42,42 0 0 0 {x0-42*math.sin(th):.1f},{y0+42*math.cos(th):.1f}" fill="none" stroke="#111" stroke-width="1.3"/>')
    d.text(x0-12,y0+30,it('θ'),size=22)
    save(med,25,'diagram',d)

@reg(28)
def q28(med):
    d=D(460,180); wx=40
    d.line(wx,20,wx,165)
    for y in range(24,165,9): d.line(wx,y,wx-10,y+10,1.2)
    d.rect(wx,86,370,12,sw=1.8); d.rect(wx,98,300,10,sw=1.8)
    ntext(d,330,38,W('iron',med),med,size=19); d.arrow(330,46,290,85,1.6,11)
    ntext(d,330,168,W('brass',med),med,size=19); d.arrow(330,146,290,110,1.6,11)
    save(med,28,'diagram',d)

def frac_l2(d,x,y):
    d.text(x,y-4,it('l'),size=15); d.line(x-6,y,x+6,y,1.1); d.text(x,y+14,'2',size=15)

def yh_axes(d,ox,oy,w,h):
    d.arrow(ox,oy,ox,oy-h,1.8,11); d.arrow(ox,oy,ox+w,oy,1.8,11)
    d.text(ox-16,oy-h+6,it('y'),size=19); d.text(ox+w+6,oy+20,it('h'),size=19,anchor='start')
    d.text(ox-10,oy+2,'0',size=18,anchor='end'); d.text(ox+8,oy+22,'0',size=18)

@reg(30)
def q30(med):
    ox,oy,w,h=50,165,220,140; yl=oy-80
    curves={
      1: lambda u: 0,
      2: lambda u: -0.55*math.sin(math.pi*u),
      3: lambda u: 0.45*math.sin(math.pi*u),
      4: lambda u: -0.55*math.sin(2*math.pi*u),
      5: lambda u: 0.55*math.sin(2*math.pi*u),
    }
    for n,f in curves.items():
        d=D(330,200); yh_axes(d,ox,oy,w+25,h)
        frac_l2(d,ox-14,yl)
        if n==1: d.line(ox,yl,ox+w-20,yl,1.8)
        else:
            pts=[(ox+u/100*(w-20), yl-60*f(u/100)) for u in range(0,101)]
            d.poly(pts,w=1.8)
        save(med,30,f'option-{n}',d)


Q34_DIRS={ # ring arrows at the junction side: left loop (inner,middle,outer), right loop (inner,middle,outer); +1 = towards the back
 1:((1,1,1),(1,1,1)), 2:((-1,-1,-1),(-1,-1,-1)), 3:((1,1,1),(-1,-1,-1)),
 4:((-1,-1,-1),(1,1,1)), 5:((1,-1,-1),(-1,1,-1)),
}
@reg(34)
def q34(med):
    O=(20,190); U=(31,6); V=(13,-13)
    P=lambda u,v,z=0:(O[0]+u*U[0]+v*V[0], O[1]+u*U[1]+v*V[1]-z)
    def face(pts,fill): d.poly(pts,w=1.6,close=True,fill=fill)
    def box(u1,u2,v1,v2,z1,z2,top):
        face([P(u1,v1,z1),P(u2,v1,z1),P(u2,v1,z2),P(u1,v1,z2)],'#d4d4d4')   # front
        face([P(u2,v1,z1),P(u2,v2,z1),P(u2,v2,z2),P(u2,v1,z2)],'#bcbcbc')   # right side
        face([P(u1,v1,z2),P(u2,v1,z2),P(u2,v2,z2),P(u1,v2,z2)],top)          # top
    for n,(L,Rt) in Q34_DIRS.items():
        global d
        d=D(470,285)
        box(4.3,5.7,1.6,3.2,-70,-14,'#d4d4d4')
        cx,cy=P(5,1.6,-50); d.text(cx-6,cy+8,'S',size=19,family='Liberation Sans, Arial, sans-serif')
        # plate with thickness
        face([P(0,0,0),P(10,0,0),P(10,0,-6),P(0,0,-6)],'#eeeeee')
        face([P(10,0,0),P(10,7,0),P(10,7,-6),P(10,0,-6)],'#eeeeee')
        face([P(0,0),P(10,0),P(10,7),P(0,7)],'white')
        # eddy rings in plate space
        for side,(c,dirs) in enumerate(((3.2,L),(6.8,Rt))):
            for k,(ru,rv) in enumerate(((0.5,0.8),(1.15,1.7),(1.8,2.6))):
                pts=[P(c+ru*math.cos(t/60*math.pi*2),3.5+rv*math.sin(t/60*math.pi*2)) for t in range(61)]
                d.poly(pts,w=1.7)
                sgn=dirs[k]
                ux=c+ru if side==0 else c-ru
                off=0 if k<2 else (0.55 if side==0 else -0.55)
                x,y=P(c+ (ru*math.cos(math.asin(off/rv)) if side==0 else -ru*math.cos(math.asin(off/rv))),3.5+off+0.2*sgn)
                ang=math.degrees(math.atan2(V[1]*sgn,V[0]*sgn))
                d.arrowhead(x,y,ang,15)
        box(4.3,5.7,5.6,7.2,22,74,'#555555')
        cx,cy=P(5,5.6,40); d.text(cx,cy+8,'N',size=19,family='Liberation Sans, Arial, sans-serif')
        for v in (1.5,5.5):
            x,y=P(10.3,v); d.arrow(x,y,x+U[0]*1.4,y+U[1]*1.4,1.8,11)
        save(med,34,f'option-{n}',d)


def curve_arrow(d,f,t,sgn=1,size=10):
    # arrowhead on parametric screen curve f(t) at t, pointing along +t (sgn=1) or -t
    e=1e-3; x,y=f(t); x2,y2=f(t+e*sgn)
    d.arrowhead(x+(x2-x)/e*0, y, math.degrees(math.atan2(y2-y,x2-x)), size) if False else d.arrowhead(x,y,math.degrees(math.atan2(y2-y,x2-x)),size)

@reg(35)
def q35(med):
    A=43; W,H=350,270; cx,cy=W/2,H/2
    S=lambda x,y:(cx+x*A, cy-y*A)
    def cass_outer(b):
        return lambda th:S(*(lambda r:(r*math.cos(th),r*math.sin(th)))(math.sqrt(math.cos(2*th)+math.sqrt(b**4-math.sin(2*th)**2))))
    def cass_inner_pts(b,side):
        tm=0.5*math.asin(b*b); pts=[]
        N=80
        for k in range(N+1):
            th=-tm+2*tm*k/N; q=math.sqrt(max(0,b**4-math.sin(2*th)**2)); r=math.sqrt(math.cos(2*th)+q); pts.append((r*math.cos(th),r*math.sin(th)))
        for k in range(N+1):
            th=tm-2*tm*k/N; q=math.sqrt(max(0,b**4-math.sin(2*th)**2)); r=math.sqrt(max(0,math.cos(2*th)-q)); pts.append((r*math.cos(th),r*math.sin(th)))
        return [S(side*x,y) for x,y in pts]
    OUT_B=(1.3,1.47,1.66,1.88,2.12,2.38,2.66)
    def same(cw, lemn=False):
        d=D(W,H)
        for b in OUT_B:
            f=cass_outer(b); d.poly([f(2*math.pi*k/240) for k in range(241)],w=1.5)
            # clockwise on screen = decreasing math angle
            curve_arrow(d,f,math.pi/2,-1 if cw else 1); curve_arrow(d,f,3*math.pi/2,-1 if cw else 1)
        if lemn:
            for side in (1,-1):
                f=lambda th,s=side:S(s*math.sqrt(max(0,2*math.cos(2*th)))*math.cos(th), math.sqrt(max(0,2*math.cos(2*th)))*math.sin(th))
                d.poly([f(-math.pi/4+math.pi/2*k/200) for k in range(201)],w=1.5)
                for t in (-0.42,0.42): curve_arrow(d,f,t,1 if side==1 else 1)
        else:
            for k,rx in enumerate((0.16,0.29,0.42,0.55)):
                for side in (1,-1):
                    ex,ey=S(side*1.0,0); d.raw(f'<ellipse cx="{ex:.1f}" cy="{ey:.1f}" rx="{rx*A:.1f}" ry="{rx*0.62*A:.1f}" fill="none" stroke="#111" stroke-width="1.5"/>')
                    if k in (0,2): continue
                    px,py=S(side*(1.0-rx),0)
                    up=(side==1)==cw
                    d.arrowhead(px,py,-90 if up else 90,10)
        return d
    def opposite(left_cw):
        d=D(W,H); top,bot=cy-2.3*A,cy+2.3*A
        d.raw(f'<clipPath id="c"><rect x="0" y="{top}" width="{W}" height="{bot-top}"/></clipPath><g clip-path="url(#c)">')
        circles=[]
        for k in (0.55,0.75,1.0,1.35,1.8): circles.append((1/math.tanh(k),1/math.sinh(k),'loop'))
        for k in (0.13,0.27): circles.append((1/math.tanh(k),1/math.sinh(k),'mid'))
        for c,r,kind in circles:
            for side in (1,-1):
                X,Y=S(side*c,0); d.raw(f'<circle cx="{X:.1f}" cy="{Y:.1f}" r="{r*A:.1f}" fill="none" stroke="#111" stroke-width="1.5"/>')
        d.line(cx,top,cx,bot,1.5)
        d.raw('</g>')
        # arrows: left wire circulation clockwise on screen when left_cw
        for c,r,kind in circles:
            for side in (1,-1):
                cw=left_cw if side==-1 else not left_cw
                if kind=='loop':
                    x=side*(c+r); px,py=S(x,0)
                    # outer point of the circle: for side=-1 (left) it is the left-most point
                    up = cw if side==-1 else not cw
                    d.arrowhead(px,py,-90 if up else 90,10)
                else:
                    th=math.acos(min(1,(c- (2.0))/r)) if False else None
                    # point on circle near the middle at y=±1.9
                    for yy in (1.55,-1.55):
                        xx=side*(c-math.sqrt(r*r-yy*yy)); px,py=S(xx,yy)
                        # direction along circle: middle strand goes down if left_cw
                        dx,dy=(-(yy) , (side*c-xx)) # tangent (perp to radius) in math coords
                        ang=math.degrees(math.atan2(-dy,dx))
                        down=left_cw
                        # choose orientation whose screen y component matches
                        if (math.sin(math.radians(ang))>0)!=down: ang+=180
                        d.arrowhead(px,py,ang,10)
        for yy in (1.55,-1.55):
            px,py=S(0,yy); d.arrowhead(px,py,90 if left_cw else -90,10)
        return d
    save(med,35,'option-1',same(True))
    save(med,35,'option-2',opposite(True))
    save(med,35,'option-3',same(False))
    save(med,35,'option-4',opposite(False))
    save(med,35,'option-5',same(True,lemn=True))


WORDS['fig']={'ta':'உரு','si':'රූපය'}
def caption(n,med): return f'({n}) රූපය' if med=='si' else f'உரு ({n})'

@reg(36)
def q36(med):
    d=D(330,320)
    ceiling(d,20,310,25)
    x1,y1=50,185; x2,y2=280,225
    d.line(x1,25,x1,y1,1.6); d.line(x2,25,x2,y2,1.6)
    # rod drawn as a thin bar
    ang=math.atan2(y2-y1,x2-x1); nx,ny=-math.sin(ang)*5,math.cos(ang)*5
    d.poly([(x1,y1),(x2,y2),(x2+nx,y2+ny),(x1+nx,y1+ny)],w=1.6,close=True,fill='#e8e8e8')
    d.line(x1,y1,x2,y1,1.3,'6 5')
    d.raw(f'<path d="M{x2-60},{y1} A60,60 0 0 1 {x2-60*math.cos(ang):.1f},{y2-60*math.sin(ang):.1f}" fill="none" stroke="#111" stroke-width="1.3"/>')
    d.text(x2-78,y1+20,it('θ'),size=20)
    # L dimension below the rod
    o=24; ax,ay=x1-math.sin(-ang)*0+0, y1+o
    p1=(x1+(-math.sin(ang))*-o*0, y1); 
    q1=(x1-math.sin(ang)*-o,y1+math.cos(ang)*o); q2=(x2-math.sin(ang)*-o,y2+math.cos(ang)*o)
    mx,my=(q1[0]+q2[0])/2,(q1[1]+q2[1])/2
    d.arrow(mx-36,my-36*math.tan(ang),q1[0],q1[1],1.4,11); d.arrow(mx+14,my+14*math.tan(ang),q2[0],q2[1],1.4,11)
    d.text(mx-22,my+5,it('L'),size=21)
    cx,cy=(x1+x2)/2,(y1+y2)/2+3
    d.arrow(cx,cy,cx,cy+75,1.6,11); d.text(cx+8,cy+72,it('Mg'),size=20,anchor='start')
    save(med,36,'diagram',d)

@reg(37)
def q37(med):
    d=D(700,230)
    L,Rr,T,B=40,300,50,165
    d.line(L,T,95,T); d.poly([(95,T-18),(95,T+18),(128,T)],w=1.8,close=True); d.line(128,T-18,128,T+18,1.8)
    d.line(128,T,175,T); d.resistor(175,T,235,T,n=6,amp=8,length=56); d.line(235,T,Rr,T)
    d.text(205,T-18,it('R'),size=20)
    d.line(L,T,L,B); d.line(Rr,T,Rr,B); d.line(L,B,140,B); d.line(195,B,Rr,B)
    d.dot(140,B); d.dot(195,B); d.text(140,B-12,it('A'),size=19); d.text(195,B-12,it('B'),size=19)
    ntext(d,170,B+48,caption(1,med),med,size=19)
    ox,oy,a,h=440,110,36,52
    d.line(ox,oy-h-14,ox,oy+h+14,1.6); d.arrow(ox,oy,690,oy,1.6,11); d.text(692,oy+30,it('t'),size=20,anchor='end')
    pts=[(ox,oy-h)]; x=ox; lvl=-h
    for k in range(7):
        x+=a; pts+= [(x,oy+lvl)]
        if k<6: lvl=-lvl; pts+= [(x,oy+lvl)]
    pts.append((x+8,oy+lvl))
    d.poly(pts,w=1.8)
    d.text(ox-10,oy-h+6,f'{it("V")}{sub("0")}',size=19,anchor='end'); d.text(ox-10,oy+7,'0',size=19,anchor='end')
    d.text(ox-10,oy+h+6,f'−{it("V")}{sub("0")}',size=19,anchor='end')
    ntext(d,560,B+48,caption(2,med),med,size=19)
    save(med,37,'diagram',d)

@reg(38)
def q38(med):
    d=D(220,250); cx,cy,r=100,110,70
    d.circle(cx,cy,r,sw=1.8,fill='none')
    d.line(cx,cy+r,cx,cy+r+55,1.8); d.dot(cx,cy+r,4); d.text(cx+8,cy+r+22,it('A'),size=20,anchor='start')
    a=math.radians(40); bx,by=cx+r*math.cos(a),cy-r*math.sin(a)
    d.line(bx,by,bx+48,by-42,1.8); d.dot(bx,by,4); d.text(bx-12,by+6,it('B'),size=20,anchor='end')
    save(med,38,'diagram',d)


def hermite(p0,m0,p1,m1,u0,u1):
    def f(u):
        h=u1-u0; t=(u-u0)/h
        return (2*t**3-3*t**2+1)*p0+(t**3-2*t**2+t)*h*m0+(-2*t**3+3*t**2)*p1+(t**3-t**2)*h*m1
    return f

def ground(d,x,y):
    d.line(x-14,y,x+14,y,1.8); d.line(x-9,y+5,x+9,y+5,1.6); d.line(x-4,y+10,x+4,y+10,1.4)

@reg(39)
def q39(med):
    d=D(330,280); cx,cy,r=200,150,48
    d.circle(cx,cy,r,sw=1.8,fill='none')
    bx=cx-22; d.line(bx,cy-26,bx,cy+26,2.6)
    d.line(cx-r,cy,bx,cy,1.8)
    d.line(bx,cy-10,cx+26,cy-40,1.8); d.line(cx+26,cy-40,cx+26,cy-r-1,1.8)
    ex,ey=cx+26,cy+40
    d.line(bx,cy+10,ex,ey,1.8); d.arrowhead(bx+(ex-bx)*0.7,cy+10+(ey-cy-10)*0.7,math.degrees(math.atan2(ey-cy-10,ex-bx)),12)
    d.line(ex,ey,ex,cy+r+1,1.8)
    top=30; d.line(cx+26,cy-r,cx+26,top+0,1.8); d.resistor(cx+26,cy-r,cx+26,top+5,n=6,amp=6,length=30)
    d.line(cx+26,top,cx+60,top,1.8); d.dot(cx+62,top,4.5); d.text(cx+72,top+6,'+12 V',size=18,anchor='start')
    d.text(cx+40,top+44,f'{it("R")} = 120 Ω',size=18,anchor='start')
    d.text(cx+31,cy-50,it('C'),size=18,anchor='start'); d.text(cx+31,cy+62,it('E'),size=18,anchor='start')
    d.text(bx-6,cy-8,it('B'),size=18,anchor='end')
    d.line(cx+26,cy+r,cx+26,240,1.8); ground(d,cx+26,240)
    d.dot(40,cy,4.5); d.line(40,cy,cx-r,cy,1.8); d.resistor(40,cy,cx-r,cy,n=6,amp=6,length=36)
    d.text(30,cy-14,'+6 V',size=18,anchor='start'); d.text(96,cy+30,f'{it("R")}{sub("B")}',size=18)
    save(med,39,'diagram',d)

def If_axes(d,ox,oy,w,h):
    d.arrow(ox,oy,ox,oy-h,1.8,11); d.arrow(ox,oy,ox+w,oy,1.8,11)
    d.text(ox-14,oy-h+8,it('I'),size=19); d.text(ox+w+4,oy+8,f'{it("f")} (Hz)',size=18,anchor='start')
    d.text(ox-8,oy+2,'0',size=18,anchor='end'); d.text(ox+8,oy+22,'0',size=18)

@reg(40)
def q40(med):
    ox,oy,w,h=40,170,230,150; f0=ox+50
    for n in range(1,6):
        d=D(345,200); If_axes(d,ox,oy,w,h)
        if n==1: d.line(f0,oy,f0,oy-80,1.3,'5 4'); d.line(f0,oy-80,ox+215,oy-80,1.8)
        if n==2: d.poly([(f0+u*1.65, oy-85*math.sqrt(1-(1-u/100)**2)) for u in range(0,101)],w=1.8)
        if n==3: d.line(f0,oy,ox+215,oy-135,1.8)
        if n==4: d.line(ox,oy-80,ox+215,oy-80,1.8)
        if n==5: d.line(ox,oy,ox+165,oy-135,1.8)
        save(med,40,f'option-{n}',d)

@reg(42)
def q42(med):
    d=D(560,240)
    L,M,Rr,T,B,cy=60,290,520,40,210,125; nt,nb=88,162
    d.poly([(L,T),(M,nt),(Rr,T),(Rr,B),(M,nb),(L,B)],close=True)
    d.line(M,nt,M,nb,1.3,'5 4')
    def crosses(x1,y1,x2,y2,side):
        n=int(math.hypot(x2-x1,y2-y1)/11)
        for k in range(n+1):
            x=x1+(x2-x1)*k/n; y=y1+(y2-y1)*k/n+side*8
            d.line(x-4,y-4,x+4,y+4,1.1); d.line(x-4,y+4,x+4,y-4,1.1)
    crosses(L,T,M,nt,-1); crosses(M,nt,Rr,T,-1); crosses(L,B,M,nb,1); crosses(M,nb,Rr,B,1)
    d.arrow(10,cy,555,cy,1.4,11); d.text(555,cy+26,it('d'),size=21,anchor='end')
    d.arrow(L+12,cy+18,L+70,cy+18,2,12); d.text(L+40,cy+40,it('d'),size=21)
    d.text(L-6,cy+26,it('A'),size=20,anchor='end'); d.text(M-6,cy+26,it('B'),size=20,anchor='end'); d.text(Rr-6,cy+26,it('C'),size=20,anchor='end')
    d.text(L-6,cy-10,f'{it("θ")}{sub("1")}',size=20,anchor='end'); d.text(Rr+6,cy-10,f'{it("θ")}{sub("2")}',size=20,anchor='start')
    save(med,42,'diagram',d)
    # options: temperature vs distance, u in [0,2] (A=0, B=1, C=2), value 1 = θ1, 0 = θ2
    h1=hermite(0.75,-0.5,0,-1.0,1,2)
    h4=hermite(1,-1.6,0.33,-0.33,0,1)
    h5=hermite(1,-1.25,0,0,0,2)
    curves={
     1: lambda u: 1-0.25*u*u if u<=1 else h1(u),
     2: lambda u: 0.5*(1+math.cos(math.pi*u/2)),
     3: lambda u: 1-0.22*u*u if u<=1 else 0.78*(2-u)**2,
     4: lambda u: h4(u) if u<=1 else 0.33*(2-u),
     5: h5,
    }
    ox,oy,sx=50,175,95; y1,y2=55,140
    for n,f in curves.items():
        d=D(320,215)
        d.arrow(ox,oy,ox,15,1.8,11); d.arrow(ox,oy,ox+2*sx+50,oy,1.8,11)
        d.text(ox-4,14,it('θ'),size=19,anchor='end')
        for k,lab in enumerate('ABC'):
            d.text(ox+k*sx,oy+24,it(lab),size=19)
        d.text(ox+2*sx+46,oy+24,it('d'),size=19)
        d.line(ox,y1,ox+2*sx,y1,1.2,'4 4'); d.line(ox,y2,ox+2*sx,y2,1.2,'4 4')
        d.line(ox+sx,y1,ox+sx,oy,1.2,'4 4'); d.line(ox+2*sx,y1,ox+2*sx,oy,1.2,'4 4')
        d.text(ox-6,y1+6,f'{it("θ")}{sub("1")}',size=19,anchor='end'); d.text(ox-6,y2+6,f'{it("θ")}{sub("2")}',size=19,anchor='end')
        d.poly([(ox+u/50*sx, y2-(y2-y1)*f(u/50)) for u in range(0,101)],w=1.8)
        save(med,42,f'option-{n}',d)


WORDS['dielectric']={'ta':['மின்னுழையத்','தகடு'],'si':['පාරවිද්\u200dයුත්','පුවරුව']}

@reg(43)
def q43(med):
    ox,oy,sx,H=45,175,62,140   # u = r/R, value 1 -> top tick
    Y=lambda v: oy-H*v
    out=lambda top: (lambda u: top*(2/u)**2)
    curves={
     1:[(1,2,lambda u:(1/u)**2),(2,3.75,out(0.5))],
     2:[(1,2,lambda u:(2-u)**2),(2,3.75,out(0.5))],
     3:[(1,2,lambda u:0.5*(1/u)**2),(2,3.75,out(1.0))],
     4:[(1,1.8,lambda u:((1.8-u)/0.8)**2),(2,3.75,out(0.5))],
     5:[(0,1,lambda u:u),(1,2,lambda u:(2-u)**2),(2,3.75,out(0.5))],
    }
    for n,segs in curves.items():
        d=D(320,215)
        d.arrow(ox,oy,ox,15,1.8,11); d.arrow(ox,oy,ox+4*sx+20,oy,1.8,11)
        d.text(ox-6,22,it('E'),size=19,anchor='end'); d.text(ox+4*sx+18,oy+24,it('r'),size=19)
        d.text(ox-8,oy+2,'0',size=18,anchor='end'); d.text(ox+2,oy+24,'0',size=18)
        d.text(ox+sx,oy+24,it('R'),size=19); d.text(ox+2*sx,oy+24,f'2{it("R")}',size=19)
        for v in (1,0.5): d.line(ox-5,Y(v),ox,Y(v),1.6)
        prev=0
        for a,b,f in segs:
            if abs(f(a)-prev)>1e-6: d.line(ox+a*sx,Y(prev),ox+a*sx,Y(f(a)),1.6)
            d.poly([(ox+(a+(b-a)*k/80)*sx, Y(f(a+(b-a)*k/80))) for k in range(81)],w=1.6)
            prev=f(b)
        save(med,43,f'option-{n}',d)

@reg(44)
def q44(med):
    d=D(380,330); xl,xr=240,320; top,bot=120,280; x=60
    d.raw(f'<rect x="{xl}" y="{top-x-40}" width="{xr-xl}" height="{x+40+x}" fill="#d9d9d9" stroke="#111" stroke-width="1.4"/>')
    d.line(xl,top,xl,bot,4); d.line(xr,top,xr,bot,4)
    d.arrow(xl-25,(top+bot)/2,xl-25,top,1.3,10); d.arrow(xl-25,(top+bot)/2,xl-25,bot,1.3,10)
    d.text(xl-38,(top+bot)/2+6,it('L'),size=20,anchor='end')
    d.arrow(xr+22,top+x/2,xr+22,top,1.3,10); d.arrow(xr+22,top+x/2,xr+22,top+x,1.3,10)
    d.text(xr+32,top+x/2+6,it('x'),size=20,anchor='start')
    d.arrow((xl+xr)/2,bot+16,xl,bot+16,1.3,10); d.arrow((xl+xr)/2,bot+16,xr,bot+16,1.3,10)
    d.text((xl+xr)/2,bot+42,it('d'),size=20)
    w=WORDS['dielectric'][med] or WORDS['dielectric']['ta']
    ntext(d,80,190,w[0],med,size=17); 
    if len(w)>1: ntext(d,80,214,w[1],med,size=17)
    d.arrow(110,168,xl+8,top-50,1.3,11)
    save(med,44,'diagram',d)

@reg(45)
def q45(med):
    d=D(330,240)
    d.line(20,40,310,40); d.arrow(120,18,180,18,1.6,11); d.text(140,12,it('I'),size=20)
    bx,by,bw,bh=100,105,110,115
    d.rect(bx,by,bw,bh)
    d.arrow(bx,72,bx,42,1.2,9); d.arrow(bx,72,bx,by-2,1.2,9); d.text(bx-8,80,it('d'),size=20,anchor='end')
    d.arrow(bx+bw+12,by+70,bx+bw+80,by+70,1.6,11)
    d.text(bx+bw+48,by+58,it('v'),size=20); d.arrow(bx+bw+41,by+40,bx+bw+56,by+40,1.1,6)
    save(med,45,'diagram',d)
    ox,oy,w,h=40,170,230,150
    for n in range(1,6):
        d=D(310,200)
        d.arrow(ox,oy,ox,oy-h,1.8,11); d.arrow(ox,oy,ox+w,oy,1.8,11)
        d.text(ox-12,oy-h+8,it('i'),size=19); d.text(ox+w+4,oy+22,it('t'),size=19,anchor='start')
        d.text(ox-8,oy+2,'0',size=18,anchor='end'); d.text(ox+6,oy+22,'0',size=18)
        if n==1: d.line(ox,oy-75,ox+190,oy-75,1.8)
        if n==2: d.line(ox,oy-1.5,ox+190,oy-1.5,3.2)
        if n==3: d.line(ox,oy,ox+140,oy-135,1.8)
        if n==4: d.poly([(ox+u*1.35, oy-135*(u/100)**3) for u in range(0,101)],w=1.8)
        if n==5: d.poly([(ox+u*1.4, oy-125*(1-math.exp(-u/40))/(1-math.exp(-2.5))) for u in range(0,101)],w=1.8)
        save(med,45,f'option-{n}',d)


@reg(49)
def q49(med):
    d=D(420,300); L,Rr,T,M,B=30,400,70,165,260
    d.line(L,T,L,B); d.line(Rr,T,Rr,B)
    for y in (T,B): d.line(L,y,Rr,y); 
    d.raw(f'<rect x="150" y="{T-10}" width="70" height="20" fill="white"/><rect x="150" y="{B-10}" width="70" height="20" fill="white"/>')
    d.resistor(150,T,220,T,n=6,amp=7,length=56); d.resistor(150,B,220,B,n=6,amp=7,length=56)
    d.line(L,M,150,M); d.resistor(150,M,220,M,n=6,amp=7,length=56); d.line(220,M,300,M); d.cell(305,M,long=34,short=16,gap=10); d.line(310,M,Rr,M)
    d.arrowhead(320,T,0,13); d.arrowhead(320,B,0,13); d.arrowhead(48,M,180,13)
    d.text(185,T-20,f'{it("R")}{sub("2")}',size=20); d.text(322,T-20,f'{it("I")}{sub("2")}',size=20)
    d.text(185,M-20,f'{it("R")}{sub("3")}',size=20); d.text(305,M-26,it('E'),size=20); d.text(55,M-20,f'{it("I")}{sub("3")}',size=20)
    d.text(185,B+32,f'{it("R")}{sub("1")}',size=20); d.text(322,B+32,f'{it("I")}{sub("1")}',size=20)
    save(med,49,'diagram',d)

@reg(50)
def q50(med):
    d=D(330,320); ox,oy=40,280
    d.arrow(ox,oy,ox,15,1.8,11); d.arrow(ox,oy,310,oy,1.8,11)
    d.text(ox-12,26,it('y'),size=21); d.text(305,oy+26,it('x'),size=21); d.text(ox-10,oy+24,it('O'),size=21,anchor='end')
    d.text(ox+4,oy-8,f'+{it("q")}',size=18,anchor='start')
    xs=[ox+28+k*40 for k in range(6)]; ys=[oy-28-k*41 for k in range(6)]
    for x in xs:
        for y in ys: d.dot(x,y,3.6)
    for k in range(5):
        x=(xs[k]+xs[k+1])/2; d.arrow(x,ys[1]+8,x,ys[3]-14,1.6,11)
    d.text((xs[2]+xs[3])/2+4,(ys[1]+ys[2])/2+7,it('E'),size=21,anchor='start'); d.text(xs[3]-18,ys[5]-14,it('B'),size=21)
    save(med,50,'diagram',d)

if __name__=='__main__':
    qs=[int(a) for a in sys.argv[2:]] or sorted(R)
    for q in qs: R[q](sys.argv[1])
