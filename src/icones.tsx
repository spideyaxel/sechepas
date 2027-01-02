import type { SVGProps } from "react";

// Des traits ronds, comme tracés au feutre.
const TRACES = {
  accueil: "M4 11.4 10.6 5.2a2 2 0 0 1 2.8 0L20 11.4v6.1a2.6 2.6 0 0 1-2.6 2.6H6.6A2.6 2.6 0 0 1 4 17.5ZM9.6 15.4c1.5 1.2 3.3 1.2 4.8 0",
  cours: "M6.6 5.2h10.8A2.6 2.6 0 0 1 20 7.8v9.7a2.6 2.6 0 0 1-2.6 2.6H6.6A2.6 2.6 0 0 1 4 17.5V7.8a2.6 2.6 0 0 1 2.6-2.6ZM4 10.3h16M8.3 3.4v3.4M15.7 3.4v3.4",
  devoirs: "M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM8.2 12.3l2.6 2.6 5-5.4",
  notes: "M4 20h16M7 16v-3.5M12 16V5M17 16V9",
  reglages: "M4 8h7M17 8h3M4 16h3M13 16h7M14 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM10 13.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z",
  actualiser: "M19.7 13.2A8 8 0 1 1 18.5 7.6M20 3.8v4.6h-4.6",
  gauche: "M14.5 5.5 8 12l6.5 6.5",
  droite: "M9.5 5.5 16 12l-6.5 6.5",
  plus: "M12 5v14M5 12h14",
  fermer: "M6.5 6.5l11 11M17.5 6.5l-11 11",
  piece: "M19.5 11.5 12 19a4.7 4.7 0 0 1-6.6-6.6l7.7-7.7a3.1 3.1 0 0 1 4.4 4.4l-7.7 7.7a1.5 1.5 0 0 1-2.2-2.2l7-7",
  camera: "M5.5 7.5h2.2L9.3 5h5.4l1.6 2.5h2.2A2.5 2.5 0 0 1 21 10v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17v-7a2.5 2.5 0 0 1 2.5-2.5ZM12 10a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6Z",
  image: "M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM4.5 17.5 9 12.5l3.5 3.5 2.5-2.5 4.5 4.5M15.5 8.5v.01",
  crayon: "M4.5 19.5l1-4L16 5a2.1 2.1 0 0 1 3 3L8.5 18.5ZM14 7l3 3",
  lien: "M13.5 4.5h6v6M19 5l-8.5 8.5M10 5.5H7.5a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3V14",
  qr: "M5.5 4h3A1.5 1.5 0 0 1 10 5.5v3A1.5 1.5 0 0 1 8.5 10h-3A1.5 1.5 0 0 1 4 8.5v-3A1.5 1.5 0 0 1 5.5 4ZM15.5 4h3A1.5 1.5 0 0 1 20 5.5v3a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 14 8.5v-3A1.5 1.5 0 0 1 15.5 4ZM5.5 14h3a1.5 1.5 0 0 1 1.5 1.5v3A1.5 1.5 0 0 1 8.5 20h-3A1.5 1.5 0 0 1 4 18.5v-3A1.5 1.5 0 0 1 5.5 14ZM14 14v2.5M14 20h2.5M20 14v3M17.5 14v.01M20 20v.01",
  copier: "M10.5 8.5h7a2.5 2.5 0 0 1 2.5 2.5v7a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 8 18v-7a2.5 2.5 0 0 1 2.5-2.5ZM16 5.5A2 2 0 0 0 14 3.5H6A2.5 2.5 0 0 0 3.5 6v8a2 2 0 0 0 1.5 1.9",
  cadenas: "M7 10.5h10a2 2 0 0 1 2 2v5.5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5.5a2 2 0 0 1 2-2ZM8 10.5V8a4 4 0 0 1 8 0v2.5",
  lecture: "M8.5 5.8v12.4a.8.8 0 0 0 1.2.7l9.6-6.2a.8.8 0 0 0 0-1.4L9.7 5.1a.8.8 0 0 0-1.2.7Z",
  pause: "M8.5 6v12M15.5 6v12",
  telephone: "M8.5 3h7A2.5 2.5 0 0 1 18 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 18.5v-13A2.5 2.5 0 0 1 8.5 3ZM11 18h2",
  ordi: "M6 5h12a2 2 0 0 1 2 2v7.5H4V7a2 2 0 0 1 2-2ZM2.5 18.5h19",
  points: "M12 5v.01M12 12v.01M12 19v.01",
  cloche: "M6 9.5a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4s2-1.5 2-6.5M10 20a2.2 2.2 0 0 0 4 0",
  horloge: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 8v4.3l2.8 1.7",
} as const;

export type NomIcone = keyof typeof TRACES;

export function Icone({ nom, taille = 24, ...reste }: { nom: NomIcone; taille?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...reste}>
      <path d={TRACES[nom]} />
    </svg>
  );
}
