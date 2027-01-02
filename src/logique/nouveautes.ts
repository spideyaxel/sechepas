import type { PeriodGrades } from "@/services/shared/grade";
import type { Homework } from "@/services/shared/homework";
import { type Course, CourseStatus } from "@/services/shared/timetable";
import { ajouterJours, cleJour, heure, joursEntre, jourRelatif } from "@/utils/dates";
import { formatHTML } from "@/utils/format/html";
import { getShortSubjectName } from "@/utils/subjects/name";

import { coursSaute, majuscule, prochainCours } from "./journee";
import { ecrireNote, toutesLesNotes } from "./notes";

/** Une note ou un devoir que l'élève n'a pas encore vu. */
export interface Nouveaute {
  type: "note" | "devoir";
  matiere: string;
  texte: string;
  pour?: Date;
}

/** Ce que l'élève a déjà vu passer, et ce qui l'attend encore. */
export interface Suivi {
  vus: string[];
  nonLus: Nouveaute[];
}

export interface Vacances { debut: Date; fin: Date }

export interface Avis {
  titre: string;
  texte: string;
  /** L'écran à ouvrir. */
  page: string;
  /** Sans son : il n'y a rien de neuf. */
  discret: boolean;
}

/** Une empreinte courte (cyrb53) : on compare des milliers de textes sans les garder. */
function empreinte(texte: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (const lettre of texte) {
    const code = lettre.codePointAt(0)!;
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/**
 * Chaque note et chaque devoir, rangé sous une clé faite de son contenu :
 * PRONOTE change ses numéros d'une session à l'autre.
 */
export function recenser(notes: PeriodGrades | undefined, devoirs: Homework[], maintenant: Date): Map<string, Nouveaute | null> {
  const liste = new Map<string, Nouveaute | null>();
  for (const note of toutesLesNotes(notes)) {
    const cle = empreinte(["note", note.givenAt && cleJour(note.givenAt), note.subjectName, note.description, note.coefficient, ecrireNote(note.studentScore), note.outOf?.value].join("|"));
    liste.set(cle, { type: "note", matiere: note.subjectName, texte: note.description });
  }
  for (const { subject, content, dueDate, isDone, custom } of devoirs) {
    if (custom) continue;
    // Déjà fait ou déjà passé : on le retient, sans en faire une nouvelle.
    const utile = !isDone && joursEntre(maintenant, dueDate) >= 0;
    liste.set(empreinte(["devoir", cleJour(dueDate), subject, content].join("|")), utile ? { type: "devoir", matiere: subject, texte: formatHTML(content, true), pour: dueDate } : null);
  }
  return liste;
}

const VUS_MAX = 4000;

/**
 * Compare avec ce que l'élève a déjà vu. Rien ne sort de la liste quand PRONOTE
 * cache quelque chose (le « droit à la déconnexion » le fait le soir) : ça ne
 * doit pas redevenir une nouveauté le lendemain. La première fois, tout est vu.
 */
export function comparer(suivi: Suivi | undefined, liste: Map<string, Nouveaute | null>, maintenant: Date): { suivi: Suivi; nouvelles: number } {
  const connus = new Set(suivi?.vus);
  const arrivees = [...liste].filter(([cle]) => !connus.has(cle));
  const nouvelles = suivi ? arrivees.flatMap(([, nouveaute]) => nouveaute ?? []) : [];
  return {
    suivi: {
      vus: [...connus, ...arrivees.map(([cle]) => cle)].slice(-VUS_MAX),
      nonLus: [...(suivi?.nonLus ?? []).filter(({ pour }) => !pour || joursEntre(maintenant, pour) >= 0), ...nouvelles],
    },
    nouvelles: nouvelles.length,
  };
}

const compter = (nombre: number, mot: string) => `${nombre} ${mot}${nombre > 1 ? "s" : ""}`;
/** « Maths, Anglais et SVT », ou « Maths, Anglais, SVT et 2 autres ». */
function enumerer(mots: string[]): string {
  const uniques = [...new Set(mots)];
  const reste = uniques.length > 4 ? uniques.splice(3).length : 0;
  const fin = reste ? compter(reste, "autre") : uniques.pop() ?? "";
  return uniques.length > 0 ? `${uniques.join(", ")} et ${fin}` : fin;
}
const couper = (texte: string) => (texte.length > 120 ? `${texte.slice(0, 118).trimEnd()}…` : texte);

/** Le texte de la notification. Jamais la note elle-même : un écran verrouillé, ça se lit par-dessus l'épaule. */
export function rediger({ nonLus }: Suivi, nouvelles: number, cours: Course[], devoirs: Homework[], maintenant: Date): Avis {
  const discret = nouvelles === 0;
  const notes = nonLus.filter(({ type }) => type === "note");
  const aFaire = nonLus.filter(({ type }) => type === "devoir").sort((a, b) => a.pour!.getTime() - b.pour!.getTime());
  const matieres = enumerer(notes.map(({ matiere }) => getShortSubjectName(matiere)));
  const echeances = enumerer(aFaire.map(({ matiere, pour }) => `${getShortSubjectName(matiere)} pour ${jourRelatif(pour!, maintenant)}`));

  if (notes.length > 0 && aFaire.length > 0) {
    return { titre: `Du neuf : ${compter(notes.length, "note")} et ${compter(aFaire.length, "devoir")}`, texte: `Notes : ${matieres}.\nDevoirs : ${echeances}.`, page: "/", discret };
  }
  if (notes.length === 1) return { titre: `Nouvelle note en ${matieres}`, texte: couper(notes[0].texte) || "Viens voir.", page: "/notes", discret };
  if (notes.length > 1) return { titre: `${notes.length} nouvelles notes`, texte: `${matieres}.`, page: "/notes", discret };
  if (aFaire.length === 1) {
    const [{ matiere, pour, texte }] = aFaire;
    return { titre: `${getShortSubjectName(matiere)} : un devoir pour ${jourRelatif(pour!, maintenant)}`, texte: couper(texte), page: "/devoirs", discret };
  }
  if (aFaire.length > 1) return { titre: `${aFaire.length} nouveaux devoirs`, texte: `${echeances}.`, page: "/devoirs", discret };

  // Rien de neuf : autant que le réveil serve à quelque chose.
  const suivant = prochainCours(cours, maintenant);
  if (!suivant) return { titre: "Rien de neuf dans PRONOTE", texte: "Et aucun cours en vue. Profite.", page: "/", discret };
  const quand = joursEntre(maintenant, suivant.from) === 0 ? "Ensuite" : majuscule(jourRelatif(suivant.from, maintenant));
  const matiere = getShortSubjectName(suivant.subject);
  const saute = coursSaute(cours, suivant);
  const aRendre = devoirs.filter(({ isDone, dueDate }) => !isDone && joursEntre(dueDate, suivant.from) === 0).length;
  return {
    titre: `${quand}, ${suivant.status === CourseStatus.EVALUATED ? `contrôle de ${matiere}` : matiere} à ${heure(suivant.from)}`,
    texte: [
      saute && `${getShortSubjectName(saute.subject)} de ${heure(saute.from)} est annulé.`,
      aRendre > 0 && `${compter(aRendre, "devoir")} à rendre.`,
      "Rien de neuf dans PRONOTE.",
    ].filter(Boolean).join(" "),
    page: "/",
    discret,
  };
}

/** Jamais : le lien avec PRONOTE est coupé, inutile de réveiller le téléphone. */
export const JAMAIS = "9999-12-31";

/**
 * Le prochain jour où un réveil a du sens, ou « » si c'est tout de suite. Des
 * vacances commencent demain : on se retrouve le dernier soir, pour préparer la
 * rentrée. Un jour férié isolé ne change rien.
 */
export function calculerReprise(vacances: Vacances[], finDeLAnnee: Date, maintenant: Date): string {
  if (joursEntre(maintenant, finDeLAnnee) < 0) return JAMAIS;
  const demain = ajouterJours(maintenant, 1);
  const pause = vacances.find(({ debut, fin }) => joursEntre(debut, demain) >= 0 && joursEntre(demain, fin) >= 1);
  return pause ? cleJour(pause.fin) : "";
}
