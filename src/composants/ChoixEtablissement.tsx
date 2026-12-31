import { useEffect, useState } from "react";

import { Icone } from "../icones";
import {
  chercherCommunes, chercherEtablissements, type Commune, depuisAdresse, type Etablissement, filtrer,
} from "../logique/etablissements";

const VISIBLES = 8;

/** La ville, puis l'établissement. */
export function ChoixEtablissement({ choisir }: { choisir: (etablissement: Etablissement) => void }) {
  const [ville, setVille] = useState("");
  const [communes, setCommunes] = useState<Commune[] | null>(null);
  const [commune, setCommune] = useState<Commune | null>(null);
  const [liste, setListe] = useState<Etablissement[] | null>(null);
  const [nom, setNom] = useState("");
  const [panne, setPanne] = useState(false);
  const colle = depuisAdresse(ville);

  useEffect(() => {
    const recherche = ville.trim();
    if (recherche.length < 2 || colle) {
      setCommunes(null);
      return;
    }
    const arret = new AbortController();
    const minuteur = setTimeout(() => {
      chercherCommunes(recherche, arret.signal).then(
        trouvees => { setCommunes(trouvees); setPanne(false); },
        () => { if (!arret.signal.aborted) setPanne(true); }
      );
    }, 250);
    return () => {
      clearTimeout(minuteur);
      arret.abort();
    };
  }, [ville]);

  useEffect(() => {
    if (!commune) return;
    const arret = new AbortController();
    chercherEtablissements(commune, arret.signal).then(
      trouves => { setListe(trouves); setPanne(false); },
      () => {
        if (arret.signal.aborted) return;
        setPanne(true);
        setCommune(null);
      }
    );
    return () => arret.abort();
  }, [commune]);

  const alerte = panne && <p className="aide" role="alert">L’annuaire ne répond pas. Vérifie ton réseau, puis réessaie.</p>;

  if (commune) {
    const trouves = liste && filtrer(liste, nom);
    return (
      <div className="formulaire">
        <p className="choisi"><span>Autour de <strong>{commune.nom}</strong></span>
          <button type="button" className="bouton discret" onClick={() => { setCommune(null); setListe(null); setNom(""); }}>Changer</button>
        </p>
        <label>Ton collège ou ton lycée
          <input type="search" value={nom} onChange={evenement => setNom(evenement.target.value)} autoComplete="off" autoFocus placeholder="Son nom" />
        </label>
        <p className="cache" role="status">{trouves ? `${trouves.length} établissements` : "Recherche en cours"}</p>
        {trouves && trouves.length > 0 && (
          <ul className="choix">
            {trouves.slice(0, VISIBLES).map(etablissement => (
              <li key={etablissement.url}>
                <button type="button" onClick={() => choisir(etablissement)}>
                  <span><strong>{etablissement.nom}</strong> <small>{etablissement.codePostal}</small></span><Icone nom="droite" taille={20} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {trouves && (trouves.length > VISIBLES
          ? <p className="aide">Il y en a {trouves.length - VISIBLES} autres. Tape son nom pour le trouver.</p>
          : <p className="aide">Il n’est pas là ? Reviens en arrière et colle l’adresse de son PRONOTE à la place de la ville.</p>)}
      </div>
    );
  }

  return (
    <div className="formulaire">
      <label>Ta ville ou ton code postal
        <input type="search" value={ville} onChange={evenement => setVille(evenement.target.value)} autoComplete="off" placeholder="Versailles, 78000…" />
      </label>
      {alerte}
      {colle && <button type="button" className="bouton" onClick={() => choisir(colle)}>Utiliser {colle.nom}</button>}
      <p className="cache" role="status">{communes ? `${communes.length} villes` : ""}</p>
      {communes && communes.length > 0 && (
        <ul className="choix">
          {communes.map(trouvee => (
            <li key={`${trouvee.nom}${trouvee.lat}`}>
              <button type="button" onClick={() => setCommune(trouvee)}>
                <span><strong>{trouvee.nom}</strong> <small>{trouvee.codePostal}</small></span><Icone nom="droite" taille={20} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {communes?.length === 0 && ville.trim().length > 1 && !/^\d{1,4}$/.test(ville.trim()) && <p className="aide">Aucune ville à ce nom.</p>}
    </div>
  );
}
