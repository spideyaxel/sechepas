/*
 * Vient de Papillon 8.6.2 (https://github.com/PapillonApp/Papillon), GPL-3.0.
 * Modifié pour Sèchepas le 31/12/2026.
 */
import {
  parseTimetable,
  SessionHandle,
  TimetableClassActivity,
  TimetableClassDetention,
  TimetableClassLesson,
  timetableFromWeek,
  translateToWeekNumber,
} from "@blockshub/pawnote-lts";

import { Course, CourseStatus, CourseType } from "@/services/shared/timetable";

/** Les cours de la semaine qui contient `date`, triés par heure de début. */
export async function fetchPronoteWeekTimetable(session: SessionHandle, date: Date): Promise<Course[]> {
  const weekNumber = translateToWeekNumber(date, session.instance.firstMonday);
  if (weekNumber < 1 || date > session.instance.lastDate) return [];
  const timetable = await timetableFromWeek(session, weekNumber);

  parseTimetable(session, timetable, {
    withSuperposedCanceledClasses: false,
    withCanceledClasses: true,
    withPlannedClasses: true,
  });

  return mapCourses(timetable.classes).sort((a, b) => a.from.getTime() - b.from.getTime());
}

const mapCourses = (
  courses: (
    | TimetableClassLesson
    | TimetableClassDetention
    | TimetableClassActivity
  )[]
): Course[] => {
  const courseList: Course[] = [];

  for (const c of courses) {
    const baseCourse = {
      from: c.startDate,
      to: c.endDate,
      backgroundColor: c.backgroundColor,
      additionalInfo: c.notes,
    }
    if (c.is === "lesson") {
      courseList.push({
        subject: c.subject?.name ?? c.notes ?? "Cours",
        id: c.id,
        type: CourseType.LESSON,
        room: c.classrooms.join(", "),
        teacher: c.teacherNames.join(", "),
        group: c.groupNames.join(", "),
        status: mapCourseStatus(c),
        customStatus: c.status,
        url: c.virtualClassrooms[0],
        ...baseCourse
      });
    } else if (c.is === "detention") {
      courseList.push({
        id: c.id,
        type: CourseType.DETENTION,
        subject: c.title ?? "Retenue",
        room: c.classrooms.join(", "),
        ...baseCourse
      });
    } else if (c.is === "activity") {
      courseList.push({
        id: c.id,
        type: CourseType.ACTIVITY,
        subject: c.title,
        ...baseCourse
      });
    }
  }

  return courseList;
};

const mapCourseStatus = (course: TimetableClassLesson): CourseStatus | undefined => {
  if (course.canceled) {
    return CourseStatus.CANCELED;
  }

  switch (course.status) {
  case "Cours annulé":
  case "Prof. absent":
  case "Classe absente":
  case "Prof./pers. absent":
  case "Sortie pédagogique":
    return CourseStatus.CANCELED;
  }

  if (course.test) {
    return CourseStatus.EVALUATED;
  }

  // Tout autre libellé de PRONOTE signale un changement : « Cours modifié »,
  // « Changement de salle », « Remplacement »…
  if (course.status) {
    return CourseStatus.EDITED;
  }

  return course.virtualClassrooms.length > 0 ? CourseStatus.ONLINE : undefined;
};
