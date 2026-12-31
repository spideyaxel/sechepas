import { type FormEvent, lazy, Suspense, useEffect, useRef } from "react";

import { Dialogue } from "./composants/Dialogue";
import { APropos } from "./ecrans/APropos";
import { Aujourdhui } from "./ecrans/Aujourdhui";
import { Bienvenue } from "./ecrans/Bienvenue";
import { Cours } from "./ecrans/Cours";
import { Devoirs } from "./ecrans/Devoirs";
import { Notes } from "./ecrans/Notes";
import { Reglages } from "./ecrans/Reglages";
import { useEtat } from "./etat";
import { Icone, type NomIcone } from "./icones";
import { lien, useChemin } from "./routeur";

const Connexion = lazy(() => import("./ecrans/Connexion"));

const ONGLETS: { chemin: string; nom: string; icone: NomIcone; Ecran: () => React.JSX.Element }[] = [
  { chemin: "/", nom: "Accueil", icone: "accueil", Ecran: Aujourdhui },
  { chemin: "/cours", nom: "Cours", icone: "cours", Ecran: Cours },
  { chemin: "/devoirs", nom: "Devoirs", icone: "devoirs", Ecran: Devoirs },
  { chemin: "/notes", nom: "Notes", icone: "notes", Ecran: Notes },
];

function Navigation({ chemin }: { chemin: string }) {
  return (
    <nav aria-label="Principale">
      <img className="logo clair" src="/icones/logo.svg" alt="" width={148} height={42} />
      <img className="logo sombre" src="/icones/logo-sur-bleu.svg" alt="" width={148} height={42} />
      {ONGLETS.map(onglet => (
        <a key={onglet.chemin} {...lien(onglet.chemin)} aria-current={chemin === onglet.chemin ? "page" : undefined}>
          <span className="pastille"><Icone nom={onglet.icone} /></span>{onglet.nom}
        </a>
      ))}
      <a {...lien("/reglages")} className="grand-ecran" aria-current={chemin === "/reglages" ? "page" : undefined}>
        <span className="pastille"><Icone nom="reglages" /></span>Réglages
      </a>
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
  const titre = chemin === "/connexion" ? "Connecter PRONOTE" : chemin === "/a-propos" ? "À propos"
    : profil && chemin === "/reglages" ? "Réglages" : profil && onglet && chemin !== "/" ? onglet.nom : null;

  useEffect(() => {
    document.title = titre ? `${titre} – Sèchepas` : "Sèchepas";
    // Au changement d'écran, le lecteur d'écran repart du nouveau contenu.
    if (!premier.current) document.getElementById("contenu")?.focus({ preventScroll: true });
    premier.current = false;
  }, [titre, chemin]);

  if (!pret) return null;

  let contenu;
  if (chemin === "/a-propos") contenu = <APropos />;
  else if (chemin === "/connexion") contenu = <Suspense><Connexion /></Suspense>;
  else if (!profil) contenu = <Bienvenue />;
  else {
    const Ecran = chemin === "/reglages" ? Reglages : onglet?.Ecran ?? Aujourdhui;
    contenu = (
      <div className="cadre">
        <a className="evitement" href="#contenu">Aller au contenu</a>
        <Navigation chemin={chemin} />
        <Ecran />
      </div>
    );
  }

  return (
    <>
      {contenu}
      <PinDeSecurite />
      <p className={message ? "message visible" : "message"} role="status">{message}</p>
    </>
  );
}
