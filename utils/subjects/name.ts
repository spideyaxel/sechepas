/*
 * Vient de Papillon 8.6.2 (https://github.com/PapillonApp/Papillon), GPL-3.0.
 * Modifié pour Sèchepas le 31/12/2026.
 */
import { getSubjectFormat } from "./utils";

/** « HISTOIRE-GEOGRAPHIE » → « Histoire-Géographie ». */
export function getSubjectName(subject: string): string {
  const pretty = getSubjectFormat(subject)?.pretty ?? subject;
  // Le dictionnaire transforme « ANGLAIS » en « Anglais LV1 » : on n'invente pas le numéro.
  return /lv ?\d/i.test(subject) ? pretty : pretty.replace(/ LV\d$/, "");
}

const ABREGES: [RegExp, string][] = [
  [/^math/i, "Maths"],
  [/^hist.*g[ée]o/i, "Hist-Géo"],
  [/^physique/i, "Phys-Ch"],
  [/^sciences de la vie|^svt/i, "SVT"],
  [/[ée]conomiques? et sociales?|^ses/i, "SES"],
  [/physique et sport|^eps/i, "EPS"],
  [/^num[ée]rique et sciences|^nsi/i, "NSI"],
  [/num[ée]riques? et technologie|^snt/i, "SNT"],
  [/^enseignement moral|^emc/i, "EMC"],
  [/^enseignement scientifique/i, "Ens. sci"],
  [/^philo/i, "Philo"],
  [/^techno/i, "Techno"],
  [/^accompagnement/i, "AP"],
  [/^permanence/i, "Perm"],
  [/^arts? plastiques/i, "Arts pla"],
  [/^[ée]ducation musicale/i, "Musique"],
  [/^vie de classe/i, "Vie cl."],
];

/** Version courte pour les cases étroites de la semaine. */
export function getShortSubjectName(subject: string): string {
  const name = getSubjectName(subject);
  return ABREGES.find(([motif]) => motif.test(name))?.[1] ?? name;
}
