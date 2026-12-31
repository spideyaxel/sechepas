/*
 * Vient de Papillon 8.6.2 (https://github.com/PapillonApp/Papillon), GPL-3.0.
 * Modifié pour Sèchepas le 31/12/2026.
 */
export interface Course {
  subject: string;
  id: string;
  type: CourseType;
  from: Date;
  to: Date;
  additionalInfo?: string;
  room?: string;
  teacher?: string;
  group?: string;
  backgroundColor?: string;
  status?: CourseStatus;
  customStatus?: string;
  url?: string;
}

export enum CourseType {
  LESSON,
  ACTIVITY,
  DETENTION,
  VACATION
}

export enum CourseStatus {
  CANCELED,
  EDITED,
  ONLINE,
  EVALUATED
}
