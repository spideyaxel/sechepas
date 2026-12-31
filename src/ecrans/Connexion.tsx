import { type FormEvent, useEffect, useRef, useState } from "react";

import { type CodeQr, lireCodeQr } from "@/utils/pronote/qrcode";

import type { Souci } from "../erreurs";
import { connecter } from "../etat";
import { Icone } from "../icones";
import { lireCamera, lireImage } from "../logique/lecteurQr";
import { aller, lien } from "../routeur";

const RAISONS = {
  "autre": { titre: "Ce n’est pas un QR code PRONOTE", aide: "Il se crée dans PRONOTE, avec le bouton QR code en haut de la page." },
  "pas-eleve": { titre: "Ce QR code n’est pas celui d’un élève", aide: "Sèchepas ne lit que l’espace élève, pas ceux des parents ou des profs." },
} satisfies Record<string, Souci>;

function Camera({ trouver, echouer }: { trouver: (texte: string) => void; echouer: (souci: Souci) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let demontee = false;
    let arreter: (() => void) | undefined;
    lireCamera(video.current!, texte => { if (!demontee) trouver(texte); }).then(
      fonction => { if (demontee) fonction(); else arreter = fonction; },
      (erreur: unknown) => {
        if (demontee) return;
        const refus = erreur instanceof DOMException && erreur.name === "NotAllowedError";
        echouer(refus
          ? { titre: "Caméra refusée", aide: "Autorise-la dans les réglages du navigateur, ou importe une image du QR code." }
          : { titre: "Pas de caméra disponible", aide: "Importe plutôt une image du QR code." });
      }
    );
    return () => {
      demontee = true;
      arreter?.();
    };
  }, []);
  return <div className="viseur-camera"><video ref={video} playsInline muted aria-label="Image de la caméra" /></div>;
}

export default function Connexion() {
  const [qr, setQr] = useState<CodeQr | null>(null);
  const [camera, setCamera] = useState(false);
  const [souci, setSouci] = useState<Souci | null>(null);
  const [enCours, setEnCours] = useState(false);

  const recevoir = (texte: string | null) => {
    setCamera(false);
    if (texte === null) {
      setSouci({ titre: "Aucun QR code trouvé dans l’image", aide: "Recadre-la autour du QR code, ou prends une capture plus nette." });
      return;
    }
    const lecture = lireCodeQr(texte);
    setQr(lecture.ok ? lecture.qr : null);
    setSouci(lecture.ok ? null : RAISONS[lecture.raison]);
  };

  const valider = async (evenement: FormEvent<HTMLFormElement>) => {
    evenement.preventDefault();
    const pin = String(new FormData(evenement.currentTarget).get("pin"));
    setEnCours(true);
    setSouci(null);
    const probleme = await connecter(qr!, pin);
    if (!probleme) {
      aller("/");
      return;
    }
    setSouci(probleme);
    setEnCours(false);
  };

  return (
    <main id="contenu" tabIndex={-1} className="etroit">
      <a className="retour" {...lien("/")}><Icone nom="gauche" taille={20} /> Retour</a>
      <h1>Connecter PRONOTE</h1>

      {souci && <div className="probleme" role="alert"><p><strong>{souci.titre}.</strong> {souci.aide}</p></div>}

      {qr ? (
        <form onSubmit={evenement => void valider(evenement)} className="formulaire">
          <p>QR code lu. Il est lié à <strong>{new URL(qr.url).host}</strong>.</p>
          <label>Le code à 4 chiffres choisi avec le QR code
            <input name="pin" className="pin" required inputMode="numeric" pattern="[0-9]{4}" minLength={4} maxLength={4} autoComplete="off" autoFocus title="4 chiffres" disabled={enCours} />
          </label>
          <div className="actions">
            <button type="button" className="bouton discret" onClick={() => setQr(null)} disabled={enCours}>Changer de QR code</button>
            <button className="bouton" disabled={enCours}>{enCours ? "Connexion…" : "Me connecter"}</button>
          </div>
        </form>
      ) : (
        <>
          {camera && <Camera trouver={recevoir} echouer={probleme => { setCamera(false); setSouci(probleme); }} />}
          <div className="actions empilees">
            <button type="button" className="bouton" onClick={() => { setSouci(null); setCamera(!camera); }}>
              <Icone nom="camera" taille={20} /> {camera ? "Éteindre la caméra" : "Scanner le QR code"}
            </button>
            <label className="bouton discret">
              <Icone nom="image" taille={20} /> Importer une image
              <input type="file" accept="image/*" className="cache" onChange={evenement => {
                const fichier = evenement.target.files?.[0];
                evenement.target.value = "";
                if (fichier) lireImage(fichier).then(recevoir, () => recevoir(null));
              }} />
            </label>
          </div>
          <h2>Où trouver le QR code</h2>
          <ol className="etapes">
            <li>Ouvre ton espace élève PRONOTE dans un navigateur, pas dans l’appli.</li>
            <li>Appuie sur le petit QR code en haut, près de ton nom. Sur téléphone, passe d’abord en version classique.</li>
            <li>Invente un code à 4 chiffres : PRONOTE affiche le QR code.</li>
            <li>Scanne-le ici. Tu n’as qu’un téléphone ? Fais une capture d’écran et importe-la.</li>
          </ol>
          <p className="aide">Sèchepas ne te demande jamais ton mot de passe. La clé que PRONOTE lui donne reste sur cet appareil.</p>
        </>
      )}
    </main>
  );
}
