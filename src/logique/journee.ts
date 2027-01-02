import { type Course, CourseStatus } from "@/services/shared/timetable";
import { duree, heure, joursEntre, jourRelatif } from "@/utils/dates";
import { getShortSubjectName } from "@/utils/subjects/name";

/** La phrase en tête de l'accueil : « Maths / dans 12 min », salle B 204. */
export interface Phrase {
  lignes: string[];
  salle?: string;
  precision?: string;
}

export const aLieu = (cours: Course) => cours.status !== CourseStatus.CANCELED;

const TROIS_HEURES = 3 * 60 * 60 * 1000;
export const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);

export function coursEnCours(cours: Course[], maintenant: Date) {
  return cours.find(c => aLieu(c) && c.from <= maintenant && maintenant < c.to);
}

export function prochainCours(cours: Course[], maintenant: Date) {
  return cours.filter(aLieu).sort((a, b) => a.from.getTime() - b.from.getTime()).find(c => c.from > maintenant);
}

const nommer = (cours: Course) => {
  const matiere = getShortSubjectName(cours.subject);
  return cours.status === CourseStatus.EVALUATED ? ["Contrôle", `de ${matiere}`] : [matiere];
};

/** Le cas qui change une matinée : le premier cours de la journée saute. */
export const coursSaute = (cours: Course[], suivant: Course) => cours.find(c => !aLieu(c) && joursEntre(c.from, suivant.from) === 0 && c.from < suivant.from
  && !cours.some(autre => aLieu(autre) && joursEntre(autre.from, c.from) === 0 && autre.from < c.from));

export function phraseDuMoment(cours: Course[], maintenant: Date): Phrase {
  const actuel = coursEnCours(cours, maintenant);
  const suivant = prochainCours(cours, maintenant);

  if (actuel) {
    const enchaine = suivant && joursEntre(maintenant, suivant.from) === 0;
    return {
      lignes: [...nommer(actuel), `jusqu’à ${heure(actuel.to)}`],
      salle: actuel.room,
      precision: enchaine
        ? `Ensuite, ${getShortSubjectName(suivant.subject)} à ${heure(suivant.from)}${suivant.room ? `, ${suivant.room}` : ""}.`
        : "Après, c’est fini pour aujourd’hui.",
    };
  }
  if (!suivant) return { lignes: ["Aucun cours", "en vue"], precision: "Profite, ça ne dure jamais." };

  const saute = coursSaute(cours, suivant);
  const precision = saute
    ? `${getShortSubjectName(saute.subject)} de ${heure(saute.from)} est annulé. Rendors-toi.`
    : suivant.teacher ? `Avec ${suivant.teacher}, jusqu’à ${heure(suivant.to)}.` : undefined;

  const attente = suivant.from.getTime() - maintenant.getTime();
  if (attente < TROIS_HEURES && joursEntre(maintenant, suivant.from) === 0) {
    return { lignes: [...nommer(suivant), `dans ${duree(attente)}`], salle: suivant.room, precision };
  }
  const quand = joursEntre(maintenant, suivant.from) === 0 ? [] : [`${majuscule(jourRelatif(suivant.from, maintenant))},`];
  return { lignes: [...quand, ...nommer(suivant), `à ${heure(suivant.from)}`], salle: suivant.room, precision };
}

/** Les cours du jour, ou ceux du prochain jour de classe si la journée est finie. */
export function journeeAMontrer(cours: Course[], maintenant: Date): { jour: Date; cours: Course[] } | null {
  const actuel = coursEnCours(cours, maintenant) ?? prochainCours(cours, maintenant);
  if (!actuel) return null;
  return { jour: actuel.from, cours: cours.filter(c => joursEntre(c.from, actuel.from) === 0) };
}

export interface Bilan {
  /** Temps de classe, sans les trous ni les cours annulés. Deux cours en même temps comptent une fois. */
  total: number;
  /** Ce qu'il en reste à partir de maintenant. */
  reste: number;
  debut?: Date;
  fin?: Date;
}

export function bilanDuJour(cours: Course[], jour: Date, maintenant: Date): Bilan {
  const bilan: Bilan = { total: 0, reste: 0 };
  let compteJusqua = 0;
  for (const c of cours.filter(c => aLieu(c) && joursEntre(c.from, jour) === 0).sort((a, b) => a.from.getTime() - b.from.getTime())) {
    const [de, a] = [Math.max(c.from.getTime(), compteJusqua), c.to.getTime()];
    bilan.debut ??= c.from;
    if (!bilan.fin || c.to > bilan.fin) bilan.fin = c.to;
    if (a <= de) continue;
    bilan.total += a - de;
    bilan.reste += Math.max(0, a - Math.max(de, maintenant.getTime()));
    compteJusqua = a;
  }
  return bilan;
}
