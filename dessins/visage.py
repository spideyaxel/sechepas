"""Le visage de la mascotte, pour les images fixes. Dans l'appli, il est dessiné en SVG (src/composants/Mascotte.tsx)."""
from encre import *

def visage(im, cx, cy, r, humeur="content", regard=(0,0)):
    """Yeux et bouche, dessinés à plat par-dessus."""
    h,l=im.shape[:2]; a=(np.clip(im,0,1)*255).astype(np.uint8)
    if a.shape[2]==3: a=np.dstack([a,np.full((h,l),255,np.uint8)])
    s=skia.Surface(l,h); c=s.getCanvas(); c.clear(0)
    nuit=skia.Paint(AntiAlias=True,Color=skia.Color(0x11,0x1a,0x4a)); blanc=skia.Paint(AntiAlias=True,Color=skia.ColorWHITE)
    for cote in(-1,1):
        x=cx+cote*r*.36+regard[0]*r; y=cy-r*.10+regard[1]*r
        c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x-r*.135,y-r*.27,r*.27,r*.54),r*.135,r*.135),nuit)
        c.drawCircle(x-r*.035,y-r*.13,r*.062,blanc)
    p=skia.Path(); p.moveTo(cx-r*.17+regard[0]*r,cy+r*.33+regard[1]*r); p.cubicTo(cx-r*.10+regard[0]*r,cy+r*.47+regard[1]*r,cx+r*.10+regard[0]*r,cy+r*.47+regard[1]*r,cx+r*.17+regard[0]*r,cy+r*.33+regard[1]*r)
    c.drawPath(p,skia.Paint(AntiAlias=True,Color=skia.Color(0x11,0x1a,0x4a),Style=skia.Paint.kStroke_Style,StrokeWidth=r*.085,StrokeCap=skia.Paint.kRound_Cap))
    v=s.makeImageSnapshot().toarray(colorType=skia.kRGBA_8888_ColorType).astype(np.float32)/255
    base=a.astype(np.float32)/255; al=v[...,3:4]
    base[...,:3]=v[...,:3]*al+base[...,:3]*(1-al); return base if im.shape[2]==4 else base[...,:3]
