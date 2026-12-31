import { type CSSProperties, useEffect, useMemo, useState } from "react";

import type { Subject } from "@/services/shared/grade";
import { dire } from "@/utils/dates";
import { getOverallAverage } from "@/utils/grades/algorithms/subject";
import { getAveragesOverTime } from "@/utils/grades/algorithms/time";
import { getSubjectName } from "@/utils/subjects/name";

import { Contenu, Fraicheur, rang, teinte, useArrivee, Vide } from "../composants/commun";
import { Courbe } from "../composants/Courbe";
import { Entete } from "../composants/Entete";
import type { Humeur } from "../composants/Mascotte";
import { Rouleau } from "../composants/Rouleau";
import { Simulateur } from "../composants/Simulateur";
import { useEnLigne } from "../crochets";
import { chargerNotes, useEtat } from "../etat";
import { compte, ecrireMoyenne, ecrireNote, periodeAMontrer, toutesLesNotes } from "../logique/notes";

const humeurPour = (moyenne: number): Humeur => moyenne >= 15 ? "fier" : moyenne >= 11 ? "content" : moyenne >= 0 ? "inquiet" : "dort";

/** Une matière : sa barre d'encre sur 20, un repère pour la classe, et le détail en dessous. */
function LigneMatiere({ matiere, i }: { matiere: Subject; i: number }) {
  const moyenne = compte(matiere.studentAverage) ? matiere.studentAverage!.value : 0;
  const remplie = useArrivee(moyenne);
  return (
    <li className="entre" style={{ ...teinte(matiere.name), ...rang(i) }}>
      <details>
        <summary>
          <span className="matiere">{getSubjectName(matiere.name)}</span>
          <strong className="valeur titre">{ecrireNote(matiere.studentAverage)}</strong>
          <span className="jauge" aria-hidden="true" style={{ "--part": `${remplie * 5}%`, "--classe": `${(matiere.classAverage?.value ?? 0) * 5}%` } as CSSProperties}>
            {compte(matiere.classAverage) && <i />}
          </span>
          {compte(matiere.classAverage) && <span className="classe">Classe : {ecrireNote(matiere.classAverage)}</span>}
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
  );
}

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
  const vide = !notes || toutesLesNotes(notes).length === 0;

  return (
    <main id="contenu" tabIndex={-1}>
      <Entete
        avant={periodes.length > 1 ? (
          <label className="periode">
            <span className="cache">Période</span>
            <select value={periode?.id} onChange={evenement => setChoix(evenement.target.value)}>
              {periodes.map(autre => <option key={autre.id} value={autre.id}>{autre.name}</option>)}
            </select>
          </label>
        ) : <p className="salut">Notes</p>}
        actions={<Fraicheur />}
        titre={vide ? undefined : (
          <h1 className="titre generale"><Rouleau>{ecrireMoyenne(generale)}</Rouleau> <small>de moyenne générale</small></h1>
        )}
        lignes={["Notes"]}
        max={76}
        niveau={vide ? .06 : generale / 20}
        humeur={vide ? "dort" : humeurPour(generale)}
      >
        {!vide && (
          <p>
            {compte(notes.classAverage) && <>La classe est à <strong>{ecrireNote(notes.classAverage)}</strong>. </>}
            {!officielle && "Ton établissement ne la publie pas : c’est Sèchepas qui la calcule."}
          </p>
        )}
      </Entete>
      <Contenu className="notes">
        {vide ? (
          <Vide humeur={!notes && periode && enLigne ? "surpris" : "dort"} titre={!notes && periode && enLigne ? "Je demande à PRONOTE…" : "Aucune note ici"}>
            {!enLigne && !notes ? "Sans réseau, seules les périodes déjà vues s’affichent." : "Le calme avant les contrôles."}
          </Vide>
        ) : (
          <>
            {points.length > 1 && (
              <section className="carte moyennes">
                <h2>Ta moyenne, note après note</h2>
                <Courbe key={periode.id} points={points} nom="Moyenne générale" />
              </section>
            )}
            <Simulateur key={`simu-${periode.id}`} notes={notes} />
            <section className="matieres">
              <h2>Par matière</h2>
              <ul>{matieres.map((matiere, i) => <LigneMatiere key={matiere.id} matiere={matiere} i={i} />)}</ul>
            </section>
          </>
        )}
      </Contenu>
    </main>
  );
}
