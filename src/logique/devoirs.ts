import type { Homework } from "@/services/shared/homework";
import { joursEntre, lundiDe } from "@/utils/dates";

export type Urgence = "retard" | "vite" | "semaine" | "tard";

export const TITRES: Record<Urgence, string> = {
  retard: "En retard",
  vite: "Pour demain au plus tard",
  semaine: "Cette semaine",
  tard: "Plus tard",
};

export function urgence(devoir: Homework, maintenant: Date): Urgence {
  const ecart = joursEntre(maintenant, devoir.dueDate);
  if (ecart < 0) return "retard";
  if (ecart <= 1) return "vite";
  return lundiDe(devoir.dueDate).getTime() === lundiDe(maintenant).getTime() ? "semaine" : "tard";
}

/** Par date, puis les contrôles avant les exercices. */
export const parUrgence = (a: Homework, b: Homework) =>
  a.dueDate.getTime() - b.dueDate.getTime() || Number(b.evaluation) - Number(a.evaluation);

export function grouper(devoirs: Homework[], maintenant: Date): { urgence: Urgence; devoirs: Homework[] }[] {
  const aFaire = devoirs.filter(devoir => !devoir.isDone).sort(parUrgence);
  return (Object.keys(TITRES) as Urgence[])
    .map(niveau => ({ urgence: niveau, devoirs: aFaire.filter(devoir => urgence(devoir, maintenant) === niveau) }))
    .filter(groupe => groupe.devoirs.length > 0);
}
