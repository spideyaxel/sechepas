import { useMemo } from "react";

import { CourseStatus } from "@/services/shared/timetable";
import { duree, jourRelatif } from "@/utils/dates";
import { getSubjectName } from "@/utils/subjects/name";

import { Contenu, Fraicheur, rang, teinte, Vide } from "../composants/commun";
import { ListeCours } from "../composants/Cours";
import { LigneDevoir } from "../composants/Devoir";
import { Entete } from "../composants/Entete";
import { InvitationNotifs } from "../composants/Notifs";
import type { Humeur } from "../composants/Mascotte";
import { useMaintenant } from "../crochets";
import { useEtat } from "../etat";
import { Icone } from "../icones";
import { parUrgence, urgence } from "../logique/devoirs";
import { bilanDuJour, coursEnCours, journeeAMontrer, phraseDuMoment, prochainCours } from "../logique/journee";
import { compte, dernieresNotes, ecrireNote, periodeAMontrer } from "../logique/notes";
import { lien } from "../routeur";

const H = 60 * 60 * 1000;

export function Aujourdhui() {
  const { donnees, perso, profil, synchro, sortants } = useEtat();
  const maintenant = useMaintenant();
  const cours = useMemo(() => Object.values(donnees.semaines).flat(), [donnees.semaines]);

  const phrase = phraseDuMoment(cours, maintenant);
  const journee = journeeAMontrer(cours, maintenant);
  const quand = journee && jourRelatif(journee.jour, maintenant);
  const aRendre = [...donnees.devoirs, ...perso].filter(devoir => !devoir.isDone || sortants.includes(devoir.id)).sort(parUrgence)
    .filter((devoir, i) => i < 4 || urgence(devoir, maintenant) === "vite");
  const periode = periodeAMontrer(donnees.periodes, donnees.notes, maintenant.getTime());
  const notes = dernieresNotes(periode && donnees.notes[periode.id], 6);
  const cherche = !donnees.maj && cours.length === 0 && synchro;

  const { total, reste } = bilanDuJour(cours, maintenant, maintenant);
  const suivant = coursEnCours(cours, maintenant) ?? prochainCours(cours, maintenant);
  const proche = suivant && suivant.from.getTime() - maintenant.getTime() < 3 * H;
  const humeur: Humeur = cherche ? "surpris" : proche && suivant.status === CourseStatus.EVALUATED ? "inquiet"
    : reste > 0 || proche ? "content" : "dort";

  return (
    <main id="contenu" tabIndex={-1} className="accueil">
      <Entete
        avant={<p className="salut">Salut {profil?.prenom}</p>}
        actions={<><Fraicheur /><a {...lien("/reglages")} className="rond petit-ecran" aria-label="Réglages"><Icone nom="reglages" /></a></>}
        lignes={cherche ? ["Je cherche", "tes cours"] : phrase.lignes}
        niveau={cherche ? .5 : total > 0 ? reste / total : 0}
        humeur={humeur}
      >
        {!cherche && phrase.salle && <p className="ou"><mark className="fluo titre">{/^[a-z]?\s?\d/i.test(phrase.salle) ? "Salle " : ""}{phrase.salle}</mark></p>}
        {!cherche && phrase.precision && <p>{phrase.precision}</p>}
        <p className="niveau">{cherche ? "PRONOTE réfléchit." : reste > 0 ? <>Encore <strong>{duree(reste)}</strong> de cours aujourd’hui</> : total > 0 ? "Plus de cours aujourd’hui" : "Pas cours aujourd’hui"}</p>
      </Entete>
      <Contenu className="colonnes">
        <InvitationNotifs />
        {journee && (
          <section>
            <h2><a {...lien("/cours")}>{quand === "aujourd’hui" ? "Ta journée" : `Ta journée de ${quand}`}<Icone nom="droite" taille={22} /></a></h2>
            <ListeCours cours={journee.cours} maintenant={maintenant} />
          </section>
        )}
        <section>
          <h2><a {...lien("/devoirs")}>À rendre<Icone nom="droite" taille={22} /></a></h2>
          {aRendre.length > 0
            ? <ul className="devoirs">{aRendre.map((devoir, i) => <LigneDevoir key={devoir.id} devoir={devoir} maintenant={maintenant} i={i} />)}</ul>
            : <Vide titre="Rien à rendre" humeur="fier">Personne ne te croira, mais c’est vrai.</Vide>}
        </section>
        <section className="section-notes">
          <h2><a {...lien("/notes")}>Dernières notes<Icone nom="droite" taille={22} /></a></h2>
          {notes.length > 0 ? (
            <ul className="gouttes" tabIndex={0} aria-label="Dernières notes, à faire défiler">
              {notes.map((note, i) => (
                <li key={note.id} className="goutte-note entre" style={{ ...teinte(note.subjectName), ...rang(i) }}>
                  <span className="valeur titre"><strong>{ecrireNote(note.studentScore)}</strong>{compte(note.studentScore) && <small>/{note.outOf?.value ?? 20}</small>}</span>
                  <span className="matiere">{getSubjectName(note.subjectName)}</span>
                  <span className="sujet">{note.description}</span>
                </li>
              ))}
            </ul>
          ) : <Vide titre="Pas encore de note" humeur="content">Le suspense reste entier.</Vide>}
        </section>
      </Contenu>
    </main>
  );
}
