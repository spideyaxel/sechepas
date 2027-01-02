import { NAVIGATEURS, type Navigateur } from "../logique/navigateurs";
import { rang } from "./commun";
import { Dialogue } from "./Dialogue";

/**
 * Sur iPhone : dans quel navigateur ouvrir PRONOTE ? La fenêtre reste là tant
 * que rien ne s'est ouvert, pour pouvoir en essayer un autre.
 */
export function ChoixNavigateur({ adresse, choisir, copier, fermer }: {
  adresse: (navigateur: Navigateur) => string; choisir: (navigateur: Navigateur) => void; copier: () => void; fermer: () => void;
}) {
  return (
    <Dialogue titre="Avec quel navigateur ?" fermer={fermer}>
      <p>Prends celui où ton ENT marche d’habitude. Tu y es sûrement déjà connecté.</p>
      <div className="navigateurs">
        {NAVIGATEURS.map(({ id, nom, vers }, i) => (
          <a key={id} className="entre" style={rang(i)} href={vers(adresse(id))} onClick={() => choisir(id)}>
            <span className="titre" aria-hidden="true">{nom[0]}</span> {nom}
          </a>
        ))}
      </div>
      <button type="button" className="bouton discret large" onClick={copier}>Un autre : copier le lien</button>
      <p className="aide">Rien ne s’ouvre ? C’est qu’il n’est pas installé.</p>
    </Dialogue>
  );
}
