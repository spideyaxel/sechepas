/*
 * Vient de Papillon 8.6.2 (https://github.com/PapillonApp/Papillon), GPL-3.0.
 * Modifié pour Sèchepas le 31/12/2026.
 */
import {
  GradeKind,
  GradesOverview,
  gradesOverview,
  GradeValue,
  SessionHandle,
  TabLocation,
} from "@blockshub/pawnote-lts";

import { AttachmentType } from "@/services/shared/attachment";
import { Grade, GradeScore, Period, PeriodGrades, Subject } from "@/services/shared/grade";
import { getSubjectAverage } from "@/utils/grades/algorithms/subject";

/**
 * Fetches grades from PRONOTE for a specified period.
 * @param {SessionHandle} session - The session handles for the PRONOTE account.
 * @param {string} period - The name of the period for which to fetch grades.
 * @returns {Promise<PeriodGrades>} A promise that resolves to PeriodGrades.
 */
export async function fetchPronoteGrades(session: SessionHandle, period: Period): Promise<PeriodGrades> {
  const gradeTab = session.user.resources[0].tabs.get(TabLocation.Grades);
  if (!gradeTab) {
    throw new Error("Grades tab not found in session");
  }

  const pawnotePeriod = gradeTab.periods.find(p => p.id === period.id)
    ?? gradeTab.periods.find(p => p.name === period.name);
  if (!pawnotePeriod) {
    throw new Error("Period not found in grades tab");
  }

  const grades = await gradesOverview(session, pawnotePeriod);

  return {
    studentOverall: mapGradeValueToScore(grades.overallAverage),
    classAverage: mapGradeValueToScore(grades.classAverage),
    subjects: mapSubjectGrades(grades)
  };
}

/**
 * Fetches all grade periods from PRONOTE.
 * @param {SessionHandle} session - The session handle for the PRONOTE session.
 * @return {Promise<Array<Period>>} - A promise that resolves to an array of grade periods.
 */
export async function fetchPronoteGradePeriods(session: SessionHandle): Promise<Period[]> {
  const accountTab = session.user.resources[0].tabs.get(TabLocation.Grades);
  if (!accountTab) {
    return [];
  }

  return accountTab.periods.map(p => ({
    id: p.id,
    name: p.name,
    start: p.startDate,
    end: p.endDate
  }));
}

/**
 * Maps the grade overview to an array of subjects with their respective grades.
 * @param grades
 */
function mapSubjectGrades(grades: GradesOverview): Subject[] {
  const subjects: Subject[] = [];
  
  const allMappedGrades: Grade[] = grades.grades.map(g => ({
    id: g.id,
    subjectId: g.subject.id,
    subjectName: g.subject.name,
    description: g.comment,
    givenAt: g.date,
    subjectFile: g.subjectFile ? {
      ...g.subjectFile,
      type: AttachmentType.FILE
    } : undefined,
    correctionFile: g.correctionFile ? {
      ...g.correctionFile,
      type: AttachmentType.FILE
    } : undefined,
    bonus: g.isBonus ?? false,
    optional: g.isOptional ?? false,
    outOf: mapGradeValueToScore(g.outOf),
    coefficient: g.coefficient,
    studentScore: mapGradeValueToScore(g.value),
    averageScore: mapGradeValueToScore(g.average),
    minScore: mapGradeValueToScore(g.min),
    maxScore: mapGradeValueToScore(g.max)
  }));

  for (const average of grades.subjectsAverages) {
    const subjectId = average.subject.id;

    const subjectGrades = allMappedGrades.filter(g => g.subjectId === subjectId);
    // Some schools hide subject averages: compute it from the grades instead.
    const computedAverage = average.student ? -1 : getSubjectAverage(subjectGrades);

    subjects.push({
      id: subjectId,
      name: average.subject.name,
      studentAverage: computedAverage >= 0 ? { value: computedAverage } : mapGradeValueToScore(average.student),
      classAverage: mapGradeValueToScore(average.class_average),
      maximum: mapGradeValueToScore(average.max),
      minimum: mapGradeValueToScore(average.min),
      outOf: computedAverage >= 0 ? { value: 20 } : mapGradeValueToScore(average.outOf),
      grades: subjectGrades
    });
  }

  return subjects;
}

/**
 * Maps a GradeValue to a GradeScore.
 * @param grade
 */
function mapGradeValueToScore(grade: GradeValue | undefined): GradeScore {
  if (typeof grade === "undefined")
  {return { value: 0, disabled: true, status: "Inconnu" };}

  switch (grade.kind) {
  case GradeKind.Grade:
    // An empty grade (a subject without an average) is decoded as NaN.
    return Number.isFinite(grade.points) ? { value: grade.points as number } : { value: 0, disabled: true, status: "N/A" };
  case GradeKind.NotGraded:
    return { value: 0, disabled: true, status: "N. Not." };
  case GradeKind.Absent:
    return { value: 0, disabled: true, status: "Abs." };
  case GradeKind.AbsentZero:
    return { value: 0, disabled: false, status: "Abs.*" };
  case GradeKind.Exempted:
    return { value: 0, disabled: true, status: "Disp." };
  case GradeKind.Unfit:
    return { value: 0, disabled: true, status: "Disp." };
  case GradeKind.Unreturned:
    return { value: 0, disabled: true, status: "N. Rendu" };
  case GradeKind.UnreturnedZero:
    return { value: 0, disabled: false, status: "N. Rendu*" };
  default:
    return { value: 0, disabled: true, status: "Inconnu" };
  }
}
