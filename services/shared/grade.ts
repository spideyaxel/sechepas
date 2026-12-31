/*
 * Vient de Papillon 8.6.2 (https://github.com/PapillonApp/Papillon), GPL-3.0.
 * Modifié pour Sèchepas le 31/12/2026.
 */
import { Attachment } from "@/services/shared/attachment";

export interface PeriodGrades {
  studentOverall: GradeScore;
  classAverage: GradeScore;
  subjects: Subject[];
}

export interface Subject {
  id: string;
  name: string;
  studentAverage?: GradeScore;
  classAverage: GradeScore;
  maximum?: GradeScore;
  minimum?: GradeScore;
  outOf: GradeScore;
  grades?: Grade[];
}

export interface Grade {
  id: string;
  subjectId: string;
  subjectName: string;
  description: string;
  givenAt?: Date;
  subjectFile?: Attachment;
  correctionFile?: Attachment;
  bonus?: boolean;
  optional?: boolean;
  outOf?: GradeScore;
  coefficient: number;
  studentScore?: GradeScore;
  averageScore?: GradeScore;
  minScore?: GradeScore;
  maxScore?: GradeScore;
}

export interface GradeScore {
  value: number;
  status?: string;
  disabled?: boolean;
}

export interface Period {
  name: string;
  id: string;
  start: Date;
  end: Date;
}
