import { Pronote } from "@/services/pronote";
import type { Identifiants } from "@/services/pronote/refresh";
import type { PeriodGrades } from "@/services/shared/grade";
import type { Homework } from "@/services/shared/homework";
import { ajouterJours, cleJour, lundiDe } from "@/utils/dates";
import { getCurrentPeriod } from "@/utils/grades/helper/period";
import { loadSubjectFormats } from "@/utils/subjects/utils";

import { expliquer } from "./erreurs";
import type { Donnees, Profil } from "./etat";
import { type Avis, calculerReprise, comparer, JAMAIS, recenser, rediger, type Suivi } from "./logique/nouveautes";
import { ecrireSiConnecte, lire } from "./stockage";

class PinRequis extends Error {
  override name = "PinRequis";
}

export interface Point {
  /** Ce qu'il faut afficher. `null` : on n'a rien pu savoir. */
  avis: Avis | null;
  nonLus: number;
  /** Pas de réveil utile avant ce jour. */
  reprise?: string;
}

const RIEN: Point = { avis: null, nonLus: 0 };

/** Le lien est coupé : on le dit une fois, puis on se tait jusqu'à ce que l'élève revienne. */
function rupture(erreur: unknown): Point {
  const ouvre = { page: "/", discret: false };
  if (erreur instanceof PinRequis) return { ...RIEN, avis: { titre: "PRONOTE veut ton code PIN", texte: "Ouvre Sèchepas pour le taper. D’ici là, pas de notifs.", ...ouvre }, reprise: JAMAIS };
  const { titre, reconnexion } = expliquer(erreur);
  return reconnexion ? { ...RIEN, avis: { titre, texte: "Ouvre Sèchepas pour refaire le lien. D’ici là, pas de notifs.", ...ouvre }, reprise: JAMAIS } : RIEN;
}

/**
 * Le travail du service worker quand on le réveille : aller voir PRONOTE depuis
 * le téléphone, comparer avec ce que l'élève a déjà vu, et dire ce qui a changé.
 * Ce qu'il rapporte est rangé au passage : l'appli s'ouvre déjà à jour.
 */
export async function faireLePoint(maintenant: Date, engager?: () => void): Promise<Point> {
  const [profil, donnees, suivi, perso] = await Promise.all([
    lire<Profil>("profil"), lire<Donnees>("donnees"), lire<Suivi>("suivi"), lire<Homework[]>("perso"), loadSubjectFormats().catch(() => {}),
  ]);
  if (profil?.mode !== "pronote" || !donnees) return RIEN;

  const pronote = new Pronote({
    lire: async () => (await lire<Identifiants>("identifiants")) ?? null,
    ecrire: async identifiants => { await ecrireSiConnecte({ identifiants }); },
    engager,
  }, () => Promise.reject(new PinRequis()));

  let calendrier: Awaited<ReturnType<Pronote["calendrier"]>>;
  try {
    calendrier = await pronote.calendrier();
  } catch (erreur) {
    return rupture(erreur);
  }

  // Chaque partie est indépendante, comme dans l'appli. Les notes d'abord : c'est ce qu'on attend le plus.
  const recu: Partial<Donnees> = {};
  let notes: PeriodGrades | undefined;
  let manque = false;
  const partie = (action: () => Promise<void>) => action().catch(() => { manque = true; });
  const lundi = lundiDe(maintenant);
  await partie(async () => {
    const periodes = await pronote.periodes();
    const actuelle = getCurrentPeriod(periodes, maintenant.getTime());
    if (actuelle) {
      notes = await pronote.notes(actuelle);
      recu.notes = { ...donnees.notes, [actuelle.id]: notes };
    }
    recu.periodes = periodes;
  });
  await partie(async () => { recu.devoirs = await pronote.devoirs(ajouterJours(lundi, -7), ajouterJours(lundi, 34)); });
  if (!recu.periodes && !recu.devoirs) return RIEN;
  await partie(async () => {
    // Le vendredi soir, c'est le lundi qui compte.
    const semaine = lundiDe(ajouterJours(maintenant, maintenant.getDay() === 5 ? 3 : 1));
    recu.semaines = { ...donnees.semaines, [cleJour(semaine)]: await pronote.cours(semaine) };
  });

  const resultat = comparer(suivi, recenser(notes, recu.devoirs ?? [], maintenant), maintenant);
  const { devoirs = donnees.devoirs, semaines = donnees.semaines } = recu;
  // Des cases cochées hors ligne attendent encore d'être envoyées : l'appli s'en chargera, on n'écrase pas sa liste.
  if (Object.keys(donnees.enAttente).length > 0) delete recu.devoirs;
  await ecrireSiConnecte({ donnees: { ...donnees, ...recu, maj: manque ? donnees.maj : maintenant }, suivi: resultat.suivi });
  return {
    avis: rediger(resultat.suivi, resultat.nouvelles, Object.values(semaines).flat(), [...devoirs, ...perso ?? []], maintenant),
    nonLus: resultat.suivi.nonLus.length,
    reprise: calculerReprise(calendrier.vacances, calendrier.fin, maintenant),
  };
}
