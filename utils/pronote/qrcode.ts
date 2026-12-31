/** Contenu du QR code fabriqué par PRONOTE. Le jeton et l'identifiant sont chiffrés par le PIN. */
export interface CodeQr {
  jeton: string;
  login: string;
  url: string;
}

export type LectureQr = { ok: true; qr: CodeQr } | { ok: false; raison: "autre" | "pas-eleve" };

export function lireCodeQr(texte: string): LectureQr {
  let contenu: Partial<Record<keyof CodeQr, unknown>> | null;
  try {
    contenu = JSON.parse(texte);
  } catch {
    return { ok: false, raison: "autre" };
  }
  const { jeton, login, url } = contenu ?? {};
  if (typeof jeton !== "string" || typeof login !== "string" || typeof url !== "string") return { ok: false, raison: "autre" };
  if (!/^[0-9a-f]+$/i.test(jeton) || !/^[0-9a-f]+$/i.test(login) || !URL.canParse(url)) return { ok: false, raison: "autre" };

  const adresse = new URL(url);
  if (!/\/mobile\.\w+\.html$/.test(adresse.pathname)) return { ok: false, raison: "autre" };
  if (!adresse.pathname.endsWith("/mobile.eleve.html")) return { ok: false, raison: "pas-eleve" };
  // Le relais ne parle qu'en HTTPS, même si un vieux serveur annonce du HTTP.
  adresse.protocol = "https:";
  return { ok: true, qr: { jeton, login, url: adresse.origin + adresse.pathname } };
}
