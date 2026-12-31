import { useEffect, useRef, useState } from "react";

import type { Homework } from "@/services/shared/homework";
import { joursEntre } from "@/utils/dates";
import { getSubjectName } from "@/utils/subjects/name";

import { Contenu, Fraicheur, Vide } from "../composants/commun";
import { FormulaireDevoir, LigneDevoir } from "../composants/Devoir";
import { Entete } from "../composants/Entete";
import { useMaintenant } from "../crochets";
import { feter } from "../encre/eclats";
import { useEtat } from "../etat";
import { Icone } from "../icones";
import { grouper, parUrgence, TITRES } from "../logique/devoirs";

export function Devoirs() {
  const { donnees, perso, sortants } = useEtat();
  const maintenant = useMaintenant();
  const [formulaire, setFormulaire] = useState<{ devoir?: Homework } | null>(null);

  const tous = [...donnees.devoirs, ...perso];
  const groupes = grouper(tous, maintenant, sortants);
  const faits = tous.filter(devoir => devoir.isDone && !sortants.includes(devoir.id)).sort(parUrgence).reverse();
  const restants = tous.filter(devoir => !devoir.isDone);
  const presses = restants.filter(devoir => joursEntre(maintenant, devoir.dueDate) <= 1).length;
  const matieres = [...new Set([...Object.values(donnees.semaines).flat(), ...tous].map(objet => getSubjectName(objet.subject)))].sort((a, b) => a.localeCompare(b, "fr"));

  const avant = useRef(restants.length);
  useEffect(() => {
    if (avant.current > 0 && restants.length === 0 && tous.length > 0) feter();
    avant.current = restants.length;
  }, [restants.length]);

  const ligne = (devoir: Homework, i: number) => (
    <LigneDevoir key={devoir.id} devoir={devoir} maintenant={maintenant} modifier={choisi => setFormulaire({ devoir: choisi })} i={i} />
  );

  return (
    <main id="contenu" tabIndex={-1}>
      <Entete
        avant={<p className="salut">Devoirs</p>}
        actions={<Fraicheur />}
        lignes={restants.length === 0 ? ["Tout", "est fait"] : [restants.length === 1 ? "1 devoir" : `${restants.length} devoirs`, "à rendre"]}
        max={76}
        niveau={tous.length > 0 ? restants.length / tous.length : 0}
        humeur={restants.length === 0 ? "fier" : presses > 2 ? "inquiet" : "content"}
      >
        <p>{restants.length === 0 ? "L’encre est vide. Toi, non." : presses > 0 ? <>Dont <strong>{presses}</strong> pour demain au plus tard</> : "Rien d’urgent, profite."}</p>
      </Entete>
      <Contenu>
        <button type="button" className="bouton ajouter" onClick={() => setFormulaire({})}><Icone nom="plus" taille={20} /> Ajouter un devoir</button>
        {groupes.length === 0 && <Vide titre="Plus rien à cocher" humeur="joie">Ou alors tes profs t’ont oublié. Chut.</Vide>}
        {groupes.map(groupe => (
          <section key={groupe.urgence} className="groupe">
            <h2>{TITRES[groupe.urgence]}</h2>
            <ul className="devoirs">{groupe.devoirs.map(ligne)}</ul>
          </section>
        ))}
        {faits.length > 0 && (
          <details className="groupe">
            <summary>{faits.length === 1 ? "1 devoir fait" : `${faits.length} devoirs faits`}</summary>
            <ul className="devoirs">{faits.map(ligne)}</ul>
          </details>
        )}
      </Contenu>
      {formulaire && <FormulaireDevoir devoir={formulaire.devoir} matieres={matieres} fermer={() => setFormulaire(null)} />}
    </main>
  );
}
