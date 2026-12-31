import type { Grade, GradeScore, Period, PeriodGrades } from "@/services/shared/grade";
import { getOverallAverage, getSubjectAverage } from "@/utils/grades/algorithms/subject";
import { getCurrentPeriod } from "@/utils/grades/helper/period";

export const compte = (note?: GradeScore): boolean => Boolean(note && !note.disabled && Number.isFinite(note.value));

const nombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
const fixe = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
const signe = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 2, signDisplay: "exceptZero" });

export const ecrireNote = (note?: GradeScore) => (note && compte(note) ? nombre.format(note.value) : note?.status ?? "–");
export const ecrireMoyenne = (valeur: number) => (valeur >= 0 ? fixe.format(valeur) : "–");
const arrondi = (valeur: number) => Math.round(valeur * 100) / 100;
/** L'écart entre les deux nombres tels qu'ils sont affichés, pour que le compte tombe juste. */
export const ecrireEcart = (avant: number, apres: number) => signe.format(arrondi(arrondi(apres) - arrondi(avant)));

export const toutesLesNotes = (notes?: PeriodGrades): Grade[] => notes?.subjects.flatMap(matiere => matiere.grades ?? []) ?? [];

export const dernieresNotes = (notes: PeriodGrades | undefined, nombreMax: number): Grade[] =>
  toutesLesNotes(notes)
    .sort((a, b) => (b.givenAt?.getTime() ?? 0) - (a.givenAt?.getTime() ?? 0))
    .slice(0, nombreMax);

/** La période en cours, ou la dernière qui a des notes : au 2 janvier, le trimestre vient à peine de changer. */
export function periodeAMontrer(periodes: Period[], notes: Record<string, PeriodGrades>, maintenant = Date.now()): Period | undefined {
  const actuelle = getCurrentPeriod(periodes, maintenant);
  if (!actuelle || toutesLesNotes(notes[actuelle.id]).length > 0) return actuelle;
  return periodes
    .filter(periode => periode.start < actuelle.start && toutesLesNotes(notes[periode.id]).length > 0)
    .sort((a, b) => b.start.getTime() - a.start.getTime())[0] ?? actuelle;
}

export interface Simulation {
  matiereAvant: number;
  matiereApres: number;
  generaleAvant: number;
  generaleApres: number;
}

/** « Si j'ai 14 au prochain contrôle » : rejoue les calculs avec une note de plus. */
export function simuler(notes: PeriodGrades, matiereId: string, note: number, bareme: number, coefficient: number): Simulation {
  const actuelles = toutesLesNotes(notes);
  const matiere = actuelles.filter(grade => grade.subjectId === matiereId);
  const imaginee: Grade = {
    id: "simulation", subjectId: matiereId, subjectName: "", description: "",
    coefficient, outOf: { value: bareme }, studentScore: { value: note },
  };
  return {
    matiereAvant: getSubjectAverage(matiere),
    matiereApres: getSubjectAverage([...matiere, imaginee]),
    generaleAvant: getOverallAverage(actuelles),
    generaleApres: getOverallAverage([...actuelles, imaginee]),
  };
}
