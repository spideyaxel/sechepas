import { Icone } from "../icones";
import { estApple, estInstallee, useInstallation } from "../installation";

/** Propose l'installation, avec la marche à suivre quand le navigateur n'a pas de bouton. */
export function Installer() {
  const installer = useInstallation();
  if (estInstallee()) return null;
  return (
    <section className="installer">
      <h2>Mets-la sur ton écran d’accueil</h2>
      {installer
        ? <button type="button" className="bouton" onClick={() => void installer()}><Icone nom="telephone" taille={20} /> Installer Sèchepas</button>
        : estApple()
          ? <p>Dans Safari : bouton Partager, puis « Sur l’écran d’accueil ».</p>
          : <p>Ouvre le menu de ton navigateur, puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p>}
    </section>
  );
}
