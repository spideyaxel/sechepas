import { Installer } from "../composants/Installer";
import { essayerDemo } from "../etat";
import { aller, lien } from "../routeur";

export function Bienvenue() {
  return (
    <main id="contenu" tabIndex={-1} className="bienvenue">
      <div className="affiche">
        <img src="/icones/logo-sur-bleu.svg" alt="Sèchepas" width={211} height={60} />
        <h1>Sèche pas, t’as <mark className="fluo">contrôle.</mark></h1>
        <p>Tes cours, tes devoirs et tes notes PRONOTE, enfin lisibles. Gratuit, sans pub, sans compte à créer.</p>
        <div className="actions">
          <a className="bouton jaune" {...lien("/connexion")}>Connecter PRONOTE</a>
          <button type="button" className="bouton contour" onClick={() => { aller("/"); void essayerDemo(); }}>Essayer la démo</button>
        </div>
      </div>
      <div className="dessous">
        <Installer />
        <p>
          Appli non officielle, sans lien avec PRONOTE ni Papillon. Rien n’est stocké ailleurs que sur ton appareil.{" "}
          <a {...lien("/a-propos")}>Comment ça marche</a>
        </p>
      </div>
    </main>
  );
}
