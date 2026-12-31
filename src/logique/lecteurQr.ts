import jsQR from "jsqr";

function decoder(source: CanvasImageSource, largeur: number, hauteur: number, inverse: boolean): string | null {
  const toile = document.createElement("canvas");
  toile.width = largeur;
  toile.height = hauteur;
  const contexte = toile.getContext("2d", { willReadFrequently: true });
  if (!contexte) return null;
  contexte.fillStyle = "#fff";
  contexte.fillRect(0, 0, largeur, hauteur);
  contexte.drawImage(source, 0, 0, largeur, hauteur);
  const { data } = contexte.getImageData(0, 0, largeur, hauteur);
  return jsQR(data, largeur, hauteur, { inversionAttempts: inverse ? "attemptBoth" : "dontInvert" })?.data || null;
}

const reduire = (largeur: number, hauteur: number, cote: number) => {
  const rapport = Math.min(1, cote / Math.max(largeur, hauteur));
  return [Math.round(largeur * rapport), Math.round(hauteur * rapport)] as const;
};

/** Cherche un QR code dans une photo ou une capture d'écran, à plusieurs tailles. */
export async function lireImage(fichier: Blob): Promise<string | null> {
  const image = await createImageBitmap(fichier);
  try {
    for (const cote of [1000, 1800, 600]) {
      const trouve = decoder(image, ...reduire(image.width, image.height, cote), true);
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
    const texte = video.videoWidth > 0 ? decoder(video, ...reduire(video.videoWidth, video.videoHeight, 800), false) : null;
    if (texte) trouver(texte);
    minuteur = setTimeout(chercher, 180);
  };
  chercher();
  return arreter;
}
