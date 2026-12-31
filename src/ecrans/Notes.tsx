import { useEffect, useMemo, useState } from "react";

import { dire } from "@/utils/dates";
import { getOverallAverage } from "@/utils/grades/algorithms/subject";
import { getAveragesOverTime } from "@/utils/grades/algorithms/time";
import { getSubjectName } from "@/utils/subjects/name";

import { Page, teinte, Vide } from "../composants/commun";
import { Courbe } from "../composants/Courbe";
import { Simulateur } from "../composants/Simulateur";
import { useEnLigne } from "../crochets";
import { chargerNotes, useEtat } from "../etat";
import { compte, ecrireMoyenne, ecrireNote, periodeAMontrer, toutesLesNotes } from "../logique/notes";

export function Notes() {
  const { periodes, notes: parPeriode } = useEtat(etat => etat.donnees);
  const enLigne = useEnLigne();
  const [choix, setChoix] = useState<string | null>(null);
  const periode = periodes.find(autre => autre.id === choix) ?? periodeAMontrer(periodes, parPeriode);
  const notes = periode && parPeriode[periode.id];

  useEffect(() => { if (periode) void chargerNotes(periode); }, [periode?.id, enLigne]);

  const points = useMemo(() => getAveragesOverTime(toutesLesNotes(notes)), [notes]);
  const officielle = compte(notes?.studentOverall);
  const generale = officielle ? notes!.studentOverall.value : getOverallAverage(toutesLesNotes(notes));
  const matieres = [...(notes?.subjects ?? [])].sort((a, b) => getSubjectName(a.name).localeCompare(getSubjectName(b.name), "fr"));

  return (
    <Page titre="Notes">
      {periodes.length > 1 && (
        <label className="periode">
          <span className="cache">Période</span>
          <select value={periode?.id} onChange={evenement => setChoix(evenement.target.value)}>
            {periodes.map(autre => <option key={autre.id} value={autre.id}>{autre.name}</option>)}
          </select>
        </label>
      )}
      {!notes || toutesLesNotes(notes).length === 0 ? (
        <Vide titre={!notes && periode && enLigne ? "Je demande à PRONOTE…" : "Aucune note ici"}>
          {!enLigne && !notes ? "Sans réseau, seules les périodes déjà vues s’affichent." : "Le calme avant les contrôles."}
        </Vide>
      ) : (
        <div className="notes">
          <section className="moyennes">
            <p className="generale"><strong>{ecrireMoyenne(generale)}</strong> de moyenne générale</p>
            <p className="aide">
              {compte(notes.classAverage) && `La classe est à ${ecrireNote(notes.classAverage)}. `}
              {!officielle && "Ton établissement ne la publie pas : c’est Sèchepas qui la calcule."}
            </p>
            {points.length > 1 && <Courbe points={points} nom="Moyenne générale" />}
          </section>
          <Simulateur key={periode.id} notes={notes} />
          <section className="matieres">
            <h2>Par matière</h2>
            <ul className="lignes">
              {matieres.map(matiere => (
                <li key={matiere.id} style={teinte(matiere.name)}>
                  <details>
                    <summary>
                      <span className="matiere">{getSubjectName(matiere.name)}</span>
                      {compte(matiere.classAverage) && <span className="classe">classe {ecrireNote(matiere.classAverage)}</span>}
                      <strong className="valeur">{ecrireNote(matiere.studentAverage)}</strong>
                    </summary>
                    <table>
                      <thead><tr><th scope="col">Contrôle</th><th scope="col">Coef.</th><th scope="col">Classe</th><th scope="col">Note</th></tr></thead>
                      <tbody>
                        {[...(matiere.grades ?? [])].sort((a, b) => (b.givenAt?.getTime() ?? 0) - (a.givenAt?.getTime() ?? 0)).map(note => (
                          <tr key={note.id}>
                            <td>{note.description || "Sans titre"}<small>{note.givenAt && dire(note.givenAt, "court")}{note.bonus && ", bonus"}{note.optional && ", facultatif"}</small></td>
                            <td>{note.coefficient.toLocaleString("fr-FR")}</td>
                            <td>{ecrireNote(note.averageScore)}</td>
                            <td><strong>{ecrireNote(note.studentScore)}</strong>{compte(note.studentScore) && `/${note.outOf?.value ?? 20}`}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </Page>
  );
}
