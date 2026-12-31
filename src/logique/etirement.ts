/** Taille de lettre à laquelle on mesure les textes. */
export const REFERENCE = 100;

/** Largeur d'un texte à 100 px de haut, avec la police en étroit (50 %), normal (100 %) et large (150 %). */
export type Mesure = [etroit: number, normal: number, large: number];

const entre = (mesure: Mesure, etirement: number) => etirement <= 100
  ? mesure[0] + (mesure[1] - mesure[0]) * (etirement - 50) / 50
  : mesure[1] + (mesure[2] - mesure[1]) * (etirement - 100) / 50;

/** Quel étirement donne cette largeur ? Entre deux dessins de la police, tout est proportionnel. */
function etirer(mesure: Mesure, voulue: number): number {
  const [etroit, normal, large] = mesure;
  const brut = voulue <= normal ? 50 + 50 * (voulue - etroit) / (normal - etroit || 1) : 100 + 50 * (voulue - normal) / (large - normal || 1);
  return Math.min(150, Math.max(50, brut));
}

export interface Ligne { taille: number; etirement: number }

/**
 * Chaque ligne s'élargit ou se resserre pour toucher le bord. Toutes gardent la
 * même hauteur, sauf une ligne trop courte même au plus large : elle grandit.
 */
export function composer(textes: string[], largeur: number, max: number, mesure: (texte: string) => Mesure): Ligne[] {
  const connues = textes.map(mesure);
  const commune = Math.min(max, ...connues.map(m => largeur * REFERENCE / entre(m, 64)));
  return connues.map(m => {
    const voulue = largeur * REFERENCE / commune;
    if (voulue <= m[2]) return { taille: commune, etirement: etirer(m, voulue) };
    return { taille: Math.min(commune * 1.45, largeur * REFERENCE / m[2]), etirement: 150 };
  });
}
