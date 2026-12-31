/*
 * Vient de Papillon 8.6.2 (https://github.com/PapillonApp/Papillon), GPL-3.0.
 * Modifié pour Sèchepas le 31/12/2026.
 */
import { Grade } from "@/services/shared/grade";

import { getOverallAverage } from "./subject";

/** Moyenne générale après chaque nouvelle note, dans l'ordre des dates. */
export const getAveragesOverTime = (grades: Grade[], algorithm: (grades: Grade[]) => number = getOverallAverage) => {
  const sortedGrades = grades
    .filter((grade): grade is Grade & { givenAt: Date } => grade.givenAt !== undefined)
    .sort((a, b) => a.givenAt.getTime() - b.givenAt.getTime());

  const averages: { date: Date; average: number }[] = [];

  for (let i = 0; i < sortedGrades.length; i++) {
    const currentGrades = sortedGrades.slice(0, i + 1);
    const average = algorithm(currentGrades);
    // -1: nothing countable yet (only non-numeric or coefficient 0 grades).
    if (average >= 0) {
      averages.push({ date: sortedGrades[i].givenAt, average });
    }
  }

  return averages;
};
