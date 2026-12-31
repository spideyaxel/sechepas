import type { Course } from "@/services/shared/timetable";

export interface Place {
  cours: Course;
  colonne: number;
  colonnes: number;
}

/** Range côte à côte les cours qui se chevauchent (groupes, options). */
export function placer(coursDuJour: Course[]): Place[] {
  const tries = [...coursDuJour].sort((a, b) => a.from.getTime() - b.from.getTime() || b.to.getTime() - a.to.getTime());
  const places: Place[] = [];
  let paquet: Place[] = [];
  let finDuPaquet = 0;

  const fermer = () => {
    const colonnes = Math.max(0, ...paquet.map(place => place.colonne)) + 1;
    for (const place of paquet) place.colonnes = colonnes;
    paquet = [];
  };

  for (const cours of tries) {
    if (cours.from.getTime() >= finDuPaquet) fermer();
    const occupees = new Set(paquet.filter(place => place.cours.to > cours.from).map(place => place.colonne));
    let colonne = 0;
    while (occupees.has(colonne)) colonne++;
    const place = { cours, colonne, colonnes: 1 };
    paquet.push(place);
    places.push(place);
    finDuPaquet = Math.max(finDuPaquet, cours.to.getTime());
  }
  fermer();
  return places;
}

/** Heures à afficher : toute la journée de classe, élargie si un cours déborde. */
export function bornes(cours: Course[]): { debut: number; fin: number } {
  if (cours.length === 0) return { debut: 8, fin: 18 };
  return {
    debut: Math.min(8, ...cours.map(c => c.from.getHours())),
    fin: Math.max(17, ...cours.map(c => c.to.getHours() + (c.to.getMinutes() > 0 ? 1 : 0))),
  };
}
