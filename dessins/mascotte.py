"""Le corps de la mascotte, sans visage : le visage est dessiné par-dessus, en SVG, pour pouvoir bouger."""
from encre import *

def tout():
    T=1120; r=330; cx,cy=634,668
    mg=masque([goutte(cx,cy,r,angle=-40,etire=.96)],T,T,skia.Matrix()); hg=gonfler(mg)
    im=eclairer(mg,hg,"#fff7a6","#ffdf1a","#f59e00","#ff8a00",relief=1.3)
    ys,xs=np.nonzero(mg>.02); g,h=xs.min()-6,ys.min()-6; c=max(xs.max()+6-g,ys.max()+6-h)
    enregistrer(im[h:h+c,g:g+c],RACINE/"src/images/goutte.webp",(480,480))
