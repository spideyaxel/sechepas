import jsQR from "jsqr";

const pixels = (source: CanvasImageSource, [x, y, l, h]: Rectangle, largeur: number, hauteur: number): ImageData | null => {
  const toile = document.createElement("canvas");
  toile.width = largeur;
  toile.height = hauteur;
  const contexte = toile.getContext("2d", { willReadFrequently: true });
  if (!contexte) return null;
  contexte.fillStyle = "#fff";
  contexte.fillRect(0, 0, largeur, hauteur);
  contexte.imageSmoothingQuality = "high";
  contexte.drawImage(source, x, y, l, h, 0, 0, largeur, hauteur);
  return contexte.getImageData(0, 0, largeur, hauteur);
};
type Rectangle = readonly [x: number, y: number, largeur: number, hauteur: number];

const decoder = (image: ImageData | null, inverse: boolean): string | null =>
  (image && jsQR(image.data, image.width, image.height, { inversionAttempts: inverse ? "attemptBoth" : "dontInvert" })?.data) || null;

const reduire = (largeur: number, hauteur: number, cote: number) => {
  const rapport = Math.min(1, cote / Math.max(largeur, hauteur));
  return [Math.round(largeur * rapport), Math.round(hauteur * rapport)] as const;
};

const clarte = ({ data }: ImageData, i: number) => (data[i * 4] * 3 + data[i * 4 + 1] * 6 + data[i * 4 + 2]) / 10;

/**
 * Où est le QR code ? Un carré rempli de petits contrastes, dans les deux sens.
 *
 * En version ordinateur, une capture montre toute la page et le QR code y est
 * minuscule : jsQR s'y perd, alors qu'il le lit très bien une fois recadré.
 */
export function trouverZone(image: ImageData): { x: number; y: number; cote: number } | null {
  const CASE = 12;
  const { width: largeur, height: hauteur } = image;
  const [colonnes, lignes] = [Math.floor(largeur / CASE), Math.floor(hauteur / CASE)];
  const sombre = Uint8Array.from({ length: largeur * hauteur }, (_, i) => (clarte(image, i) < 128 ? 1 : 0));

  // Somme des cases contrastées au-dessus et à gauche : le compte d'un carré se lit ensuite en quatre valeurs.
  const pas = colonnes + 1;
  const sommes = new Int32Array(pas * (lignes + 1));
  for (let l = 0; l < lignes; l++) {
    for (let c = 0; c < colonnes; c++) {
      let [aCote, dessous] = [0, 0];
      for (let y = l * CASE; y < (l + 1) * CASE; y++) {
        for (let x = c * CASE; x < (c + 1) * CASE; x++) {
          const i = y * largeur + x;
          if (x + 1 < largeur && sombre[i] !== sombre[i + 1]) aCote++;
          if (y + 1 < hauteur && sombre[i] !== sombre[i + largeur]) dessous++;
        }
      }
      const contrastee = Math.min(aCote, dessous) >= CASE * CASE * .03 ? 1 : 0;
      sommes[(l + 1) * pas + c + 1] = contrastee + sommes[l * pas + c + 1] + sommes[(l + 1) * pas + c] - sommes[l * pas + c];
    }
  }

  // Le plus grand carré rempli aux quatre cinquièmes : un texte a des lignes vides, pas un QR code.
  for (let cote = Math.min(colonnes, lignes); cote >= 8; cote--) {
    let [meilleur, x, y] = [0, 0, 0];
    for (let l = 0; l + cote <= lignes; l++) {
      for (let c = 0; c + cote <= colonnes; c++) {
        const compte = sommes[(l + cote) * pas + c + cote] - sommes[l * pas + c + cote] - sommes[(l + cote) * pas + c] + sommes[l * pas + c];
        if (compte > meilleur) [meilleur, x, y] = [compte, c, l];
      }
    }
    if (meilleur >= cote * cote * .8) return { x: x * CASE, y: y * CASE, cote: cote * CASE };
  }
  return null;
}

/** Tout noir ou tout blanc : sur une capture, la lumière est la même partout. */
function trancher(image: ImageData | null): ImageData | null {
  if (!image) return null;
  const clartes = Float32Array.from({ length: image.width * image.height }, (_, i) => clarte(image, i));
  const [min, max] = clartes.reduce(([bas, haut], valeur) => [Math.min(bas, valeur), Math.max(haut, valeur)], [255, 0]);
  const seuil = (min + max) / 2;
  clartes.forEach((valeur, i) => image.data.fill(valeur < seuil ? 0 : 255, i * 4, i * 4 + 3));
  return image;
}

/** Cherche un QR code dans une photo ou une capture d'écran : en entier, puis recadré, puis à d'autres tailles. */
export async function lireImage(fichier: Blob): Promise<string | null> {
  const image = await createImageBitmap(fichier);
  const entiere = [0, 0, image.width, image.height] as const;
  const vue = (cote: number) => pixels(image, entiere, ...reduire(image.width, image.height, cote));

  function* essais(): Generator<ImageData | null> {
    yield vue(1000);
    const grande = vue(2600);
    const zone = grande && trouverZone(grande);
    if (zone) {
      const rapport = image.width / grande.width;
      for (const marge of [.1, .35]) {
        const cote = zone.cote * (1 + 2 * marge) * rapport;
        const cadre = [(zone.x - zone.cote * marge) * rapport, (zone.y - zone.cote * marge) * rapport, cote, cote] as const;
        for (const taille of [800, 520, 1200]) yield trancher(pixels(image, cadre, taille, taille));
      }
    }
    yield vue(1800);
    yield vue(600);
  }

  try {
    for (const essai of essais()) {
      const trouve = decoder(essai, true);
      if (trouve) return trouve;
    }
    return null;
  } finally {
    image.close();
  }
}

/** Lit la caméra jusqu'à trouver un QR code. Renvoie de quoi l'éteindre. */
export async function lireCamera(video: HTMLVideoElement, trouver: (texte: string) => void): Promise<() => void> {
  const flux = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 1280 } },
  });
  let minuteur: ReturnType<typeof setTimeout>;
  let arretee = false;
  const arreter = () => {
    arretee = true;
    clearTimeout(minuteur);
    for (const piste of flux.getTracks()) piste.stop();
    video.srcObject = null;
  };

  video.srcObject = flux;
  await video.play();
  const chercher = () => {
    if (arretee) return;
    const { videoWidth: largeur, videoHeight: hauteur } = video;
    const texte = largeur > 0 ? decoder(pixels(video, [0, 0, largeur, hauteur], ...reduire(largeur, hauteur, 800)), false) : null;
    if (texte) trouver(texte);
    minuteur = setTimeout(chercher, 180);
  };
  chercher();
  return arreter;
}
