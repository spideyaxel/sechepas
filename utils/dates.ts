const JOUR_MS = 24 * 60 * 60 * 1000;

export function debutDuJour(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function ajouterJours(date: Date, jours: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + jours, date.getHours(), date.getMinutes());
}

export function lundiDe(date: Date): Date {
  return ajouterJours(debutDuJour(date), -((date.getDay() + 6) % 7));
}

/** Nombre de jours de calendrier entre deux dates, insensible au changement d'heure. */
export function joursEntre(debut: Date, fin: Date): number {
  return Math.round((debutDuJour(fin).getTime() - debutDuJour(debut).getTime()) / JOUR_MS);
}

/** « 2026-12-31 », en heure locale. */
export function cleJour(date: Date): string {
  const deux = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`;
}

export function depuisCle(cle: string): Date {
  const [annee, mois, jour] = cle.split("-").map(Number);
  return new Date(annee, mois - 1, jour);
}

const formats = {
  long: new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }),
  court: new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }),
  jourMois: new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" }),
  semaine: new Intl.DateTimeFormat("fr-FR", { weekday: "long" }),
  semaineCourt: new Intl.DateTimeFormat("fr-FR", { weekday: "short" }),
};
export const dire = (date: Date, format: keyof typeof formats) => formats[format].format(date).replace(/\b1(?= \p{L})/u, "1er");

/** « 8 h », « 10 h 15 ». */
export function heure(date: Date): string {
  const minutes = date.getMinutes();
  return `${date.getHours()}\u00a0h${minutes ? `\u00a0${String(minutes).padStart(2, "0")}` : ""}`;
}

/** « aujourd'hui », « demain », « lundi », « lundi 4 janvier ». */
export function jourRelatif(date: Date, maintenant: Date): string {
  const ecart = joursEntre(maintenant, date);
  if (ecart === 0) return "aujourd’hui";
  if (ecart === 1) return "demain";
  if (ecart === -1) return "hier";
  return ecart > 1 && ecart < 7 ? dire(date, "semaine") : dire(date, "long");
}

/** « 12 min », « 1 h 05 ». */
export function duree(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  if (minutes < 60) return `${minutes}\u00a0min`;
  const reste = minutes % 60;
  return `${Math.floor(minutes / 60)}\u00a0h${reste ? `\u00a0${String(reste).padStart(2, "0")}` : ""}`;
}
