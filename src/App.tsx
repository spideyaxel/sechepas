import { type CSSProperties, type FormEvent, lazy, Suspense, useEffect, useRef } from "react";

import { Dialogue } from "./composants/Dialogue";
import { EncreDeLEntete } from "./composants/Entete";
import { Aujourdhui } from "./ecrans/Aujourdhui";
import { Cours } from "./ecrans/Cours";
import { Devoirs } from "./ecrans/Devoirs";
import { Notes } from "./ecrans/Notes";
import { Reglages } from "./ecrans/Reglages";
import { Rideau } from "./encre/Rideau";
import { useEtat } from "./etat";
import { Icone, type NomIcone } from "./icones";
import { lien, useChemin } from "./routeur";

const Vitrine = lazy(() => import("./ecrans/Vitrine"));
const Connexion = lazy(() => import("./ecrans/Connexion"));
const Ordi = lazy(() => import("./ecrans/Ordi"));
const APropos = lazy(() => import("./ecrans/APropos"));

const ONGLETS: { chemin: string; nom: string; icone: NomIcone; Ecran: () => React.JSX.Element }[] = [
  { chemin: "/", nom: "Accueil", icone: "accueil", Ecran: Aujourdhui },
  { chemin: "/cours", nom: "Cours", icone: "cours", Ecran: Cours },
  { chemin: "/devoirs", nom: "Devoirs", icone: "devoirs", Ecran: Devoirs },
  { chemin: "/notes", nom: "Notes", icone: "notes", Ecran: Notes },
  { chemin: "/reglages", nom: "Réglages", icone: "reglages", Ecran: Reglages },
];

/**
 * Deux rangées d'onglets l'une sur l'autre : la vraie, et sa copie en jaune,
 * découpée en forme de goutte. La goutte file d'un onglet à l'autre, un bord
 * plus vite que l'autre, et les icônes changent de couleur pile à son passage.
 */
function Navigation({ chemin }: { chemin: string }) {
  const place = Math.max(0, ONGLETS.findIndex(onglet => onglet.chemin === chemin));
  const avant = useRef(place);
  const sens = place >= avant.current ? "avance" : "recule";
  useEffect(() => { avant.current = place; }, [place]);

  const contenu = ONGLETS.map(onglet => <Icone key={onglet.chemin} nom={onglet.icone} />);
  return (
    <nav aria-label="Principale" className={sens} style={{ "--place": place } as CSSProperties}>
      <a className="marque" {...lien("/")} aria-label="Sèchepas, accueil"><img src="/icones/logo-sur-bleu.svg" alt="" width={150} height={39} /></a>
      <div className="onglets">
        {ONGLETS.map((onglet, i) => (
          <a key={onglet.chemin} {...lien(onglet.chemin)} aria-current={chemin === onglet.chemin ? "page" : undefined}>{contenu[i]}<span>{onglet.nom}</span></a>
        ))}
        <div className="goutte-onglet" aria-hidden="true">
          {ONGLETS.map((onglet, i) => <span key={onglet.chemin} className="faux-onglet">{contenu[i]}<span>{onglet.nom}</span></span>)}
        </div>
      </div>
    </nav>
  );
}

/** Code PIN de sécurité du compte, demandé par la double authentification de PRONOTE. */
function PinDeSecurite() {
  const demande = useEtat(etat => etat.pinDemande);
  if (!demande) return null;
  const envoyer = (evenement: FormEvent<HTMLFormElement>) => {
    evenement.preventDefault();
    demande.repondre(String(new FormData(evenement.currentTarget).get("pin")));
  };
  return (
    <Dialogue titre="PRONOTE veut ton code PIN" fermer={demande.annuler}>
      <form className="formulaire" onSubmit={envoyer}>
        <p>Ton compte est protégé par une double authentification. C’est le code PIN de ton compte, pas celui du QR code.</p>
        {demande.dejaRefuse && <p className="erreur" role="alert">Code refusé, réessaie.</p>}
        <label>Code PIN de sécurité
          <input name="pin" className="pin" type="password" required inputMode="numeric" pattern="[0-9]{4,}" autoComplete="off" autoFocus />
        </label>
        <div className="actions"><button className="bouton">Valider</button></div>
      </form>
    </Dialogue>
  );
}

export function App() {
  const { pret, profil, message } = useEtat();
  const chemin = useChemin();
  const premier = useRef(true);

  const onglet = ONGLETS.find(autre => autre.chemin === chemin);
  const titre = chemin === "/connexion" ? "Connecter PRONOTE" : chemin === "/a-propos" ? "À propos" : chemin.startsWith("/ordi") ? "Version ordi"
    : profil && onglet && chemin !== "/" ? onglet.nom : null;

  useEffect(() => {
    document.title = titre ? `${titre} – Sèchepas` : "Sèchepas";
    // Au changement d'écran, le lecteur d'écran repart du nouveau contenu.
    if (!premier.current) document.getElementById("contenu")?.focus({ preventScroll: true });
    premier.current = false;
  }, [titre, chemin]);

  // La barre du téléphone prend la couleur du haut de la page.
  const surLEncre = pret && !profil && !titre;
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", surLEncre ? "#2A3CFF" : "#0C1335");
  }, [surLEncre]);

  if (!pret) return null;

  let contenu;
  if (chemin === "/a-propos") contenu = <Suspense><APropos /></Suspense>;
  else if (chemin === "/connexion") contenu = <Suspense><Connexion /></Suspense>;
  else if (chemin.startsWith("/ordi")) contenu = <Suspense><Ordi /></Suspense>;
  else if (!profil) contenu = <Suspense><Vitrine /></Suspense>;
  else {
    const Ecran = onglet?.Ecran ?? Aujourdhui;
    contenu = (
      <div className="cadre">
        <a className="evitement" href="#contenu">Aller au contenu</a>
        <Navigation chemin={chemin} />
        <div className="scene">
          <EncreDeLEntete />
          <Ecran />
        </div>
      </div>
    );
  }

  return (
    <>
      {contenu}
      <PinDeSecurite />
      <p className={message ? "message visible" : "message"} role="status">{message}</p>
      <Rideau />
    </>
  );
}
