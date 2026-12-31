"""
Gonfle une forme plate comme une goutte d'encre, puis l'éclaire. Sert au logo, à
l'icône, aux lettres du titre et à la mascotte.

Les images de `src/images` et de `public/icones` sortent d'ici :
    pip install fonttools brotli uharfbuzz skia-python numpy scipy pillow potracer
    python3 dessins/tout.py
"""
from pathlib import Path

import numpy as np, skia, uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen
from scipy import ndimage, sparse
from scipy.sparse.linalg import cg

RACINE = Path(__file__).resolve().parent.parent
POLICE = RACINE / "src/polices/anybody.woff2"

def police(etirement):
    """La police Anybody du site, figée à cet étirement."""
    from fontTools.varLib import instancer
    sortie = Path("/tmp") / f"anybody-{etirement}.ttf"
    if not sortie.exists():
        tt = TTFont(POLICE); tt.flavor = None
        instancer.instantiateVariableFont(tt, {"wdth": etirement}).save(sortie)
    return str(sortie)

class PlumeSkia(BasePen):
    def __init__(self, gs): super().__init__(gs); self.p = skia.Path()
    def _moveTo(self, a): self.p.moveTo(*a)
    def _lineTo(self, a): self.p.lineTo(*a)
    def _curveToOne(self, a, b, c): self.p.cubicTo(*a, *b, *c)
    def _qCurveToOne(self, a, b): self.p.quadTo(*a, *b)
    def _closePath(self): self.p.close()

def glyphes(texte, police):
    """Tracés des lettres, placées avec leur crénage. Unités de la police, y vers le bas."""
    blob = hb.Blob.from_file_path(police); face = hb.Face(blob); font = hb.Font(face)
    buf = hb.Buffer(); buf.add_str(texte); buf.guess_segment_properties(); hb.shape(font, buf, {"kern": True})
    tt = TTFont(police); gs = tt.getGlyphSet(); ordre = tt.getGlyphOrder(); x = 0; sortie = []
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        pen = PlumeSkia(gs); gs[ordre[info.codepoint]].draw(pen)
        m = skia.Matrix(); m.setScale(1, -1); m.postTranslate(x + pos.x_offset, 0); pen.p.transform(m)
        sortie.append(pen.p); x += pos.x_advance
    return sortie, x

def masque(chemins, l, h, matrice):
    """Rasterise des tracés (blanc sur noir), en flottants 0..1."""
    s = skia.Surface(l, h); c = s.getCanvas(); c.clear(skia.ColorBLACK); c.concat(matrice)
    p = skia.Paint(AntiAlias=True, Color=skia.ColorWHITE)
    for chemin in chemins: c.drawPath(chemin, p)
    return s.makeImageSnapshot().toarray()[:, :, 0].astype(np.float32) / 255

def baver(m, rayon, seuil=.5):
    """L'encre bave un peu : les angles s'arrondissent, les creux se remplissent."""
    f = ndimage.gaussian_filter(m, rayon)
    return np.clip((f - seuil) * rayon * 1.6 + .5, 0, 1)

def gonfler(m):
    """Résout la forme d'une membrane gonflée sur le masque : bombée, sans arête."""
    def resoudre(dedans, depart):
        n = int(dedans.sum()); idx = -np.ones(dedans.shape, np.int64); idx[dedans] = np.arange(n)
        ys, xs = np.nonzero(dedans); lignes, cols = [], []
        for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
            y2, x2 = ys + dy, xs + dx
            ok = (y2 >= 0) & (y2 < dedans.shape[0]) & (x2 >= 0) & (x2 < dedans.shape[1])
            v = np.full(n, -1); v[ok] = idx[y2[ok], x2[ok]]; bon = v >= 0
            lignes.append(np.nonzero(bon)[0]); cols.append(v[bon])
        l, c = np.concatenate(lignes), np.concatenate(cols)
        a = sparse.csr_matrix((np.full(len(l), -1.), (l, c)), shape=(n, n)) + sparse.diags(np.full(n, 4.))
        u, _ = cg(a, np.ones(n), x0=None if depart is None else depart[dedans], rtol=1e-4, maxiter=400)
        r = np.zeros(dedans.shape); r[dedans] = u; return r
    tailles = [m]
    while max(tailles[-1].shape) > 260: tailles.append(ndimage.zoom(tailles[-1], .5, order=1))
    u = None
    for t in reversed(tailles):
        depart = None if u is None else np.maximum(0, ndimage.zoom(u, (t.shape[0] / u.shape[0], t.shape[1] / u.shape[1]), order=1) * 4)
        u = resoudre(t > .5, depart)
    return np.sqrt(np.maximum(u, 0))

