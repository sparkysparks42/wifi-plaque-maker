"""Regenerate fonts.json. Only needed to add or change fonts.
Setup: npm install (in this folder), pip install fonttools brotli shapely"""
import json
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from shapely.geometry import Polygon

def flat(name):
    p=DecomposingRecordingPen(gs); gs[name].draw(p); cs=[];cur=None
    N=6
    for op,a in p.value:
        if op=='moveTo': cur=[a[0]]
        elif op=='lineTo': cur.append(a[0])
        elif op=='curveTo':
            p0=cur[-1];p1,p2,p3=a
            for i in range(1,N+1):
                t=i/N;u=1-t;cur.append(tuple(u**3*p0[k]+3*u*u*t*p1[k]+3*u*t*t*p2[k]+t**3*p3[k] for k in(0,1)))
        elif op=='qCurveTo':
            pts=list(a); 
            if pts[-1] is None: raise Exception('x')
            p0=cur[-1]; off=pts[:-1]; end=pts[-1]
            for i,c in enumerate(off):
                e=end if i==len(off)-1 else tuple((c[k]+off[i+1][k])/2 for k in(0,1))
                for j in range(1,5):
                    t=j/4;u=1-t;cur.append(tuple(u*u*p0[k]+2*u*t*c[k]+t*t*e[k] for k in(0,1)))
                p0=e
        elif op in('closePath','endPath'): cs.append(cur)
    # nonzero winding: outers one sign, holes other
    def area(c): return sum(c[i-1][0]*c[i][1]-c[i][0]*c[i-1][1] for i in range(len(c)))
    if not cs: return []
    cs.sort(key=lambda c:-abs(area(c))); s=area(cs[0])>0; o=Polygon()
    for c in cs:
        q=Polygon(c).buffer(0); o=o.union(q) if (area(c)>0)==s else o.difference(q)
    o=o.simplify(2*upm/1000)
    out=[]
    for g in getattr(o,'geoms',[o]):
        for r in [g.exterior,*g.interiors]:
            c=[]
            for x,y in list(r.coords)[:-1]: c+=[round(x*1000/upm),round(y*1000/upm)]
            out.append(c)
    return out
L=[('Atkinson Hyperlegible Mono','atkinson-hyperlegible-mono',800,1),('Inter','inter',700,0),('JetBrains Mono','jetbrains-mono',800,1),('Lato','lato',700,0),('Montserrat','montserrat',700,0),('Nunito','nunito',800,0),('Open Sans','open-sans',700,0),('Poppins','poppins',700,0),('Roboto','roboto',700,0),('Roboto Slab','roboto-slab',700,0)]
out=[]
for name,d,w,clear in L:
    f=TTFont(f'node_modules/@fontsource/{d}/files/{d}-latin-{w}-normal.woff2')
    gs=f.getGlyphSet(); cm=f.getBestCmap(); upm=f['head'].unitsPerEm
    ch=[c for c in list(range(32,127))+list(range(0xa1,0x100))+[0x2019,0x2018,0x201c,0x201d,0x2013,0x2014,0x20ac] if c in cm and c!=0xad]
    G={chr(c):flat(cm[c]) for c in ch if c!=32}; W={chr(c):round(gs[cm[c]].width*1000/upm) for c in ch}
    H=G['H'][0]; cap=max(H[1::2])
    out.append(dict(name=name,clear=clear,cap=cap,w=W,g=G))
s=json.dumps(out,separators=(',',':'),ensure_ascii=False);open('fonts.json','w',encoding='utf-8').write(s);print(len(out),'fonts',len(s))
