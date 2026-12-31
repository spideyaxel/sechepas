import type { ErreurRelais } from "@/utils/pronote/fetcher";

export interface Souci {
  titre: string;
  aide: string;
  /** Le lien avec PRONOTE est rompu : il faut refaire un QR code. */
  reconnexion?: boolean;
}

// Pawnote nomme ses erreurs : on passe par le nom, qui survit à la minification.
const PAR_NOM: Record<string, Souci> = {
  BadCredentialsError: { titre: "PRONOTE ne reconnaît plus ce lien", aide: "Refais un QR code dans PRONOTE et scanne-le.", reconnexion: true },
  AuthenticateError: { titre: "PRONOTE a refusé la connexion", aide: "Refais un QR code dans PRONOTE et scanne-le.", reconnexion: true },
  IdentifiantsPerdus: { titre: "Le lien avec PRONOTE a disparu", aide: "Refais un QR code dans PRONOTE et scanne-le.", reconnexion: true },
  AccountDisabledError: { titre: "Ton compte PRONOTE est désactivé", aide: "Seul ton établissement peut le réactiver." },
  AccessDeniedError: { titre: "PRONOTE refuse l’accès", aide: "Ton établissement a peut-être fermé cet espace." },
  ReglageRequis: { titre: "PRONOTE veut d’abord un réglage", aide: "Ouvre PRONOTE, choisis le mot de passe ou la double authentification demandés, puis refais un QR code." },
  SuspendedIPError: { titre: "PRONOTE bloque notre relais pour l’instant", aide: "Trop d’essais ratés. Attends 30 minutes avant de recommencer." },
  RateLimitedError: { titre: "PRONOTE demande une pause", aide: "Réessaie dans quelques minutes." },
  BusyPageError: { titre: "PRONOTE est débordé", aide: "Réessaie dans quelques minutes." },
  PageUnavailableError: { titre: "PRONOTE est indisponible", aide: "Il est souvent en maintenance la nuit et pendant les vacances." },
  SessionExpiredError: { titre: "PRONOTE a coupé la session", aide: "Appuie sur Actualiser pour la rouvrir." },
};

const PAR_RELAIS: Record<ErreurRelais["code"], Souci> = {
  "hors-ligne": { titre: "Pas de réseau", aide: "Tes dernières données restent là." },
  limite: { titre: "Trop de demandes d’un coup", aide: "Attends une minute, puis réessaie." },
  injoignable: { titre: "Le serveur PRONOTE ne répond pas", aide: "Réessaie dans quelques minutes." },
  "pas-pronote": { titre: "Ce serveur n’a pas l’air d’être PRONOTE", aide: "Refais le QR code depuis l’espace élève de PRONOTE." },
  adresse: { titre: "Adresse PRONOTE refusée", aide: "Le relais n’accepte que les serveurs PRONOTE publics." },
  demande: { titre: "Adresse PRONOTE refusée", aide: "Le relais n’accepte que l’espace élève, en HTTPS." },
  origine: { titre: "Le relais a refusé la demande", aide: "Recharge la page, puis réessaie." },
};

export const INATTENDU: Souci = { titre: "PRONOTE a répondu quelque chose d’inattendu", aide: "Réessaie. Si ça continue, PRONOTE a peut-être changé." };

export function expliquer(erreur: unknown): Souci {
  if (erreur instanceof Error) {
    if ("code" in erreur && erreur.name === "ErreurRelais") return PAR_RELAIS[erreur.code as ErreurRelais["code"]] ?? PAR_RELAIS.injoignable;
    if (PAR_NOM[erreur.name]) return PAR_NOM[erreur.name];
  }
  return INATTENDU;
}
