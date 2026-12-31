/**
 * Compteur par minute, en mémoire. Chaque instance Vercel a le sien : c'est un
 * premier filtre, complété par la règle du pare-feu Vercel, commune à toutes.
 * L'adresse IP ne quitte jamais la mémoire et n'est écrite nulle part.
 */
export function creerLimite(maximum: number, fenetreMs = 60_000) {
  const compteurs = new Map<string, { debut: number; nombre: number }>();

  return (cle: string, maintenant = Date.now()): boolean => {
    for (const [autre, compteur] of compteurs) {
      // Une Map garde l'ordre d'ajout : dès qu'un compteur est récent, la suite l'est aussi.
      if (maintenant - compteur.debut < fenetreMs) break;
      compteurs.delete(autre);
    }
    const compteur = compteurs.get(cle);
    if (!compteur) {
      compteurs.set(cle, { debut: maintenant, nombre: 1 });
      return true;
    }
    compteur.nombre++;
    return compteur.nombre <= maximum;
  };
}
