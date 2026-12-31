import { type CSSProperties, useState } from "react";

import type { PeriodGrades } from "@/services/shared/grade";
import { getSubjectName } from "@/utils/subjects/name";

import { ecrireEcart, ecrireMoyenne, simuler } from "../logique/notes";
import { type Humeur, Mascotte } from "./Mascotte";
import { Rouleau } from "./Rouleau";

function verdict(ecart: number): [phrase: string, humeur: Humeur] {
  if (ecart >= 0.5) return ["Ça, ça paie.", "fier"];
  if (ecart >= 0.05) return ["C’est toujours ça de pris.", "joie"];
  if (ecart > -0.05) return ["Pas de vague.", "content"];
  if (ecart > -0.5) return ["Ça pique un peu.", "surpris"];
  return ["On va éviter ce scénario.", "inquiet"];
}

export function Simulateur({ notes }: { notes: PeriodGrades }) {
  const [matiere, setMatiere] = useState(notes.subjects[0].id);
  const [bareme, setBareme] = useState(20);
  const [note, setNote] = useState(14);
  const [coefficient, setCoefficient] = useState(1);

  const choisie = notes.subjects.find(sujet => sujet.id === matiere) ?? notes.subjects[0];
  const resultat = simuler(notes, choisie.id, note, bareme, coefficient);
  const ecart = resultat.matiereAvant < 0 ? 0 : resultat.matiereApres - resultat.matiereAvant;
  const [phrase, humeur] = verdict(ecart);
  const lignes: [string, number, number][] = [
    [getSubjectName(choisie.name), resultat.matiereAvant, resultat.matiereApres],
    ["Moyenne générale", resultat.generaleAvant, resultat.generaleApres],
  ];

  const changerBareme = (nouveau: number) => {
    setNote(Math.round((note / bareme) * nouveau * 2) / 2);
    setBareme(nouveau);
  };

  return (
    <section className="simulateur" aria-labelledby="titre-simulateur">
      <h2 id="titre-simulateur">Et si au prochain contrôle…</h2>
      <label className="note-simu">
        <span className="titre">J’ai <output className="fluo">{note.toLocaleString("fr-FR")}</output> sur {bareme}</span>
        <input type="range" min={0} max={bareme} step={0.5} value={note} onChange={evenement => setNote(Number(evenement.target.value))}
          aria-valuetext={`${note.toLocaleString("fr-FR")} sur ${bareme}`} style={{ "--plein": `${(note / bareme) * 100}%` } as CSSProperties} />
      </label>
      <div className="reglages-simu">
        <label>En
          <select value={choisie.id} onChange={evenement => setMatiere(evenement.target.value)}>
            {notes.subjects.map(sujet => <option key={sujet.id} value={sujet.id}>{getSubjectName(sujet.name)}</option>)}
          </select>
        </label>
        <label>Noté sur
          <select value={bareme} onChange={evenement => changerBareme(Number(evenement.target.value))}>
            {[20, 10, 5, 40].map(valeur => <option key={valeur}>{valeur}</option>)}
          </select>
        </label>
        <label>Coefficient
          <select value={coefficient} onChange={evenement => setCoefficient(Number(evenement.target.value))}>
            {[0.5, 1, 1.5, 2, 3, 4, 5].map(valeur => <option key={valeur} value={valeur}>{valeur.toLocaleString("fr-FR")}</option>)}
          </select>
        </label>
      </div>
      <dl aria-live="polite">
        {lignes.map(([nom, avant, apres]) => {
          const signe = Math.round((apres - avant) * 100);
          return (
            <div key={nom}>
              <dt>{nom}</dt>
              <dd>
                {avant >= 0 && <s>{ecrireMoyenne(avant)}</s>}
                <strong className="titre"><Rouleau>{ecrireMoyenne(apres)}</Rouleau></strong>
                {avant >= 0 && <span className={signe > 0 ? "ecart monte" : signe < 0 ? "ecart baisse" : "ecart"}>{ecrireEcart(avant, apres)}</span>}
              </dd>
            </div>
          );
        })}
      </dl>
      <div className="verdict">
        <Mascotte humeur={humeur} taille="4.25rem" />
        <p><strong>{phrase}</strong> <span className="aide">C’est une estimation : ton établissement peut compter autrement.</span></p>
      </div>
    </section>
  );
}
