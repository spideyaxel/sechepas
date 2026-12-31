import { useState } from "react";

import { Page } from "../composants/commun";
import { Dialogue } from "../composants/Dialogue";
import { Installer } from "../composants/Installer";
import { changerTheme, deconnecter, lireTheme, type Theme, useEtat } from "../etat";
import { aller, lien } from "../routeur";

const THEMES: [Theme, string][] = [["auto", "Comme l’appareil"], ["clair", "Clair"], ["sombre", "Sombre"]];

export function Reglages() {
  const profil = useEtat(etat => etat.profil)!;
  const [theme, setTheme] = useState(lireTheme);
  const [confirmer, setConfirmer] = useState(false);
  const demo = profil.mode === "demo";

  return (
    <Page titre="Réglages" actions={<></>}>
      <div className="reglages">
        <section>
          <h2>{profil.prenom} {profil.nom}</h2>
          <p>{[profil.classe, profil.etablissement].filter(Boolean).join(", ")}</p>
          {demo && <p className="aide">Tu es en démo : rien de tout ça n’existe, même pas Mme Lefèvre.</p>}
          <div className="actions">
            {demo && <a className="bouton" {...lien("/connexion")}>Connecter PRONOTE</a>}
            <button type="button" className="bouton discret danger" onClick={() => setConfirmer(true)}>{demo ? "Quitter la démo" : "Se déconnecter"}</button>
          </div>
        </section>
        <section>
          <h2 id="titre-theme">Apparence</h2>
          <div className="bascule" role="group" aria-labelledby="titre-theme">
            {THEMES.map(([valeur, nom]) => (
              <button type="button" key={valeur} aria-pressed={theme === valeur} onClick={() => { changerTheme(valeur); setTheme(valeur); }}>{nom}</button>
            ))}
          </div>
        </section>
        <Installer />
        <section>
          <h2>À propos</h2>
          <p>Sèchepas est libre, non officiel, et basé sur Papillon. <a {...lien("/a-propos")}>Tout savoir</a></p>
        </section>
      </div>
      {confirmer && (
        <Dialogue titre={demo ? "Quitter la démo ?" : "Se déconnecter ?"} fermer={() => setConfirmer(false)}>
          <p>Tout sera effacé de cet appareil : {demo ? "la démo et tes devoirs perso." : "la clé PRONOTE, tes cours, tes notes et tes devoirs perso. Pour revenir, il faudra reconnecter PRONOTE."}</p>
          <div className="actions">
            <button type="button" className="bouton discret" onClick={() => setConfirmer(false)}>Annuler</button>
            <button type="button" className="bouton rouge" onClick={() => void deconnecter().then(() => aller("/"))}>{demo ? "Quitter la démo" : "Se déconnecter"}</button>
          </div>
        </Dialogue>
      )}
    </Page>
  );
}
