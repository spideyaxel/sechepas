import { useMemo } from "react";

import { jourRelatif } from "@/utils/dates";
import { getSubjectName } from "@/utils/subjects/name";

import { Fraicheur, Probleme, teinte, Vide } from "../composants/commun";
import { ListeCours } from "../composants/Cours";
import { LigneDevoir } from "../composants/Devoir";
import { useMaintenant } from "../crochets";
import { useEtat } from "../etat";
import { Icone } from "../icones";
import { parUrgence, urgence } from "../logique/devoirs";
import { journeeAMontrer, phraseDuMoment } from "../logique/journee";
import { compte, dernieresNotes, ecrireNote, periodeAMontrer } from "../logique/notes";
import { lien } from "../routeur";

export function Aujourdhui() {
  const { donnees, perso, profil, synchro } = useEtat();
  const maintenant = useMaintenant();
  const cours = useMemo(() => Object.values(donnees.semaines).flat(), [donnees.semaines]);

  const phrase = phraseDuMoment(cours, maintenant);
  const journee = journeeAMontrer(cours, maintenant);
  const quand = journee && jourRelatif(journee.jour, maintenant);
  const aRendre = [...donnees.devoirs, ...perso].filter(devoir => !devoir.isDone).sort(parUrgence)
    .filter((devoir, i) => i < 4 || urgence(devoir, maintenant) === "vite");
  const periode = periodeAMontrer(donnees.periodes, donnees.notes, maintenant.getTime());
  const notes = dernieresNotes(periode && donnees.notes[periode.id], 4);
  const premiereFois = !donnees.maj && cours.length === 0;

  return (
    <main id="contenu" tabIndex={-1} className="accueil">
      <header className="affiche">
        <div className="barre">
          <a {...lien("/reglages")} className="rond" aria-label="Réglages"><Icone nom="reglages" /></a>
          <Fraicheur />
        </div>
        <p className="salut">Salut {profil?.prenom}</p>
        {premiereFois && synchro
          ? <h1>Je vais chercher ton emploi du temps</h1>
          : <h1>{phrase.debut}{phrase.salle ? <>, <mark className="fluo">{/^[a-z]?\s?\d/i.test(phrase.salle) ? "salle " : ""}{phrase.salle}</mark></> : "."}</h1>}
        {phrase.precision && !(premiereFois && synchro) && <p>{phrase.precision}</p>}
      </header>
      <Probleme />
      <div className="colonnes">
        {journee && (
          <section>
            <h2><a {...lien("/cours")}>{quand === "aujourd’hui" ? "Ta journée" : `Ta journée de ${quand}`}<Icone nom="droite" taille={20} /></a></h2>
            <ListeCours cours={journee.cours} maintenant={maintenant} />
          </section>
        )}
        <section>
          <h2><a {...lien("/devoirs")}>À rendre<Icone nom="droite" taille={20} /></a></h2>
          {aRendre.length > 0
            ? <ul className="lignes">{aRendre.map(devoir => <LigneDevoir key={devoir.id} devoir={devoir} maintenant={maintenant} />)}</ul>
            : <Vide titre="Rien à rendre">Personne ne te croira, mais c’est vrai.</Vide>}
        </section>
        <section>
          <h2><a {...lien("/notes")}>Dernières notes<Icone nom="droite" taille={20} /></a></h2>
          {notes.length > 0 ? (
            <ul className="lignes">
              {notes.map(note => (
                <li key={note.id} className="ligne-note" style={teinte(note.subjectName)}>
                  <span className="matiere">{getSubjectName(note.subjectName)}</span>
                  <span className="sujet">{note.description}</span>
                  <span className="valeur"><strong>{ecrireNote(note.studentScore)}</strong>{compte(note.studentScore) && `/${note.outOf?.value ?? 20}`}</span>
                </li>
              ))}
            </ul>
          ) : <Vide titre="Pas encore de note">Le suspense reste entier.</Vide>}
        </section>
      </div>
    </main>
  );
}
