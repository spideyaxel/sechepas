/*
 * Vient de Papillon 8.6.2 (https://github.com/PapillonApp/Papillon), GPL-3.0.
 * Modifié pour Sèchepas le 31/12/2026.
 */
import type { Grade, Period, PeriodGrades, Subject } from "@/services/shared/grade";
import { type Homework, ReturnFormat } from "@/services/shared/homework";
import { type Course, CourseStatus, CourseType } from "@/services/shared/timetable";
import { ajouterJours, cleJour, debutDuJour, lundiDe } from "@/utils/dates";
import { getOverallAverage, getSubjectAverage } from "@/utils/grades/algorithms/subject";

type LessonTemplate = {
  subject: string;
  teacher: string;
  room: string;
};

const LESSONS: LessonTemplate[] = [
  { subject: "Mathématiques", teacher: "Mme Lefèvre", room: "B 204" },
  { subject: "Français", teacher: "M. Dubois", room: "A 112" },
  { subject: "Histoire-Géographie", teacher: "Mme Bernard", room: "C 018" },
  { subject: "Anglais", teacher: "Mme Martin", room: "B 106" },
  { subject: "Physique-Chimie", teacher: "M. Robert", room: "Labo 2" },
  { subject: "Sciences de la vie et de la Terre", teacher: "Mme Moreau", room: "Labo 4" },
  { subject: "Sciences économiques et sociales", teacher: "M. Petit", room: "C 202" },
  { subject: "Éducation physique et sportive", teacher: "Mme Roux", room: "Gymnase" },
];

const atTime = (day: Date, hours: number, minutes = 0): Date => {
  const result = new Date(day);
  result.setHours(hours, minutes, 0, 0);
  return result;
};

type CourseSlot = {
  from: [number, number];
  to: [number, number];
  status?: CourseStatus;
  customStatus?: string;
  additionalInfo?: string;
  group?: string;
};

// Chaque jour a son propre emploi du temps : cours de deux heures, récréations
// de 15 minutes, pauses méridiennes décalées (1h ou 2h), cours annulés et
// créneaux qui se chevauchent.
const DAY_SLOTS: CourseSlot[][] = [
  // Lundi — deux blocs de 2h, pause méridienne d'1h à 11h15
  [
    { from: [8, 0], to: [10, 0] },
    { from: [10, 15], to: [11, 15] },
    { from: [12, 15], to: [14, 15] },
    { from: [14, 30], to: [15, 30], status: CourseStatus.EDITED, customStatus: "Changement de salle" },
  ],
  // Mardi — matinée fractionnée, pause méridienne de 2h à 12h30
  [
    { from: [8, 0], to: [9, 0] },
    { from: [9, 15], to: [10, 15] },
    { from: [10, 30], to: [12, 30], status: CourseStatus.EVALUATED, additionalInfo: "Calculatrice autorisée, antisèche non." },
    { from: [14, 30], to: [16, 30] },
  ],
  // Mercredi — matinée seule, deux blocs de 2h
  [
    { from: [8, 0], to: [10, 0] },
    { from: [10, 15], to: [12, 15], status: CourseStatus.CANCELED, customStatus: "Prof. absent" },
  ],
  // Jeudi — pause méridienne de 2h à 11h15, fin de journée à 17h
  [
    { from: [8, 0], to: [9, 0] },
    { from: [9, 15], to: [11, 15] },
    { from: [13, 15], to: [14, 15], status: CourseStatus.CANCELED, customStatus: "Cours annulé" },
    { from: [14, 30], to: [16, 30] },
    // Chevauchement partiel : l'option déborde sur le cours précédent
    { from: [15, 30], to: [17, 0], group: "Option" },
  ],
  // Vendredi — pause méridienne d'1h à 12h30
  [
    { from: [8, 0], to: [9, 0], status: CourseStatus.CANCELED, customStatus: "Prof. absent" },
    { from: [9, 15], to: [11, 15] },
    { from: [11, 30], to: [12, 30] },
    { from: [13, 30], to: [15, 30], status: CourseStatus.EDITED, customStatus: "Remplacement" },
  ],
];

/** Une semaine de cours inventée. Toujours la même pour un lundi donné. */
export function generateMockTimetable(monday: Date): Course[] {
  const weekNumber = Math.round(monday.getTime() / (7 * 24 * 60 * 60 * 1000));

  return DAY_SLOTS.flatMap((slots, dayIndex) => {
    const date = ajouterJours(monday, dayIndex);
    return slots.map((slot, slotIndex) => {
      const lesson = LESSONS[(dayIndex * 3 + slotIndex * 2 + weekNumber) % LESSONS.length];
      return {
        id: `mock-course-${cleJour(date)}-${slotIndex}`,
        subject: lesson.subject,
        teacher: lesson.teacher,
        room: lesson.room,
        group: slot.group,
        additionalInfo: slot.additionalInfo,
        status: slot.status,
        customStatus: slot.customStatus,
        type: CourseType.LESSON,
        from: atTime(date, ...slot.from),
        to: atTime(date, ...slot.to),
      };
    });
  });
}

