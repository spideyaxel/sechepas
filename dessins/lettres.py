"""Les lettres du grand titre : une image par lettre, gonflée et brillante, avec son ombre."""
from encre import *

SORTIE = RACINE / "src/images/lettres"

def tout():
    SS=2                       # suréchantillonnage
    LARG=1080                  # largeur d'une ligne, en pixels finaux
    lignes=[("seche",92),("pas",150)]
    plan=[]; y0=0
    def bornes(g): return g.computeTightBounds()
    tracees={}
    for n,(texte,etirement) in enumerate(lignes):
        ch,av=glyphes(texte,police(etirement)); b=[bornes(c) for c in ch]
        g,d=min(k.left() for k in b),max(k.right() for k in b); e=LARG/(d-g)
        if n==0: base=1500*e     # place pour le h et la goutte
        else: base=base+1420*e
        for i,(c,k) in enumerate(zip(ch,b)):
            nom=texte[i]+("" if n==0 else "2")
            l,h=k.width()*e,k.height()*e; mg=60
            L,H=int(l+2*mg),int(h+2*mg+30)
            plan.append(dict(nom=nom,x=(k.left()-g)*e-mg,y=base+k.top()*e-mg,l=L,h=H,cx=(k.centerX()-g)*e,cy=base+k.centerY()*e))
            if nom in tracees: continue
            m=skia.Matrix(); m.setScale(e*SS,e*SS); m.postTranslate((mg-k.left()*e)*SS,(mg-k.top()*e)*SS)
            ma=baver(masque([c],L*SS,H*SS,m),(5.5 if n==0 else 5)*SS,.57); ha=gonfler(ma)
            im=eclairer(ma,ha,"#ffffff","#eef0ff","#7484ff","#3346ff",relief=1.2,reflet=.0)
            # Un reflet de fenêtre très doux, à peine visible sur le blanc.
            o=ndimage.gaussian_filter(ndimage.shift(ma,(26*SS,10*SS),order=1),17*SS)*.62
            f=np.zeros((H*SS,L*SS,4)); f[...,:3]=rgb("#060d5e"); f[...,3]=o
            poser(f,im); enregistrer(f,SORTIE/f"{nom}.webp",(L,H)); tracees[nom]=1
    # À recopier dans src/ecrans/Vitrine.tsx si une lettre bouge.
    for p in plan: print({k:round(v,1) if isinstance(v,float) else v for k,v in p.items()})
