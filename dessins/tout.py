"""Refait toutes les images du site."""
import icone, lettres, mascotte, plats

for dessin in (mascotte, lettres, plats, icone):
    dessin.tout()
    print(dessin.__name__, "fait")
