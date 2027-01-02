"""Le badge des notifications : Android n'en garde que la silhouette, en blanc. Une goutte, la pointe en haut à gauche."""
from PIL import Image, ImageDraw

COTE, GRAND = 96, 8
MARGE, PLEIN = 12 * GRAND, 72 * GRAND
image = Image.new("L", (COTE * GRAND, COTE * GRAND), 0)
trait = ImageDraw.Draw(image)
trait.ellipse((MARGE, MARGE, MARGE + PLEIN, MARGE + PLEIN), fill=255)
trait.rounded_rectangle((MARGE, MARGE, MARGE + PLEIN // 2, MARGE + PLEIN // 2), radius=6 * GRAND, fill=255)
masque = image.resize((COTE, COTE), Image.LANCZOS)
blanc = Image.new("RGBA", (COTE, COTE), (255, 255, 255, 0))
blanc.putalpha(masque)
blanc.save("public/icones/badge.png", optimize=True)