def rgb(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
def lisse(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def boite(x, y, cx, cy, l, h, flou, r=.06):
    dx, dy = np.abs(x - cx) - l + r, np.abs(y - cy) - h + r
    d = np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) + np.minimum(np.maximum(dx, dy), 0) - r
    return 1 - lisse(-flou, flou, d)

def eclairer(m, h, clair, base, ombre, rebond, relief=1., reflet=1.):
    """Encre brillante : volume, fenêtre de studio en reflet, liseré coloré venu du dessous."""
    gy, gx = np.gradient(ndimage.gaussian_filter(h, 1.2) * relief)
    n = np.stack([-gx, -gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    nx, ny, nz = n[..., 0], n[..., 1], n[..., 2]
    rx, ry, rz = 2 * nz * nx, 2 * nz * ny, 2 * nz * nz - 1
    lum = np.clip(nx * -.42 + ny * -.62 + nz * .66, -1, 1)
    c = rgb(ombre) + (rgb(base) - rgb(ombre)) * lisse(-.35, .45, lum)[..., None]
    c = c + (rgb(clair) - c) * lisse(.45, 1.0, lum)[..., None] * .85
    # La lumière traverse l'encre et ressort en bas.
    c = c + (rgb(rebond) - c) * (lisse(.25, .95, ny * .85 + nx * .25) * (1 - nz) ** .8)[..., None] * .75
    fen = boite(rx, ry, -.40, -.62, .27, .17, .035) * lisse(-.3, .2, rz)
    fen2 = boite(rx, ry, .16, -.80, .10, .09, .03) * .55
    bande = boite(rx, ry, .93, .02, .05, .42, .05) * .38
    fres = (1 - nz) ** 4 * .35
    eclat = np.clip((fen * .95 + fen2 + bande) * reflet, 0, 1)
    c = c + (1 - c) * eclat[..., None]
    c = c + (rgb(clair) - c) * (fres * (1 - lisse(0, .6, ny)))[..., None]
    return np.dstack([np.clip(c, 0, 1), m])

def poser(fond, dessus, x=0, y=0):
    h, l = dessus.shape[:2]; z = fond[y:y + h, x:x + l]; a = dessus[..., 3:4]
    z[..., :3] = dessus[..., :3] * a + z[..., :3] * (1 - a) if z.shape[2] == 3 else z[..., :3]
    if z.shape[2] == 4:
        ao = a + z[..., 3:4] * (1 - a); z[..., :3] = np.where(ao > 0, (dessus[..., :3] * a + z[..., :3] * z[..., 3:4] * (1 - a)) / np.maximum(ao, 1e-6), 0); z[..., 3:4] = ao
    return fond

def enregistrer(im, chemin, taille=None):
    from PIL import Image
    chemin = str(chemin)
    a = (np.clip(im, 0, 1) * 255 + .5).astype(np.uint8); i = Image.fromarray(a, "RGBA" if a.shape[2] == 4 else "RGB")
    if taille:
        if i.mode == "RGBA":  # Réduit en alpha prémultiplié : pas de liseré sombre.
            p = np.asarray(i).astype(np.float32); p[..., :3] *= p[..., 3:4] / 255
            q = np.dstack([np.asarray(Image.fromarray(p[..., k]).resize(taille, Image.LANCZOS)) for k in range(4)]); al = np.maximum(q[..., 3:4], 1e-3)
            q[..., :3] = np.where(q[..., 3:4] > .5, q[..., :3] / al * 255, 0); i = Image.fromarray(np.clip(q + .5, 0, 255).astype(np.uint8), "RGBA")
        else: i = i.resize(taille, Image.LANCZOS)
    i.save(chemin, **({"quality": 90, "method": 6} if chemin.endswith("webp") else {}))

def goutte(cx, cy, r, angle=-38, etire=1.):
    """La goutte de l'accent : pointe ronde, ventre plein. (cx, cy) est le centre du ventre."""
    p = skia.Path()
    p.moveTo(-.10 * r, -1.86 * r * etire)
    p.cubicTo(-.04 * r, -1.98 * r * etire, .04 * r, -1.98 * r * etire, .10 * r, -1.86 * r * etire)
    p.cubicTo(.40 * r, -1.22 * r, 1.0 * r, -.72 * r, 1.0 * r, 0)
    p.cubicTo(1.0 * r, .553 * r, .553 * r, 1.0 * r, 0, 1.0 * r)
    p.cubicTo(-.553 * r, 1.0 * r, -1.0 * r, .553 * r, -1.0 * r, 0)
    p.cubicTo(-1.0 * r, -.72 * r, -.40 * r, -1.22 * r, -.10 * r, -1.86 * r * etire); p.close()
    m = skia.Matrix(); m.setRotate(angle); m.postTranslate(cx, cy); p.transform(m); return p
