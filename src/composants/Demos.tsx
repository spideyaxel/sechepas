import { type CSSProperties, useMemo, useState } from "react";

import { generateMockGrades, generateMockPeriods, generateMockTimetable } from "@/services/mock/data";
import type { Homework } from "@/services/shared/homework";
import { ajouterJours, debutDuJour, duree, heure, lundiDe } from "@/utils/dates";

import { feter } from "../encre/eclats";
import { faireSortir, useEtat } from "../etat";
import { bilanDuJour, phraseDuMoment } from "../logique/journee";
import { LigneDevoir } from "./Devoir";
import { EncreDeLEntete, Entete } from "./Entete";
import { Mascotte } from "./Mascotte";
import { Simulateur } from "./Simulateur";

/*
 * Trois morceaux de l'appli à toucher sans se connecter, pour la page d'accueil
 * du site. Ce sont les vrais composants, avec de faux cours et de fausses notes.
 */

/** On fait glisser l'heure, et l'accueil de l'appli suit. C'est le vrai, avec de faux cours. */
export function DemoHeure() {
  const [minute, setMinute] = useState(8 * 60 + 48);
  const mardi = useMemo(() => ajouterJours(lundiDe(new Date()), 1), []);
  const cours = useMemo(() => generateMockTimetable(lundiDe(mardi)), [mardi]);
  const maintenant = new Date(debutDuJour(mardi).getTime());
  maintenant.setHours(0, minute);
  const phrase = phraseDuMoment(cours.filter(autre => autre.from.getDate() === mardi.getDate()), maintenant);
  const { total, reste } = bilanDuJour(cours, mardi, maintenant);

  return (
    <div className="ecran-demo">
      <div className="scene">
        <EncreDeLEntete />
        <Entete avant={<p className="salut">Salut toi</p>} actions={<p className="heure-demo titre">{heure(maintenant)}</p>}
          lignes={reste > 0 ? phrase.lignes : ["C’est fini", "file"]} max={72} niveau={reste / total} humeur={reste > 0 ? "content" : "joie"}>
          {reste > 0 && phrase.salle && <p className="ou"><mark className="fluo titre">{/^[a-z]?\s?\d/i.test(phrase.salle) ? "Salle " : ""}{phrase.salle}</mark></p>}
          <p className="niveau">{reste > 0 ? <>Encore <strong>{duree(reste)}</strong> de cours aujourd’hui</> : "Plus de cours aujourd’hui"}</p>
        </Entete>
      </div>
      <label className="glisse-heure">Fais glisser l’heure
        <input type="range" min={7 * 60 + 30} max={17 * 60} step={2} value={minute} onChange={evenement => setMinute(Number(evenement.target.value))}
          aria-valuetext={heure(maintenant)} style={{ "--plein": `${(minute - 450) / 570 * 100}%` } as CSSProperties} />
      </label>
    </div>
  );
}

export function DemoDevoirs() {
  const maintenant = useMemo(() => new Date(), []);
  const depart = useMemo<Homework[]>(() => [
    ["Mathématiques", "Exercices 42 à 47, et sans la calculette.", 1],
    ["Français", "Lire Germinal. En entier. Oui, en entier.", 1],
    ["Anglais", "Apprendre « to procrastinate » au prétérit.", 3],
  ].map(([subject, content, jours], i) => ({
    id: `vitrine-${i}`, subject: String(subject), content: String(content), dueDate: ajouterJours(debutDuJour(maintenant), Number(jours)),
    isDone: false, attachments: [], evaluation: i === 0, custom: false,
  })), []);
  const [devoirs, setDevoirs] = useState(depart);
  const sortants = useEtat(etat => etat.sortants);
  const restants = devoirs.filter(devoir => !devoir.isDone || sortants.includes(devoir.id));

  const cocher = (devoir: Homework, fait: boolean) => {
    if (fait) faireSortir(devoir.id);
    const suite = devoirs.map(autre => autre.id === devoir.id ? { ...autre, isDone: fait } : autre);
    setDevoirs(suite);
    if (suite.every(autre => autre.isDone)) setTimeout(feter, 700);
  };

  return restants.length > 0
    ? <ul className="devoirs">{restants.map((devoir, i) => <LigneDevoir key={devoir.id} devoir={devoir} maintenant={maintenant} cocher={cocher} i={i} />)}</ul>
    : (
      <div className="tout-fait entre">
        <Mascotte humeur="fier" taille="8rem" />
        <p className="titre">Tout est fait</p>
        <button type="button" className="bouton" onClick={() => setDevoirs(depart)}>Encore</button>
      </div>
    );
}

export function DemoNotes() {
  const notes = useMemo(() => {
    const maintenant = new Date();
    const [premier] = generateMockPeriods(maintenant);
    return generateMockGrades(premier, premier.end);
  }, []);
  return <Simulateur notes={notes} />;
}
