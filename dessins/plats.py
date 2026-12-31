"""Versions plates du logo, en vecteur, pour la barre, le README et l'onglet du navigateur."""
from encre import *
import potrace

ICONES = RACINE / "public/icones"

def vecteur(m, ech, dx=0, dy=0):
    """Masque → tracé SVG, à l'échelle demandée."""
    bm=potrace.Bitmap(m<=.5); pl=bm.trace(turdsize=20,alphamax=1.15,opttolerance=.45); f=lambda p:f"{p.x*ech+dx:.1f} {p.y*ech+dy:.1f}"
    s=""
    for c in pl:
        s+=f"M{f(c.start_point)}"
        for g in c.segments: s+=f"L{f(g.c)}L{f(g.end_point)}" if g.is_corner else f"C{f(g.c1)} {f(g.c2)} {f(g.end_point)}"
        s+="Z"
    return s.replace(".0 "," ").replace(".0L","L").replace(".0C","C").replace(".0Z","Z").replace(".0M","M")
def chemin_goutte(cx,cy,r,angle,etire=1.):
    """La même goutte que la mascotte, en tracé exact."""
    import math
    a=math.radians(angle); c,s=math.cos(a),math.sin(a)
    P=lambda x,y:f"{cx+(x*c-y*s)*r:.1f} {cy+(x*s+y*c)*r:.1f}"
    e=etire
    return (f"M{P(-.10,-1.86*e)}C{P(-.04,-1.98*e)} {P(.04,-1.98*e)} {P(.10,-1.86*e)}C{P(.40,-1.22)} {P(1,-.72)} {P(1,0)}"
            f"C{P(1,.553)} {P(.553,1)} {P(0,1)}C{P(-.553,1)} {P(-1,.553)} {P(-1,0)}C{P(-1,-.72)} {P(-.40,-1.22)} {P(-.10,-1.86*e)}Z")
def tout():
    # Le mot
    ch,_=glyphes("sechepas",police(100)); b=[c.computeTightBounds() for c in ch]
    g,d=min(k.left() for k in b),max(k.right() for k in b); e=3000/(d-g); W,H=3000+80,int(2300*e)
    m=skia.Matrix(); m.setScale(e,e); m.postTranslate(40-g*e,1620*e)
    ma=baver(masque(ch,W,H,m),8,.56); ys,xs=np.nonzero(ma>.5)
    ech=600/ (xs.max()-xs.min()+1); t=vecteur(ma[ys.min():ys.max()+1,xs.min():xs.max()+1],ech)
    k=b[1]; ex=((k.centerX()-g)*e+40-xs.min())*ech; hautx=((k.top()+1620)*e-ys.min())*ech
    r=20.5; gx,gy=ex+1,hautx-21.5
    dg=chemin_goutte(gx,gy,r,-52)
    hautg=gy-1.95*r*0.62-4; dec=max(0,-hautg)+2
    H2=(ys.max()-ys.min()+1)*ech+dec
    for nom,coul in(("logo","#2A3CFF"),("logo-sur-bleu","#FFFFFF")):
        open(ICONES/f"{nom}.svg","w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 {H2:.0f}"><title>Sèchepas</title><g transform="translate(0 {dec:.1f})"><path fill="{coul}" fill-rule="evenodd" d="{t}"/><path fill="#FFE53B" d="{dg}"/></g></svg>\n')
    # L'icône à plat
    T=1024; ch,_=glyphes("e",police(112)); k=ch[0].computeTightBounds(); e=690/k.width()
    m=skia.Matrix(); m.setScale(e,e); m.postTranslate(512-e*k.centerX(),664-e*k.centerY())
    t=vecteur(baver(masque(ch,T,T,m),10),.5)
    cx,cy,r=556,258,150
    dg=chemin_goutte(cx/2,cy/2,r/2,-56,.95)
    yeux="".join(f'<rect x="{x/2:.1f}" y="{(cy-22)/2:.1f}" width="24" height="46" rx="12"/>' for x in(cx-38,cx+62))
    open(ICONES/"icone.svg","w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="115" fill="#2A3CFF"/><path fill="#fff" fill-rule="evenodd" d="{t}"/><path fill="#FFE53B" d="{dg}"/><g fill="#111A4A">{yeux}</g></svg>\n')
