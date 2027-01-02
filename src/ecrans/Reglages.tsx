import { useState } from "react";

import { changerApparence, type Encre, ENCRES, type Theme, useApparence } from "../apparence";
import { Contenu } from "../composants/commun";
import { Dialogue } from "../composants/Dialogue";
import { Entete } from "../composants/Entete";
import { Installer } from "../composants/Installer";
import { SectionNotifs } from "../composants/Notifs";
import { eclabousser } from "../encre/eclats";
import { rideau } from "../encre/Rideau";
import { deconnecter, useEtat } from "../etat";
import { aller, lien } from "../routeur";

const THEMES: [Theme, string][] = [["auto", "Auto"], ["clair", "Clair"], ["sombre", "Sombre"]];
const NOMS: Record<Encre, string> = { bleue: "Bleue", violette: "Violette", verte: "Verte", rouge: "Rouge", noire: "Noire" };

export function Reglages() {
  const profil = useEtat(etat => etat.profil)!;
  const { theme, encre, animations } = useApparence();
  const [confirmer, setConfirmer] = useState(false);
  const demo = profil.mode === "demo";

  return (
    <main id="contenu" tabIndex={-1}>
      <Entete avant={<p className="salut">Réglages</p>} lignes={[profil.prenom || "Toi"]} max={84} niveau={.7} humeur="clin">
        <p>{[profil.classe, profil.etablissement].filter(Boolean).join(", ")}</p>
      </Entete>
      <Contenu className="reglages">
        {demo && (
          <section className="carte">
            <h2>Tu es en démo</h2>
            <p>Rien de tout ça n’existe, même pas Mme Lefèvre.</p>
            <a className="bouton" {...lien("/connexion")}>Connecter PRONOTE</a>
          </section>
        )}
        {!demo && <SectionNotifs />}
        <section className="carte">
          <h2 id="titre-theme">Apparence</h2>
          <div className="bascule" role="group" aria-labelledby="titre-theme">
            {THEMES.map(([valeur, nom]) => (
              <button type="button" key={valeur} aria-pressed={theme === valeur} onClick={() => changerApparence({ theme: valeur })}>{nom}</button>
            ))}
          </div>
          <h3 id="titre-encre">Ton encre</h3>
          <div className="encres" role="group" aria-labelledby="titre-encre">
            {ENCRES.map(couleur => (
              <button type="button" key={couleur} data-encre={couleur} aria-pressed={encre === couleur} onClick={evenement => {
                changerApparence({ encre: couleur });
                const { left, top, width, height } = evenement.currentTarget.getBoundingClientRect();
                eclabousser(left + width / 2, top + height / 3);
              }}>
                <span className="flacon" /><span>{NOMS[couleur]}</span>
              </button>
            ))}
          </div>
          <label className="interrupteur">
            <span><strong>Animations</strong><small>Coupe-les si ça te gêne ou si ton téléphone rame.</small></span>
            <input type="checkbox" role="switch" checked={animations} onChange={evenement => changerApparence({ animations: evenement.target.checked })} />
          </label>
        </section>
        <Installer />
        <section className="carte">
          <h2>À propos</h2>
          <p>Sèchepas est libre, non officiel, et basé sur Papillon. <a {...lien("/a-propos")}>Tout savoir</a></p>
          <button type="button" className="bouton discret danger" onClick={() => setConfirmer(true)}>{demo ? "Quitter la démo" : "Se déconnecter"}</button>
        </section>
      </Contenu>
      {confirmer && (
        <Dialogue titre={demo ? "Quitter la démo ?" : "Se déconnecter ?"} fermer={() => setConfirmer(false)}>
          <p>Tout sera effacé de cet appareil : {demo ? "la démo et tes devoirs perso." : "la clé PRONOTE, tes cours, tes notes et tes devoirs perso. Pour revenir, il faudra reconnecter PRONOTE."}</p>
          <div className="actions">
            <button type="button" className="bouton discret" onClick={() => setConfirmer(false)}>Annuler</button>
            <button type="button" className="bouton rouge" onClick={() => { setConfirmer(false); void rideau(async () => { await deconnecter(); aller("/"); }, "clin"); }}>{demo ? "Quitter la démo" : "Se déconnecter"}</button>
          </div>
        </Dialogue>
      )}
    </main>
  );
}
