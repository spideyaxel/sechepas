/*
 * Vient de Papillon 8.6.2 (https://github.com/PapillonApp/Papillon), GPL-3.0.
 * Modifié pour Sèchepas le 31/12/2026.
 */
import {
  assignmentsFromWeek,
  assignmentStatus,
  SessionHandle,
  translateToWeekNumber,
} from "@blockshub/pawnote-lts";

import { Homework, ReturnFormat } from "@/services/shared/homework";

/** Les devoirs à rendre entre les semaines de `start` et de `end`, en une seule demande. */
export async function fetchPronoteHomeworks(session: SessionHandle, start: Date, end: Date): Promise<Homework[]> {
  const { firstMonday, lastDate } = session.instance;
  const from = Math.max(1, translateToWeekNumber(start, firstMonday));
  const to = translateToWeekNumber(end < lastDate ? end : lastDate, firstMonday);
  if (to < from) return [];

  const homeworks = await assignmentsFromWeek(session, from, to);
  return homeworks.map(homework => ({
    id: homework.id,
    subject: homework.subject.name,
    content: homework.description,
    dueDate: homework.deadline,
    isDone: homework.done,
    returnFormat: homework.return.kind === 1 ? ReturnFormat.PAPER
      : homework.return.canUpload ? ReturnFormat.FILE_UPLOAD : undefined,
    attachments: homework.attachments.map(attachment => ({
      type: attachment.kind,
      name: attachment.name,
      url: attachment.url,
    })),
    evaluation: false,
    custom: false,
  }));
}

export async function setPronoteHomeworkAsDone(session: SessionHandle, id: string, done: boolean): Promise<void> {
  await assignmentStatus(session, id, done);
}
