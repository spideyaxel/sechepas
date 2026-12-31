import { type CSSProperties, Fragment, type PointerEvent, type ReactNode, useRef, useState } from "react";

import { type Course, CourseStatus } from "@/services/shared/timetable";
import { cleJour, dire, duree, heure, joursEntre } from "@/utils/dates";
import { getShortSubjectName, getSubjectName } from "@/utils/subjects/name";

import { bornes, placer } from "../logique/grille";
import { Etiquette, etiquette, rang, teinte } from "./commun";
import { Dialogue } from "./Dialogue";

const minutes = (date: Date) => date.getHours() * 60 + date.getMinutes();
const plage = (cours: Course) => `${heure(cours.from)} – ${heure(cours.to)}`;
const TROU_MIN = 40 * 60_000;

export function FicheCours({ cours, fermer }: { cours: Course; fermer: () => void }) {
  const infos: [string, string | undefined][] = [
    ["Quand", `${dire(cours.from, "long")}, ${plage(cours)}`],
    ["Où", cours.room],
    ["Avec", cours.teacher],
    ["Groupe", cours.group],
    ["À savoir", cours.additionalInfo],
  ];
  const visio = cours.url && /^https:\/\//.test(cours.url) ? cours.url : null;
  return (
    <Dialogue titre={getSubjectName(cours.subject)} fermer={fermer} style={teinte(cours.subject)}>
      <Etiquette cours={cours} />
      <dl className="infos">
        {infos.filter(([, valeur]) => valeur).map(([nom, valeur]) => (
          <div key={nom}><dt>{nom}</dt><dd>{valeur}</dd></div>
        ))}
      </dl>
      {visio && <a className="bouton" href={visio} target="_blank" rel="noopener noreferrer">Rejoindre la visio</a>}
    </Dialogue>
  );
}

/** Le temps libre entre deux cours. À midi, on mange. */
function Trou({ de, a }: { de: Date; a: Date }) {
  const midi = minutes(de) <= 13 * 60 && minutes(a) >= 12 * 60 + 15;
  return <li className="trou">{midi ? "À table, " : ""}{duree(a.getTime() - de.getTime())}{midi ? "" : " de trou"}</li>;
}

/** Une journée, cours après cours. Ce qui est passé a séché, ce qui est en cours se remplit. */
export function ListeCours({ cours, maintenant }: { cours: Course[]; maintenant: Date }) {
  const [ouvert, ouvrir] = useState<Course | null>(null);
  const tries = [...cours].sort((a, b) => a.from.getTime() - b.from.getTime());
  let fin: Date | null = null;
  return (
    <>
      <ol className="journee">
        {tries.map((c, i) => {
          const annule = c.status === CourseStatus.CANCELED;
          const enCours = !annule && c.from <= maintenant && maintenant < c.to;
          const avancee = (maintenant.getTime() - c.from.getTime()) / (c.to.getTime() - c.from.getTime());
          const avant = fin;
          if (!fin || c.to > fin) fin = c.to;
          const classes = ["bloc", annule && "annule", enCours && "en-cours", c.to <= maintenant && "passe"];
          return (
            <Fragment key={c.id}>
              {avant && c.from.getTime() - avant.getTime() >= TROU_MIN && <Trou de={avant} a={c.from} />}
              <li className="entre" style={{ ...teinte(c.subject), ...rang(i) }}>
                <span className="horaire">{heure(c.from)}</span>
                <button type="button" className={classes.filter(Boolean).join(" ")} onClick={() => ouvrir(c)} aria-current={enCours ? "time" : undefined}
                  style={enCours ? { "--plein": `${(avancee * 100).toFixed(1)}%` } as CSSProperties : undefined}>
                  <span className="matiere titre">{getSubjectName(c.subject)}</span>
                  {!annule && c.room && <span className="salle">{c.room}</span>}
                  <span className="details">
                    {enCours ? `Encore ${duree(c.to.getTime() - maintenant.getTime())}` : `Jusqu’à ${heure(c.to)}`}{c.teacher && `, ${c.teacher}`}
                  </span>
                  <Etiquette cours={c} />
                </button>
              </li>
            </Fragment>
          );
        })}
      </ol>
      {ouvert && <FicheCours cours={ouvert} fermer={() => ouvrir(null)} />}
    </>
  );
}

