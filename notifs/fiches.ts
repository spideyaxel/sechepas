import { createHash } from "node:crypto";

import { type Abonnement, lireAbonnement } from "./envoi.js";
import { HEURES } from "./heures.js";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DOSSIER = "abonnes/";

/** Tout ce qu'on sait d'un abonné. Ni nom, ni établissement, ni rien de PRONOTE. */
export interface Fiche {
  abonnement: Abonnement;
  heures: number[];
  /** Pas de réveil avant cette date : les vacances, par exemple. */
  reprise: string;
}

/** Vérifie les heures et la date de reprise. */
export function lireReglage(brut: unknown): Pick<Fiche, "heures" | "reprise"> | null {
  if (typeof brut !== "object" || brut === null) return null;
  const { heures, reprise } = brut as Record<string, unknown>;
  if (!Array.isArray(heures) || typeof reprise !== "string" || (reprise && !DATE.test(reprise))) return null;
  const choisies = HEURES.filter(heure => heures.includes(heure));
  return choisies.length > 0 && choisies.length === heures.length ? { heures: choisies, reprise } : null;
}

/**
 * La fiche tient tout entière dans le nom d'un fichier vide : une seule lecture
 * de la liste suffit pour réveiller tout le monde, et deux inscriptions au même
 * moment ne peuvent pas s'écraser.
 */
export const cheminDe = ({ abonnement: { endpoint, p256dh, auth }, heures, reprise }: Fiche) => [
  `${DOSSIER}${createHash("sha256").update(endpoint).digest("base64url").slice(0, 22)}`,
  heures.join("-"),
  reprise || "0",
  Buffer.from(JSON.stringify([endpoint, p256dh, auth])).toString("base64url"),
].join("/");

export function lireChemin(chemin: string): (Fiche & { qui: string }) | null {
  const [, qui, heures, reprise, donnees] = chemin.split("/");
  try {
    const [endpoint, p256dh, auth] = JSON.parse(Buffer.from(donnees, "base64url").toString()) as unknown[];
    const abonnement = lireAbonnement({ endpoint, p256dh, auth });
    const reglage = lireReglage({ heures: heures.split("-").map(Number), reprise: reprise === "0" ? "" : reprise });
    return abonnement && reglage && { qui, abonnement, ...reglage };
  } catch {
    return null;
  }
}

/** Où sont rangées les fiches et les clés. En ligne, un Vercel Blob privé. */
export interface Magasin {
  /** Les fichiers d'un dossier, du plus ancien au plus récent. */
  lister: (dossier: string) => Promise<string[]>;
  lire: (chemin: string) => Promise<string | null>;
  /** Échoue si le fichier existe déjà, sauf si on demande de le remplacer. */
  ecrire: (chemin: string, contenu: string, remplacer?: boolean) => Promise<unknown>;
  effacer: (chemins: string[]) => Promise<void>;
}

export const toutesLesFiches = (magasin: Magasin) => magasin.lister(DOSSIER);
