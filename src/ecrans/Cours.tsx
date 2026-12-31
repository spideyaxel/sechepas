import { useEffect, useState } from "react";

import { ajouterJours, cleJour, debutDuJour, dire, joursEntre, lundiDe } from "@/utils/dates";

import { Page, Vide } from "../composants/commun";
import { Grille } from "../composants/Cours";
import { useEnLigne, useMaintenant } from "../crochets";
import { chargerSemaine, useEtat } from "../etat";
import { Icone } from "../icones";

type Vue = "jour" | "semaine";

/** Le week-end, on regarde déjà lundi. */
const jourDeDepart = (maintenant: Date) => {
  const jour = debutDuJour(maintenant);
  return jour.getDay() === 6 ? ajouterJours(jour, 2) : jour.getDay() === 0 ? ajouterJours(jour, 1) : jour;
};

export function Cours() {
  const maintenant = useMaintenant();
  const enLigne = useEnLigne();
  const [vue, setVue] = useState<Vue>(() => (localStorage.getItem("vue") === "semaine" || (!localStorage.getItem("vue") && innerWidth >= 900) ? "semaine" : "jour"));
  const [jour, setJour] = useState(() => jourDeDepart(new Date()));
  const { donnees: { semaines }, semainesEnCours } = useEtat();

  const lundi = lundiDe(jour);
  const cle = cleJour(lundi);
  const cours = semaines[cle];
  const samedi = cours?.some(c => c.from.getDay() === 6) || jour.getDay() === 6;
  const jours = Array.from({ length: samedi ? 6 : 5 }, (_, i) => ajouterJours(lundi, i));
  const affiches = vue === "jour" ? [jour] : jours;
  const visibles = (cours ?? []).filter(c => affiches.some(autre => joursEntre(autre, c.from) === 0));

  useEffect(() => { void chargerSemaine(lundiDe(jour)); }, [cle, enLigne]);

  const choisirVue = (nouvelle: Vue) => {
    localStorage.setItem("vue", nouvelle);
    setVue(nouvelle);
  };

  return (
    <Page titre="Cours">
      <div className="outils">
        <div className="bascule" role="group" aria-label="Affichage">
          <button type="button" aria-pressed={vue === "jour"} onClick={() => choisirVue("jour")}>Jour</button>
          <button type="button" aria-pressed={vue === "semaine"} onClick={() => choisirVue("semaine")}>Semaine</button>
        </div>
        <div className="semaine-nav">
          <button type="button" className="rond" onClick={() => setJour(ajouterJours(jour, -7))} aria-label="Semaine précédente"><Icone nom="gauche" /></button>
          <span aria-live="polite">Semaine du {dire(lundi, "jourMois")}</span>
          <button type="button" className="rond" onClick={() => setJour(ajouterJours(jour, 7))} aria-label="Semaine suivante"><Icone nom="droite" /></button>
        </div>
        {cle !== cleJour(lundiDe(jourDeDepart(maintenant))) && (
          <button type="button" className="bouton discret" onClick={() => setJour(jourDeDepart(maintenant))}>Revenir à maintenant</button>
        )}
      </div>
      {vue === "jour" && (
        <div className="jours" role="group" aria-label="Jour">
          {jours.map(autre => (
            <button type="button" key={cleJour(autre)} aria-pressed={joursEntre(autre, jour) === 0} onClick={() => setJour(autre)}
              className={joursEntre(autre, maintenant) === 0 ? "aujourdhui" : undefined}
              aria-label={dire(autre, "long")}>
              <span>{dire(autre, "semaineCourt").replace(".", "")}</span><strong>{autre.getDate()}</strong>
            </button>
          ))}
        </div>
      )}
      {!cours
        ? <Vide titre={semainesEnCours.includes(cle) ? "Je demande à PRONOTE…" : enLigne ? "Semaine pas encore chargée" : "Semaine jamais ouverte"}>
          {!enLigne && "Sans réseau, seules les semaines déjà vues s’affichent."}
        </Vide>
        : visibles.length === 0
          ? <Vide titre={vue === "jour" ? "Pas cours ce jour-là" : "Aucun cours cette semaine"}>Vérifie quand même que c’est voulu.</Vide>
          : <Grille jours={affiches} cours={visibles} maintenant={maintenant} />}
    </Page>
  );
}
