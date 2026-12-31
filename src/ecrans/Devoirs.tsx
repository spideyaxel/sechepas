import { useState } from "react";

import type { Homework } from "@/services/shared/homework";
import { getSubjectName } from "@/utils/subjects/name";

import { Page, Vide } from "../composants/commun";
import { FormulaireDevoir, LigneDevoir } from "../composants/Devoir";
import { useMaintenant } from "../crochets";
import { useEtat } from "../etat";
import { Icone } from "../icones";
import { grouper, parUrgence, TITRES } from "../logique/devoirs";

export function Devoirs() {
  const { donnees, perso } = useEtat();
  const maintenant = useMaintenant();
  const [formulaire, setFormulaire] = useState<{ devoir?: Homework } | null>(null);

  const tous = [...donnees.devoirs, ...perso];
  const groupes = grouper(tous, maintenant);
  const faits = tous.filter(devoir => devoir.isDone).sort(parUrgence).reverse();
  const matieres = [...new Set([...Object.values(donnees.semaines).flat(), ...tous].map(objet => getSubjectName(objet.subject)))].sort((a, b) => a.localeCompare(b, "fr"));
  const ligne = (devoir: Homework) => (
    <LigneDevoir key={devoir.id} devoir={devoir} maintenant={maintenant} modifier={choisi => setFormulaire({ devoir: choisi })} />
  );

  return (
    <Page titre="Devoirs">
      <button type="button" className="bouton ajouter" onClick={() => setFormulaire({})}><Icone nom="plus" taille={20} /> Ajouter un devoir</button>
      {groupes.length === 0 && <Vide titre="Tout est fait">Ou alors tes profs t’ont oublié. Chut.</Vide>}
      {groupes.map(groupe => (
        <section key={groupe.urgence} className="groupe">
          <h2>{TITRES[groupe.urgence]}</h2>
          <ul className="lignes">{groupe.devoirs.map(ligne)}</ul>
        </section>
      ))}
      {faits.length > 0 && (
        <details className="groupe">
          <summary>{faits.length === 1 ? "1 devoir fait" : `${faits.length} devoirs faits`}</summary>
          <ul className="lignes">{faits.map(ligne)}</ul>
        </details>
      )}
      {formulaire && <FormulaireDevoir devoir={formulaire.devoir} matieres={matieres} fermer={() => setFormulaire(null)} />}
    </Page>
  );
}
