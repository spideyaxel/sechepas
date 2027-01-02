import "../styles/scenes.css";
import "../styles/connexion.css";

import { type AnchorHTMLAttributes, type Ref, useEffect, useRef } from "react";

import { EncreDeLEntete, Entete } from "../composants/Entete";
import { Mascotte } from "../composants/Mascotte";
import { Scene } from "../composants/Scenes";
import { depuisPageOrdi, pageAvecQr } from "../logique/etablissements";
import { gesteOrdi, navigateurActuel } from "../logique/navigateurs";

/** On arrive ici par « précédent » : ne pas repartir aussitôt vers PRONOTE. */
const revenu = () => (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "back_forward";

/**
 * La page de passage entre Sèchepas et PRONOTE, à ouvrir dans un navigateur.
 *
 * PRONOTE choisit sa version d'après la signature du navigateur : un téléphone a
 * la verte, sans QR code. En demandant la version ordinateur ici, avant d'entrer,
 * le navigateur se présente comme un ordi jusqu'au bout, ENT compris. La page se
 * recharge alors d'elle-même, le remarque, et file vers PRONOTE.
 */
export default function Ordi() {
  const arrivee = depuisPageOrdi(location.pathname);
  const agent = navigator.userAgent;
  const telephone = /iPhone|iPod|Android/.test(agent);
  const passage = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (telephone || !arrivee?.sur || revenu()) return;
    const depart = setTimeout(() => passage.current?.click(), 1100);
    return () => clearTimeout(depart);
  }, []);

  if (!arrivee) {
    return (
      <main id="contenu" tabIndex={-1} className="passage">
        <Mascotte humeur="inquiet" taille="7em" />
        <h1 className="titre">Il manque ton bahut</h1>
        <p>Retourne dans Sèchepas et touche « Ouvrir PRONOTE ».</p>
      </main>
    );
  }

  const { etablissement, sur } = arrivee;
  // « origin » : certains ENT refusent une visite qui n'annonce pas d'où elle vient.
  const versPronote: AnchorHTMLAttributes<HTMLAnchorElement> & { ref: Ref<HTMLAnchorElement> } = { ref: passage, href: pageAvecQr(etablissement), referrerPolicy: "origin" };

  if (!telephone) {
    // Sur téléphone, cette page s'affiche large et en minuscule : ses tailles suivent l'écran.
    return (
      <main id="contenu" tabIndex={-1} className="passage">
        <Mascotte humeur="joie" taille="7em" />
        <h1 className="titre">C’est bon, on y va</h1>
        <p>{navigator.maxTouchPoints > 1 && "Tout va être petit : écarte deux doigts pour zoomer. "}Le QR code est en haut, à droite de ton nom.</p>
        <a className="bouton jaune" {...versPronote}>{sur ? "Ouvrir PRONOTE" : `Ouvrir ${etablissement.nom}`}</a>
      </main>
    );
  }

  const apple = !agent.includes("Android");
  const navigateur = navigateurActuel();
  const { menu, ligne } = gesteOrdi(navigateur, apple);
  return (
    <div className="scene connexion">
      <EncreDeLEntete />
      <main id="contenu" tabIndex={-1}>
        <Entete avant={<span className="salut">Avant d’ouvrir PRONOTE</span>} lignes={["Passe en", "version ordi"]} max={72} niveau={.55} humeur="clin">
          <p>Sur téléphone, PRONOTE cache le QR code.</p>
        </Entete>
        <div className="contenu pile">
          <section className="carte pile solution">
            <Scene nom="ordi" legende={`Tu touches ${menu}, puis « ${ligne} ». PRONOTE s’ouvre comme sur un ordinateur.`} apple={apple} safari={navigateur === "safari"} menu={ligne} />
            <ol className="etapes">
              <li><span>Touche {menu}.</span></li>
              <li><span>Descends si besoin, puis touche <strong>« {ligne} »</strong>.</span></li>
              <li><span>PRONOTE s’ouvre tout seul. Tout est petit : écarte deux doigts pour zoomer.</span></li>
            </ol>
          </section>
          <p className="aide">Tu ne trouves pas ? <a {...versPronote}>Ouvre {sur ? "PRONOTE" : etablissement.nom} quand même</a>.</p>
        </div>
      </main>
    </div>
  );
}
