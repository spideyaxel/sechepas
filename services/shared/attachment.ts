/*
 * Vient de Papillon 8.6.2 (https://github.com/PapillonApp/Papillon), GPL-3.0.
 * Modifié pour Sèchepas le 31/12/2026.
 */
/**
 * Represents an attachment used in homework or other contexts.
 * @property {AttachmentType} type - The type of the attachment (file or link).
 * @property {string} name - The name of the attachment.
 * @property {string} url - The URL or path to the attachment.
 */
export interface Attachment {
  type: AttachmentType;
  name: string;
  url: string;
}

export enum AttachmentType {
  LINK,
  FILE
}