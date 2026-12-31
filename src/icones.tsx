import type { SVGProps } from "react";

// Traits droits et angles coupés à 45°, comme la coche du logo.
const TRACES = {
  accueil: "M4 11 12 4l8 7v9h-5v-6H9v6H4z",
  cours: "M4 6h16v14H4zM4 11h16M8 3v5M16 3v5",
  devoirs: "M5 4h14v16H5zM8.5 12l2.5 2.5 5-5",
  notes: "M4 20h16M6 20v-6M12 20V5M18 20v-9",
  reglages: "M4 7h9M18 7h2M4 17h2M11 17h9M13 4.5v5h5v-5zM6 14.5v5h5v-5z",
  actualiser: "M19 8a8 8 0 1 0 1 6M20 3v6h-6",
  gauche: "M15 5l-7 7 7 7",
  droite: "M9 5l7 7-7 7",
  plus: "M12 5v14M5 12h14",
  fermer: "M6 6l12 12M18 6 6 18",
  piece: "M8 7v9l4 4 4-4V6l-3-3-3 3v9l2 2",
  camera: "M3 7h5l2-3h4l2 3h5v12H3zM12 10l3 3-3 3-3-3z",
  image: "M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4",
  crayon: "M4 20v-4L16 4l4 4L8 20zM13 7l4 4",
  corbeille: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  lien: "M13 5h6v6M19 5l-9 9M10 5H5v14h14v-5",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM13 14h3v3M20 13v4M13 20h3M19 20h2",
  sortir: "M10 4H4v16h6M9 12h11M16 8l4 4-4 4",
} as const;

export type NomIcone = keyof typeof TRACES;

export function Icone({ nom, taille = 24, ...reste }: { nom: NomIcone; taille?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden="true" {...reste}>
      <path d={TRACES[nom]} />
    </svg>
  );
}

/** La coche du logo, telle quelle. */
export function Coche() {
  return (
    <svg className="coche" viewBox="347 127 375 296" aria-hidden="true">
      <path d="M492.1 422.4L721.9 192.6L656.9 127.6L492.1 292.3L412.2 212.4L347.1 277.5Z" />
    </svg>
  );
}
