"""L'icône : le « è », avec la mascotte en accent."""
from encre import *
from visage import visage

ICONES = RACINE / "public/icones"

def icone(T=1024, marge=0., yeux=True):
    """`marge` réduit le dessin pour les icônes que le téléphone rogne."""
    N=T; k=(1-marge)*N/1024; ox=oy=marge*N/2
    def M(e=1,tx=0,ty=0): m=skia.Matrix(); m.setScale(e*k,e*k); m.postTranslate(ox+tx*k,oy+ty*k); return m
    chem,_=glyphes("e",police(112)); b=chem[0].computeTightBounds(); e=672/b.width()
    ml=baver(masque(chem,N,N,M(e,512-e*b.centerX(),672-e*b.centerY())),10*k); hl=gonfler(ml)
    lettre=eclairer(ml,hl,"#ffffff","#eceeff","#7281ff","#3346ff",relief=1.22,reflet=.0)
    cx,cy,r=552,272,150
    mg=masque([goutte(cx,cy,r,angle=-56,etire=.95)],N,N,M()); hg=gonfler(mg)
    g=eclairer(mg,hg,"#fff7a6","#ffdf1a","#f59e00","#ff8a00",relief=1.3)
    if yeux: g=visage(g,ox+(cx+14)*k,oy+(cy+16)*k,r*1.12*k)
    yy,xx=np.mgrid[0:N,0:N]/N; f=np.zeros((N,N,3)); f[:]=rgb("#2A3CFF")
    f+=(rgb("#7c89ff")-f)*(1-lisse(0,.85,np.hypot(xx-.22,yy-.05)))[...,None]*.75
    f+=(rgb("#1320b0")-f)*lisse(.5,1.3,np.hypot(xx-.2,yy-.05))[...,None]
    def ombre(m,dy,dx,flou,force,sur=1.): 
        o=ndimage.gaussian_filter(ndimage.shift(m,(dy*k,dx*k),order=1),flou*k)*force; f[:]=f+(rgb("#070f66")-f)*(o*sur)[...,None]
    ombre(ml,44,16,34,.6); poser(f,lettre)
    chaud=ndimage.gaussian_filter(mg,46*k); f+=(rgb("#ffe27a")-f)*(np.clip(chaud*1.5,0,1)*.55*ml)[...,None]
    o=ndimage.gaussian_filter(ndimage.shift(mg,(34*k,8*k),order=1),20*k)
    f+=(rgb("#070f66")-f)*(o*.5*(1-ml))[...,None]; f+=(rgb("#4a55c8")-f)*(o*.42*ml)[...,None]
    poser(f,g); return f
def tout():
    f=icone()
    for nom,t in(("icone-512",512),("icone-192",192),("apple-touch-icon",180)): enregistrer(f,ICONES/f"{nom}.png",(t,t))
    enregistrer(icone(marge=.2),ICONES/"icone-maskable-512.png",(512,512))
