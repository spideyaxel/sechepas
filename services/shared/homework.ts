/*
 * Vient de Papillon 8.6.2 (https://github.com/PapillonApp/Papillon), GPL-3.0.
 * Modifié pour Sèchepas le 31/12/2026.
 */
import { Attachment } from "@/services/shared/attachment";

/**
 *  This interface defines the general structure of a homework object.
 *  @property {string} id - Unique Identifier for each item.
 *  @property {string} subject - The subject of the homework.
 *  @property {string} content - The content or description of the homework in HTML.
 *  @property {Date} dueDate - The date when the homework is due.
 *  @property {boolean} isDone - Indicates whether the homework has been completed.
 *  @property {ReturnFormat} returnFormat - The format in which the homework should be returned.
 *  @property {Array<Attachment>} attachments - List of attachments related to the homework.
 *  @property {boolean} evaluation - Indicates whether the homework is subject to evaluation.
 *  @property {boolean} custom - Indicates whether the homework is custom or predefined.
 */
export interface Homework {
  id: string;
  subject: string;
  content: string;
  dueDate: Date;
  isDone: boolean;
  returnFormat?: ReturnFormat;
  attachments: Attachment[];
  evaluation: boolean;
  custom: boolean;
}

export enum ReturnFormat {
  PAPER,
  FILE_UPLOAD
}
