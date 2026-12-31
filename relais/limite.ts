import { createHash, randomUUID } from "node:crypto";

/** Un petit carnet partagé entre les instances. Tout s'y efface en une minute. */
export interface Carnet {
  lire: (cle: string) => Promise<Record<string, number> | null>;
  ecrire: (cle: string, comptes: Record<string, number>) => Promise<void>;
}

const FENETRE_MS = 60_000;
// Un élève fait une quinzaine de demandes par synchro : il ne touche presque jamais au carnet.
const PAS = 20;

/**
 * Limite par minute et par adresse IP.
 *
 * Vercel répartit les demandes sur plusieurs instances. Chacune compte dans sa
 * mémoire et, toutes les 20 demandes, note son total dans le carnet et lit
 * celui des autres. Chaque instance n'écrit que sa propre ligne : si deux
 * écritures se croisent, la suivante répare. Le carnet ne contient qu'une
 * empreinte de l'IP, propre à la minute en cours, et des nombres.
 */
export function creerLimite(maximum: number, carnet?: Carnet) {
  const moi = randomUUID();
  const compteurs = new Map<string, { nombre: number; bloque: boolean }>();
  let minute = 0;

  return async (ip: string, maintenant = Date.now()): Promise<boolean> => {
    const actuelle = Math.floor(maintenant / FENETRE_MS);
    if (actuelle !== minute) {
      compteurs.clear();
      minute = actuelle;
    }
    const compteur = compteurs.get(ip) ?? { nombre: 0, bloque: false };
    compteurs.set(ip, compteur);
    compteur.nombre++;
    if (compteur.nombre > maximum) compteur.bloque = true;

    if (carnet && !compteur.bloque && compteur.nombre % PAS === 0) {
      const cle = createHash("sha256").update(`${actuelle}:${ip}`).digest("hex");
      try {
        const comptes = { ...await carnet.lire(cle), [moi]: compteur.nombre };
        if (Object.values(comptes).reduce((somme, n) => somme + n, 0) > maximum) compteur.bloque = true;
        await carnet.ecrire(cle, comptes);
      } catch {
        // Carnet indisponible : chaque instance continue avec son propre compte.
      }
    }
    return !compteur.bloque;
  };
}
