import { useEffect, useState } from "react";

import { ajouterJours, cleJour, debutDuJour, dire, duree, heure, joursEntre, lundiDe } from "@/utils/dates";

import { Contenu, Fraicheur, Vide } from "../composants/commun";
import { Balayable, Grille } from "../composants/Cours";
import { Entete } from "../composants/Entete";
import { useEnLigne, useMaintenant } from "../crochets";
import { chargerSemaine, useEtat } from "../etat";
import { Icone } from "../icones";
import { bilanDuJour } from "../logique/journee";

type Vue = "jour" | "semaine";

/** Une journée de 9 heures de cours remplit la cuve ; une semaine, 35. */
const PLEIN = { jour: 9 * 60 * 60 * 1000, semaine: 35 * 60 * 60 * 1000 };
const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);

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
  const [sens, setSens] = useState(0);
  const { donnees: { semaines }, semainesEnCours } = useEtat();

  const lundi = lundiDe(jour);
  const cle = cleJour(lundi);
  const cours = semaines[cle];
  const samedi = cours?.some(c => c.from.getDay() === 6) || jour.getDay() === 6;
  const jours = Array.from({ length: samedi ? 6 : 5 }, (_, i) => ajouterJours(lundi, i));
  const affiches = vue === "jour" ? [jour] : jours;
  const visibles = (cours ?? []).filter(c => affiches.some(autre => joursEntre(autre, c.from) === 0));

  const bilans = affiches.map(autre => bilanDuJour(cours ?? [], autre, maintenant));
  const total = bilans.reduce((somme, bilan) => somme + bilan.total, 0);
  const ecart = joursEntre(maintenant, jour);

  useEffect(() => { void chargerSemaine(lundiDe(jour)); }, [cle, enLigne]);

  const montrer = (nouveau: Date) => {
    setSens(Math.sign(joursEntre(jour, nouveau)));
    setJour(nouveau);
  };
  const choisirVue = (nouvelle: Vue) => {
    localStorage.setItem("vue", nouvelle);
    setSens(0);
    setVue(nouvelle);
  };
  /** Le jour d'à côté, en sautant le week-end. */
  const voisin = (pas: 1 | -1) => {
    if (vue === "semaine") return ajouterJours(jour, 7 * pas);
    let autre = ajouterJours(jour, pas);
    while (autre.getDay() === 0 || (autre.getDay() === 6 && !samedi)) autre = ajouterJours(autre, pas);
    return autre;
  };

  return (
    <main id="contenu" tabIndex={-1}>
      <Entete
        avant={<p className="salut">{vue === "semaine" ? "Emploi du temps" : ecart === 0 ? "Aujourd’hui" : ecart === 1 ? "Demain" : ecart === -1 ? "Hier" : "Emploi du temps"}</p>}
        actions={<Fraicheur />}
        lignes={vue === "jour" ? [`${majuscule(dire(jour, "semaine"))} ${jour.getDate()}`] : [`${lundi.getDate()} au ${dire(jours.at(-1)!, "court")}`]}
        max={76}
        niveau={total / PLEIN[vue]}
        humeur={!cours ? "surpris" : total === 0 ? "dort" : total > PLEIN[vue] * .8 ? "inquiet" : "content"}
      >
        <p>{total > 0 ? <><strong>{duree(total)}</strong> de cours{vue === "jour" && <>, de {heure(bilans[0].debut!)} à {heure(bilans[0].fin!)}</>}</> : cours ? "Aucun cours" : "Pas encore chargé"}</p>
      </Entete>
      <Contenu>
        <div className="outils">
          <div className="bascule" role="group" aria-label="Affichage">
            <button type="button" aria-pressed={vue === "jour"} onClick={() => choisirVue("jour")}>Jour</button>
            <button type="button" aria-pressed={vue === "semaine"} onClick={() => choisirVue("semaine")}>Semaine</button>
          </div>
          <div className="semaine-nav">
            <button type="button" className="rond" onClick={() => montrer(ajouterJours(jour, -7))} aria-label="Semaine précédente"><Icone nom="gauche" /></button>
            <span aria-live="polite">Semaine du {dire(lundi, "jourMois")}</span>
            <button type="button" className="rond" onClick={() => montrer(ajouterJours(jour, 7))} aria-label="Semaine suivante"><Icone nom="droite" /></button>
          </div>
          {cle !== cleJour(lundiDe(jourDeDepart(maintenant))) && (
            <button type="button" className="bouton discret" onClick={() => montrer(jourDeDepart(maintenant))}>Revenir à maintenant</button>
          )}
        </div>
        {vue === "jour" && (
          <div className="jours" role="group" aria-label="Jour">
            {jours.map(autre => (
              <button type="button" key={cleJour(autre)} aria-pressed={joursEntre(autre, jour) === 0} onClick={() => montrer(autre)}
                className={joursEntre(autre, maintenant) === 0 ? "aujourdhui" : undefined}
                aria-label={dire(autre, "long")}>
                <span>{dire(autre, "semaineCourt").replace(".", "")}</span><strong className="titre">{autre.getDate()}</strong>
              </button>
            ))}
          </div>
        )}
        <Balayable aller={pas => montrer(voisin(pas))}>
          <div key={`${vue}${cleJour(vue === "jour" ? jour : lundi)}`} className={sens > 0 ? "vient-de-droite" : sens < 0 ? "vient-de-gauche" : undefined}>
            {!cours
              ? <Vide humeur="surpris" titre={semainesEnCours.includes(cle) ? "Je demande à PRONOTE…" : enLigne ? "Semaine pas encore chargée" : "Semaine jamais ouverte"}>
                {!enLigne && "Sans réseau, seules les semaines déjà vues s’affichent."}
              </Vide>
              : visibles.length === 0
                ? <Vide humeur="dort" titre={vue === "jour" ? "Pas cours ce jour-là" : "Aucun cours cette semaine"}>Vérifie quand même que c’est voulu.</Vide>
                : <Grille jours={affiches} cours={visibles} maintenant={maintenant} />}
          </div>
        </Balayable>
      </Contenu>
    </main>
  );
}
