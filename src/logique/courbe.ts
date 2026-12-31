export type Point = readonly [x: number, y: number];

/**
 * Une courbe douce qui passe par tous les points sans jamais inventer de bosse :
 * entre deux notes, elle ne dépasse ni l'une ni l'autre (interpolation monotone).
 */
export function tracer(points: Point[]): string {
  const n = points.length;
  if (n === 0) return "";
  const pentes = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0] || 1));
  const tangentes = points.map((_, i) => {
    const [avant, apres] = [pentes[i - 1], pentes[i]];
    if (avant === undefined || apres === undefined) return avant ?? apres ?? 0;
    // Un sommet ou un creux reste à plat.
    return avant * apres <= 0 ? 0 : 2 * avant * apres / (avant + apres);
  });
  const lire = (nombre: number) => Number(nombre.toFixed(2));
  return points.slice(1).reduce((chemin, [x, y], i) => {
    const [x0, y0] = points[i];
    const tiers = (x - x0) / 3;
    return `${chemin}C${lire(x0 + tiers)} ${lire(y0 + tangentes[i] * tiers)} ${lire(x - tiers)} ${lire(y - tangentes[i + 1] * tiers)} ${lire(x)} ${lire(y)}`;
  }, `M${lire(points[0][0])} ${lire(points[0][1])}`);
}
