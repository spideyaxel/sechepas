import { useState } from "react";

import { depuisCle, jourRelatif } from "@/utils/dates";
import { HEURES } from "@/notifs/heures";

import { useEtat } from "../etat";
import { Icone } from "../icones";
import { estApple } from "../installation";
import { JAMAIS } from "../logique/nouveautes";
import { dernieresNotes, periodeAMontrer } from "../logique/notes";
import { allumerNotifs, choisirHeures, eteindreNotifs, montrerNotif, useNotifs } from "../notifs";
import { Mascotte } from "./Mascotte";

const Activer = ({ className = "" }: { className?: string }) => {
  const occupe = useNotifs(({ occupe }) => occupe);
  return <button type="button" className={`bouton ${className}`} disabled={occupe} onClick={() => void allumerNotifs()}><Icone nom="cloche" taille={20} /> {occupe ? "Je branche…" : "Activer les notifs"}</button>;
};

/** En démo, rien n'est branché : on en montre une fausse, avec la dernière note inventée. */
function Exemple() {
  const { periodes, notes } = useEtat(({ donnees }) => donnees);
  const occupe = useNotifs(({ occupe }) => occupe);
  const periode = periodeAMontrer(periodes, notes);
  const [note] = dernieresNotes(periode && notes[periode.id], 1);
  return (
    <>
      <p>Une nouvelle note, un nouveau devoir ? Une fois PRONOTE connecté, tu le sauras. En attendant, en voici une fausse.</p>
      {note && <button type="button" className="bouton" disabled={occupe} onClick={() => void montrerNotif(note)}><Icone nom="cloche" taille={20} /> Voir une notif</button>}
    </>
  );
}

/** Dans les réglages : tout ce qui concerne les notifications. */
export function SectionNotifs() {
  const { etat, reglage: { heures, reprise }, occupe, souci } = useNotifs();
  const demo = useEtat(({ profil }) => profil?.mode === "demo");
  const enPause = reprise !== "" && reprise !== JAMAIS && depuisCle(reprise) > new Date();

  return (
    <section className="carte">
      <h2 id="titre-notifs">Notifs</h2>
      {etat === "installer" && <p>Nouvelle note, nouveau devoir : Sèchepas peut te prévenir. Sur iPhone, il faut d’abord la mettre sur ton écran d’accueil, puis revenir ici.</p>}
      {etat === "impossible" && <p>Ton navigateur ne sait pas recevoir de notifs. {estApple() ? "Il faut iOS 16.4 ou plus récent." : "Essaie avec Chrome ou Firefox."}</p>}
      {etat === "refusees" && <p>Les notifs sont bloquées. Pour les remettre : {estApple() ? "Réglages de l’iPhone, Notifications, Sèchepas." : "réglages du téléphone, Applications, Sèchepas, Notifications."}</p>}
      {etat === "eteintes" && demo && <Exemple />}
      {etat === "eteintes" && !demo && (
        <>
          <p>Une nouvelle note, un nouveau devoir ? Ton téléphone va voir PRONOTE et te le dit.</p>
          <Activer />
        </>
      )}
      {etat === "allumees" && (
        <>
          <p>Ton téléphone passe voir PRONOTE vers :</p>
          <div className="bascule" role="group" aria-labelledby="titre-notifs">
            {HEURES.map(heure => {
              const choisie = heures.includes(heure);
              return (
                <button type="button" key={heure} aria-pressed={choisie} disabled={occupe || (choisie && heures.length === 1)}
                  onClick={() => void choisirHeures(HEURES.filter(autre => (autre === heure ? !choisie : heures.includes(autre))))}>{heure} h</button>
              );
            })}
          </div>
          {enPause && <p className="aide">En pause jusqu’à {jourRelatif(depuisCle(reprise), new Date())} : c’est les vacances.</p>}
          <p className="aide">À un quart d’heure près, et le dimanche à 18 h. Même sans rien de neuf, tu reçois une notif : les téléphones l’exigent. Elle est alors muette, avec ton prochain cours.</p>
          <button type="button" className="bouton discret" disabled={occupe} onClick={() => void eteindreNotifs()}>Couper les notifs</button>
        </>
      )}
      {souci && <p className="souci" role="alert">{souci}</p>}
    </section>
  );
}

const CLE = "notifs-plus-tard";
const dejaDit = () => {
  try {
    return localStorage.getItem(CLE) !== null;
  } catch {
    return false;
  }
};

/** Sur l'accueil, une seule fois : proposer les notifications. */
export function InvitationNotifs() {
  const { etat, souci } = useNotifs();
  const connecte = useEtat(({ profil, donnees, souci }) => profil?.mode === "pronote" && donnees.maj !== null && !souci);
  const [cachee, setCachee] = useState(dejaDit);
  if (!connecte || etat !== "eteintes" || cachee) return null;
  return (
    <section className="invitation entre" aria-labelledby="titre-invitation">
      <Mascotte humeur="surpris" taille="5.5rem" />
      <h2 id="titre-invitation">Nouvelle note ?</h2>
      <p>Je te préviens en fin de journée. Pour les devoirs aussi.</p>
      {souci && <p role="alert">{souci}</p>}
      <div className="actions">
        <Activer className="jaune" />
        <button type="button" className="plus-tard" onClick={() => {
          try { localStorage.setItem(CLE, "1"); } catch { /* Stockage bloqué : on redemandera. */ }
          setCachee(true);
        }}>Plus tard</button>
      </div>
    </section>
  );
}