/** `offset` : jours à partir d'aujourd'hui, repoussés au lundi s'ils tombent un week-end. */
const HOMEWORKS: { offset: number; subject: string; content: string; done?: boolean; evaluation?: boolean; upload?: boolean }[] = [
  { offset: -1, subject: "Anglais", content: "<p>Apprendre le vocabulaire de la séquence « Living in London ».</p>" },
  { offset: 1, subject: "Mathématiques", content: "<p>Exercices 42 à 47 page 128. Détailler les calculs dans le cahier.</p>" },
  { offset: 1, subject: "Histoire-Géographie", content: "<p>Compléter la frise chronologique de la Révolution française.</p>", done: true },
  { offset: 3, subject: "Physique-Chimie", content: "<p>Contrôle sur la réfraction de la lumière.<br>À revoir :</p><ul><li>- la loi de Snell-Descartes</li><li>- le TP du prisme</li></ul>", evaluation: true },
  { offset: 5, subject: "Français", content: "<p>Lire les chapitres 6 et 7 de <em>Germinal</em> et préparer trois citations commentées.</p>" },
  { offset: 9, subject: "Sciences de la vie et de la Terre", content: "<p>Déposer le schéma légendé de la cellule.</p>", upload: true },
  { offset: 13, subject: "Sciences économiques et sociales", content: "<p>Exposé sur le marché du travail, 5 minutes par groupe.</p>" },
];

export function generateMockHomeworks(now: Date): Homework[] {
  return HOMEWORKS.map(({ offset, subject, content, done = false, evaluation = false, upload }, index) => {
    let dueDate = ajouterJours(debutDuJour(now), offset);
    const weekend = dueDate.getDay() === 6 ? 2 : dueDate.getDay() === 0 ? 1 : 0;
    dueDate = ajouterJours(dueDate, offset < 0 && weekend ? weekend - 3 : weekend);
    return {
      id: `mock-homework-${index}-${cleJour(dueDate)}`,
      subject,
      content,
      dueDate,
      isDone: done,
      returnFormat: upload ? ReturnFormat.FILE_UPLOAD : undefined,
      attachments: [],
      evaluation,
      custom: false,
    };
  });
}

export function generateMockPeriods(now: Date): Period[] {
  // En septembre, il n'y a pas encore de quoi montrer des notes : on garde l'année d'avant.
  const year = now.getMonth() >= 9 ? now.getFullYear() : now.getFullYear() - 1;
  return [
    { id: `mock-period-${year}-1`, name: "Trimestre 1", start: new Date(year, 8, 2), end: new Date(year, 11, 20, 23, 59) },
    { id: `mock-period-${year}-2`, name: "Trimestre 2", start: new Date(year + 1, 0, 6), end: new Date(year + 1, 2, 28, 23, 59) },
    { id: `mock-period-${year}-3`, name: "Trimestre 3", start: new Date(year + 1, 2, 31), end: new Date(year + 1, 6, 4, 23, 59) },
  ];
}

// [note, barème, coefficient, moyenne de la classe], dans l'ordre des dates.
const GRADES: [string, number, [number, number, number, number][]][] = [
  ["Mathématiques", 12.1, [[11, 20, 2, 11.4], [8, 10, 1, 6.9], [15.5, 20, 2, 12.3], [17, 20, 1, 13.8]]],
  ["Français", 12.4, [[12, 20, 1, 12.1], [13.5, 20, 2, 11.8], [16, 20, 1, 13.9]]],
  ["Histoire-Géographie", 13.2, [[14, 20, 1, 12.7], [17.5, 20, 2, 13.6]]],
  ["Anglais", 14.1, [[18, 20, 1, 14.6], [9, 10, 0.5, 7.4], [15, 20, 2, 13.5]]],
  ["Physique-Chimie", 11.6, [[9.5, 20, 2, 10.9], [13, 20, 1, 12.2], [14.5, 20, 2, 11.9]]],
  ["Sciences de la vie et de la Terre", 13.5, [[16, 20, 1, 13.4], [12.5, 20, 1, 13.1]]],
];
const TITLES = ["Interrogation surprise", "Devoir maison", "Contrôle de chapitre", "Oral"];

export function generateMockGrades(period: Period, now: Date): PeriodGrades {
  const periodIndex = Number(period.id.at(-1)) - 1;
  const subjects: Subject[] = GRADES.map(([name, classAverage, marks], subjectIndex) => {
    const subjectId = `mock-subject-${subjectIndex}`;
    const grades: Grade[] = marks.map(([value, outOf, coefficient, average], gradeIndex) => ({
      id: `mock-grade-${periodIndex}-${subjectIndex}-${gradeIndex}`,
      subjectId,
      subjectName: name,
      description: TITLES[(gradeIndex + subjectIndex) % TITLES.length],
      givenAt: ajouterJours(period.start, 9 + subjectIndex * 3 + gradeIndex * 21),
      coefficient,
      outOf: { value: outOf },
      studentScore: { value: value - periodIndex * 0.5 },
      averageScore: { value: average },
      minScore: { value: outOf * 0.2 },
      maxScore: { value: outOf * 0.95 },
    })).filter(grade => grade.givenAt <= now);

    const average = getSubjectAverage(grades);
    return {
      id: subjectId,
      name,
      studentAverage: average >= 0 ? { value: average } : { value: 0, disabled: true, status: "N/A" },
      classAverage: { value: classAverage },
      outOf: { value: 20 },
      grades,
    };
  }).filter(subject => subject.grades.length > 0);

  const overall = getOverallAverage(subjects.flatMap(subject => subject.grades ?? []));
  return {
    studentOverall: overall >= 0 ? { value: overall } : { value: 0, disabled: true, status: "N/A" },
    classAverage: { value: 12.8, disabled: subjects.length === 0 },
    subjects,
  };
}

export const MOCK_PROFILE = { prenom: "Alex", nom: "Démo", classe: "2de 4", etablissement: "Lycée Jean-Sèche" };

/** Les semaines préparées d'avance pour la démo ; les autres se génèrent à la demande. */
export const mockWeeks = (now: Date): Date[] => [0, 7].map(days => ajouterJours(lundiDe(now), days));