/** Glisser du doigt vers la gauche ou la droite pour changer de page. */
export function Balayable({ aller, children }: { aller: (sens: 1 | -1) => void; children: ReactNode }) {
  const depart = useRef<{ x: number; y: number } | null>(null);
  const lacher = (evenement: PointerEvent) => {
    const debut = depart.current;
    depart.current = null;
    if (!debut || evenement.pointerType === "mouse") return;
    const [dx, dy] = [evenement.clientX - debut.x, evenement.clientY - debut.y];
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.8) aller(dx < 0 ? 1 : -1);
  };
  return (
    <div className="balayable" onPointerDown={evenement => { depart.current = { x: evenement.clientX, y: evenement.clientY }; }}
      onPointerUp={lacher} onPointerCancel={() => { depart.current = null; }}>
      {children}
    </div>
  );
}

/** La grille horaire, pour un jour ou pour la semaine. */
export function Grille({ jours, cours, maintenant }: { jours: Date[]; cours: Course[]; maintenant: Date }) {
  const [ouvert, ouvrir] = useState<Course | null>(null);
  const { debut, fin } = bornes(cours);
  const heures = Array.from({ length: fin - debut + 1 }, (_, i) => debut + i);
  const position = (de: number, a: number) =>
    ({ "--de": (de - debut * 60) / 60, "--duree": (a - de) / 60 }) as CSSProperties;
  const semaine = jours.length > 1;

  return (
    <div className={semaine ? "grille semaine" : "grille"} style={{ "--heures": fin - debut, "--jours": jours.length } as CSSProperties}>
      {semaine && jours.map((jour, i) => (
        <h3 key={cleJour(jour)} className={joursEntre(jour, maintenant) === 0 ? "aujourdhui" : undefined}
          style={{ gridColumn: i + 2 }}>
          <span className="abrege" aria-hidden="true">{dire(jour, "semaineCourt").replace(".", "")}</span>
          <span className="entier">{dire(jour, "semaine")}</span> {jour.getDate()}
        </h3>
      ))}
      <div className="heures" aria-hidden="true">
        {heures.map(h => <span key={h} style={position(h * 60, h * 60)}>{h} h</span>)}
      </div>
      {jours.map((jour, i) => {
        const duJour = cours.filter(c => joursEntre(c.from, jour) === 0);
        const minute = minutes(maintenant);
        return (
          <div key={cleJour(jour)} className="jour" style={{ gridColumn: i + 2 }}>
            {placer(duJour).map(({ cours: c, colonne, colonnes }, j) => {
              const infos = etiquette(c);
              const enCours = c.status !== CourseStatus.CANCELED && c.from <= maintenant && maintenant < c.to;
              return (
                <button key={c.id} type="button" onClick={() => ouvrir(c)} aria-current={enCours ? "time" : undefined}
                  className={["case entre", infos?.genre, enCours && "en-cours", colonnes > 1 && "partage", minutes(c.to) - minutes(c.from) <= 60 && "courte"].filter(Boolean).join(" ")}
                  style={{ ...teinte(c.subject), ...position(minutes(c.from), minutes(c.to)), ...rang(i + j), "--colonne": colonne, "--colonnes": colonnes } as CSSProperties}>
                  <strong className="titre">
                    {semaine ? <><span className="abrege">{getShortSubjectName(c.subject)}</span><span className="entier">{getSubjectName(c.subject)}</span></> : getSubjectName(c.subject)}
                  </strong>
                  {infos && <Etiquette cours={c} courte={semaine} />}
                  {c.status !== CourseStatus.CANCELED && c.room && <span className="salle">{c.room}</span>}
                  <span className="details">{plage(c)}{c.teacher && `, ${c.teacher}`}</span>
                </button>
              );
            })}
            {joursEntre(jour, maintenant) === 0 && minute >= debut * 60 && minute <= fin * 60 && (
              <span className="maintenant" style={position(minute, minute)} aria-hidden="true" />
            )}
          </div>
        );
      })}
      {ouvert && <FicheCours cours={ouvert} fermer={() => ouvrir(null)} />}
    </div>
  );
}
