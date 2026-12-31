import { type CSSProperties, type ReactNode, useEffect, useState } from "react";

import { type Course, CourseStatus } from "@/services/shared/timetable";
import { heure } from "@/utils/dates";
import { getSubjectColor } from "@/utils/subjects/colors";

import { useEnLigne } from "../crochets";
import { synchroniser, useEtat } from "../etat";
import { Icone } from "../icones";
import { lien } from "../routeur";
import { type Humeur, Mascotte } from "./Mascotte";

export const teinte = (matiere: string) => ({ "--teinte": getSubjectColor(matiere) }) as CSSProperties;
/** Le rang d'un élément dans son arrivée à l'écran. */
export const rang = (i: number) => ({ "--i": Math.min(i, 12) }) as CSSProperties;

/** Ce qui sort de l'ordinaire dans un cours. `court` sert dans les cases étroites. */
export function etiquette(cours: Course): { texte: string; court: string; genre: "annule" | "modifie" | "controle" | "visio" } | null {
  switch (cours.status) {
  case CourseStatus.CANCELED:
    return { court: "Annulé", texte: cours.customStatus && !/annul/i.test(cours.customStatus) ? `Annulé, ${cours.customStatus}` : "Annulé", genre: "annule" };
  case CourseStatus.EDITED: return { court: "Modifié", texte: cours.customStatus ?? "Modifié", genre: "modifie" };
  case CourseStatus.EVALUATED: return { court: "Contrôle", texte: "Contrôle", genre: "controle" };
  case CourseStatus.ONLINE: return { court: "Visio", texte: "En visio", genre: "visio" };
  default: return null;
  }
}

export function Etiquette({ cours, courte }: { cours: Course; courte?: boolean }) {
  const infos = etiquette(cours);
  return infos && <span className={`etiquette ${infos.genre}`}>{courte ? infos.court : infos.texte}</span>;
}

/** Bouton d'actualisation et fraîcheur des données. */
export function Fraicheur() {
  const { synchro, donnees: { maj } } = useEtat();
  const enLigne = useEnLigne();
  const [tour, setTour] = useState(0);
  const aujourdhui = maj && maj.toDateString() === new Date().toDateString();
  const quand = maj && (aujourdhui ? `à ${heure(maj)}` : `le ${maj.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`);

  return (
    <button type="button" className="fraicheur" onClick={() => { setTour(tour + 1); void synchroniser(); }} disabled={synchro || !enLigne}
      aria-label={synchro ? "Actualisation en cours" : enLigne ? "Actualiser" : "Hors ligne"}>
      <span>{!enLigne ? `Hors ligne${quand ? `, vu ${quand}` : ""}` : synchro ? "Je demande à PRONOTE" : quand && `Vu ${quand}`}</span>
      <Icone nom="actualiser" className={synchro ? "tourne" : undefined} style={{ rotate: `${tour}turn` }} />
    </button>
  );
}

/** Le dernier problème rencontré, et quoi faire. */
export function Probleme() {
  const souci = useEtat(etat => etat.souci);
  return souci && (
    <div className="probleme" role="alert">
      <p><strong>{souci.titre}.</strong> {souci.aide}</p>
      {souci.reconnexion
        ? <a className="bouton" {...lien("/connexion")}>Reconnecter PRONOTE</a>
        : <button type="button" className="bouton discret" onClick={() => void synchroniser()}>Réessayer</button>}
    </div>
  );
}

/** Le contenu d'un écran, sous son en-tête. */
export function Contenu({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`contenu ${className}`}>
      <Probleme />
      {children}
    </div>
  );
}

export function Vide({ titre, humeur = "clin", children }: { titre: string; humeur?: Humeur; children?: ReactNode }) {
  return (
    <div className="vide entre">
      <Mascotte humeur={humeur} taille="6rem" />
      <p className="titre gros">{titre}</p>
      {children && <p>{children}</p>}
    </div>
  );
}

/** Une valeur qui suit une cible en douceur : sert aux barres et aux jauges qui partent de zéro. */
export function useArrivee(cible: number, depart = 0): number {
  const [valeur, setValeur] = useState(depart);
  useEffect(() => {
    const image = requestAnimationFrame(() => setValeur(cible));
    return () => cancelAnimationFrame(image);
  }, [cible]);
  return valeur;
}
