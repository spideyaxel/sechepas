/*
 * Vient de Papillon 8.6.2 (https://github.com/PapillonApp/Papillon), GPL-3.0.
 * Modifié pour Sèchepas le 31/12/2026.
 */
import { cleanSubjectName } from "./utils";

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

// Des couleurs de feutres, assez foncées pour porter du texte blanc. Le bleu et
// le jaune de Sèchepas restent réservés à l'interface : une matière ne doit pas
// ressembler à un bouton.
const FEUTRES = {
  rouge: "#D02440", orange: "#BA4A06", ocre: "#8A5F00", vert: "#1C7A35", menthe: "#00786D",
  azur: "#0A6EB0", violet: "#6E44DE", magenta: "#B42887", brun: "#80503A", ardoise: "#526189",
};

// Les matières les plus courantes ont une couleur fixe, pour ne jamais se confondre.
const CONNUES: [RegExp, string][] = [
  [/^math/, FEUTRES.azur],
  [/^fran|^litt/, FEUTRES.rouge],
  [/^hist|^g[eo]o|^hggsp/, FEUTRES.ocre],
  [/^angl/, FEUTRES.violet],
  [/^espa|^alle|^ital/, FEUTRES.magenta],
  [/^phys|^chim/, FEUTRES.menthe],
  [/vie et de la terre|^svt|^biolog/, FEUTRES.vert],
  [/conomiques et sociales|^ses/, FEUTRES.brun],
  [/physique et sportive|^eps|^ep s/, FEUTRES.orange],
  [/^philo|moral|^emc/, FEUTRES.ardoise],
];

/** Toujours la même couleur pour une matière, sans rien avoir à enregistrer. */
export function getSubjectColor(subject: string): string {
  const name = cleanSubjectName(subject.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
  const connue = CONNUES.find(([motif]) => motif.test(name));
  if (connue) return connue[1];
  const palette = Object.values(FEUTRES);
  return palette[hashString(name) % palette.length];
}
