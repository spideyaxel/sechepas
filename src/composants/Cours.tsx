import { type CSSProperties, useState } from "react";

import { type Course, CourseStatus } from "@/services/shared/timetable";
import { cleJour, dire, heure, joursEntre } from "@/utils/dates";
import { getShortSubjectName, getSubjectName } from "@/utils/subjects/name";

import { bornes, placer } from "../logique/grille";
import { Etiquette, etiquette, teinte } from "./commun";
import { Dialogue } from "./Dialogue";

const minutes = (date: Date) => date.getHours() * 60 + date.getMinutes();
const plage = (cours: Course) => `${heure(cours.from)} – ${heure(cours.to)}`;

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
    <Dialogue titre={getSubjectName(cours.subject)} fermer={fermer}>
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

/** Les cours d'une journée, en lignes. */
export function ListeCours({ cours, maintenant }: { cours: Course[]; maintenant: Date }) {
  const [ouvert, ouvrir] = useState<Course | null>(null);
  return (
    <>
      <ol className="lignes">
        {cours.map(c => {
          const annule = c.status === CourseStatus.CANCELED;
          const enCours = !annule && c.from <= maintenant && maintenant < c.to;
          const classes = ["ligne-cours", annule && "annule", enCours && "en-cours", c.to <= maintenant && "passe"];
          return (
            <li key={c.id} style={teinte(c.subject)}>
              <button type="button" className={classes.filter(Boolean).join(" ")} onClick={() => ouvrir(c)}
                aria-current={enCours ? "time" : undefined}>
                <span className="horaire">{heure(c.from)}</span>
                <span className="matiere">{getSubjectName(c.subject)} <Etiquette cours={c} /></span>
                <span className="salle">{!annule && c.room}</span>
              </button>
            </li>
          );
        })}
      </ol>
      {ouvert && <FicheCours cours={ouvert} fermer={() => ouvrir(null)} />}
    </>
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
            {joursEntre(jour, maintenant) === 0 && minute >= debut * 60 && minute <= fin * 60 && (
              <span className="maintenant" style={position(minute, minute)} aria-hidden="true" />
            )}
            {placer(duJour).map(({ cours: c, colonne, colonnes }) => {
              const infos = etiquette(c);
              return (
                <button key={c.id} type="button" onClick={() => ouvrir(c)}
                  className={["case", infos?.genre, colonnes > 1 && "partage", minutes(c.to) - minutes(c.from) <= 60 && "courte"].filter(Boolean).join(" ")}
                  style={{ ...teinte(c.subject), ...position(minutes(c.from), minutes(c.to)), "--colonne": colonne, "--colonnes": colonnes } as CSSProperties}>
                  <strong>
                    {semaine ? <><span className="abrege">{getShortSubjectName(c.subject)}</span><span className="entier">{getSubjectName(c.subject)}</span></> : getSubjectName(c.subject)}
                  </strong>
                  {infos && <Etiquette cours={c} courte={semaine} />}
                  {c.status !== CourseStatus.CANCELED && c.room && <span className="salle">{c.room}</span>}
                  <span className="details">{plage(c)}{c.teacher && `, ${c.teacher}`}</span>
                </button>
              );
            })}
          </div>
        );
      })}
      {ouvert && <FicheCours cours={ouvert} fermer={() => ouvrir(null)} />}
    </div>
  );
}
