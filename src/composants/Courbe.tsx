import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";

import { dire } from "@/utils/dates";

import { tracer } from "../logique/courbe";
import { ecrireMoyenne } from "../logique/notes";

const HAUTEUR = 200;
const MARGE = { haut: 18, bas: 28, gauche: 30, droite: 16 };

interface Point { date: Date; average: number }

/** L'évolution de la moyenne, note après note. */
export function Courbe({ points, nom }: { points: Point[]; nom: string }) {
  const cadre = useRef<HTMLDivElement>(null);
  const [largeur, setLargeur] = useState(0);
  const [vise, viser] = useState<number | null>(null);

  useEffect(() => {
    const observateur = new ResizeObserver(([entree]) => setLargeur(entree.contentRect.width));
    observateur.observe(cadre.current!);
    return () => observateur.disconnect();
  }, []);

  const valeurs = points.map(point => point.average);
  // Au moins 4 points d'amplitude : sinon, 0,1 point ressemble à une falaise.
  const milieu = (Math.min(...valeurs) + Math.max(...valeurs)) / 2;
  const demi = Math.max(2, (Math.max(...valeurs) - Math.min(...valeurs)) / 2 + 0.5);
  const bas = Math.max(0, Math.floor(Math.min(milieu - demi, 20 - 2 * demi)));
  const haut = Math.min(20, Math.ceil(Math.max(milieu + demi, 2 * demi)));

  const [premier, dernier] = [points[0].date.getTime(), points.at(-1)!.date.getTime()];
  const x = (date: Date) => MARGE.gauche + ((date.getTime() - premier) / (dernier - premier || 1)) * (largeur - MARGE.gauche - MARGE.droite);
  const y = (valeur: number) => MARGE.haut + ((haut - valeur) / (haut - bas)) * (HAUTEUR - MARGE.haut - MARGE.bas);
  const reperes = Array.from({ length: haut - bas + 1 }, (_, i) => bas + i).filter(n => (haut - bas <= 5 ? true : (n - bas) % 2 === 0));

  const suivre = (evenement: PointerEvent) => {
    const position = evenement.clientX - cadre.current!.getBoundingClientRect().left;
    viser(points.reduce((meilleur, point, i) =>
      Math.abs(x(point.date) - position) < Math.abs(x(points[meilleur].date) - position) ? i : meilleur, 0));
  };
  const auClavier = (evenement: KeyboardEvent) => {
    const pas = { ArrowLeft: -1, ArrowRight: 1 }[evenement.key];
    if (!pas) return;
    evenement.preventDefault();
    viser(Math.min(points.length - 1, Math.max(0, (vise ?? points.length - 1) + pas)));
  };

  const montre = points[vise ?? points.length - 1];
  const trace = tracer(points.map(point => [x(point.date), y(point.average)] as const));
  const sol = HAUTEUR - MARGE.bas;
  return (
    <figure className="courbe">
      <figcaption>
        <strong>{ecrireMoyenne(montre.average)}</strong> le {dire(montre.date, "jourMois")}
      </figcaption>
      <div ref={cadre} tabIndex={0} role="img" onPointerMove={suivre} onPointerDown={suivre} onPointerLeave={() => viser(null)} onKeyDown={auClavier} onBlur={() => viser(null)}
        aria-label={`${nom} : de ${ecrireMoyenne(points[0].average)} à ${ecrireMoyenne(points.at(-1)!.average)} en ${points.length} notes. Flèches gauche et droite pour parcourir.`}>
        {largeur > 0 && (
          <svg width={largeur} height={HAUTEUR} aria-hidden="true">
            <defs><linearGradient id="encre-courbe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" /><stop offset="1" /></linearGradient></defs>
            {reperes.map(n => (
              <g key={n}>
                <line x1={MARGE.gauche} x2={largeur - MARGE.droite} y1={y(n)} y2={y(n)} className="repere" />
                <text x={MARGE.gauche - 8} y={y(n)} textAnchor="end" dominantBaseline="middle">{n}</text>
              </g>
            ))}
            <text x={MARGE.gauche} y={HAUTEUR - 6}>{dire(points[0].date, "court")}</text>
            <text x={largeur - MARGE.droite} y={HAUTEUR - 6} textAnchor="end">{dire(points.at(-1)!.date, "court")}</text>
            {vise !== null && <line x1={x(montre.date)} x2={x(montre.date)} y1={MARGE.haut} y2={HAUTEUR - MARGE.bas} className="viseur" />}
            <path className="aire" d={`${trace}V${sol}H${x(points[0].date)}Z`} />
            <path className="trait" d={trace} pathLength={1} />
            <circle style={{ transform: `translate(${x(montre.date)}px, ${y(montre.average)}px)` }} r={7.5} />
          </svg>
        )}
      </div>
      <details>
        <summary>Voir les chiffres</summary>
        <table>
          <thead><tr><th scope="col">Date</th><th scope="col">Moyenne</th></tr></thead>
          <tbody>{points.map((point, i) => <tr key={i}><td>{dire(point.date, "jourMois")}</td><td>{ecrireMoyenne(point.average)}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
