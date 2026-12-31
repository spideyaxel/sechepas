/*
 * Vient de Papillon 8.6.2 (https://github.com/PapillonApp/Papillon), GPL-3.0.
 * Modifié pour Sèchepas le 31/12/2026.
 */
import type { Fetcher } from "@literate.ink/utilities";

import type { CodeRelais } from "@/relais";

export class ErreurRelais extends Error {
  constructor(public readonly code: CodeRelais | "hors-ligne") {
    super(code);
    this.name = "ErreurRelais";
  }
}

const NOUVEL_ESSAI_MS = [600, 2000];
const attendre = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function appelerRelais(demande: { url: string; methode: string; corps?: string }) {
  let reponse: Response;
  try {
    reponse = await fetch("/api/relais", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Sechepas": "1" },
      body: JSON.stringify(demande),
      cache: "no-store",
      credentials: "omit",
    });
  } catch {
    throw new ErreurRelais("hors-ligne");
  }
  const resultat = await reponse.json().catch(() => null);
  if (!reponse.ok || typeof resultat?.contenu !== "string") {
    throw new ErreurRelais(resultat?.erreur ?? (reponse.status === 429 ? "limite" : "injoignable"));
  }
  return resultat as { statut: number; contenu: string };
}

/**
 * Papillon appelle PRONOTE directement ; un navigateur ne peut pas, donc on
 * passe par le relais. Le navigateur garde la session, le relais n'en sait rien.
 *
 * On réessaie sur une coupure réseau : si elle tombe juste après
 * l'authentification, l'abandon ferait perdre le nouveau jeton, et l'élève
 * devrait refaire un QR code.
 */
export const customFetcher: Fetcher = async ({ url, method = "GET", content }) => {
  const demande = { url: url.href, methode: method, corps: method === "GET" ? undefined : content };
  for (let essai = 0; ; essai++) {
    try {
      const { statut, contenu } = await appelerRelais(demande);
      return { status: statut, content: contenu, headers: {} };
    } catch (erreur) {
      const coupure = erreur instanceof ErreurRelais && ["hors-ligne", "injoignable"].includes(erreur.code);
      if (!coupure || essai >= NOUVEL_ESSAI_MS.length || !navigator.onLine) throw erreur;
      await attendre(NOUVEL_ESSAI_MS[essai]);
    }
  }
};
