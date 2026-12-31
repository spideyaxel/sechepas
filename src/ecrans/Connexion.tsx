import { type FormEvent, useEffect, useRef, useState } from "react";

import { type CodeQr, lireCodeQr } from "@/utils/pronote/qrcode";

import { ChoixEtablissement } from "../composants/ChoixEtablissement";
import type { Souci } from "../erreurs";
import { connecter, dire } from "../etat";
import { Icone } from "../icones";
import { estApple, estInstallee } from "../installation";
import { creerCode, type Etablissement, pageAvecQr, trouverEnt } from "../logique/etablissements";
import { lireCamera, lireImage } from "../logique/lecteurQr";
import { prendrePartage } from "../logique/partage";
import { aller, lien } from "../routeur";
import { ecrire, lire } from "../stockage";

const RAISONS = {
  "autre": { titre: "Ce n’est pas un QR code PRONOTE", aide: "Il se crée dans PRONOTE, avec le petit QR code vert à droite de ton nom." },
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

/** Où est le bouton QR code dans PRONOTE, redessiné. */
function Repere() {
  return (
    <svg className="repere-qr" viewBox="0 0 320 64" role="img" aria-label="En haut de PRONOTE : ton nom, puis le petit QR code vert, puis le bouton pour quitter.">
      <rect width="320" height="64" rx="12" className="papier" />
      <text x="16" y="38">Espace Élèves - TOI (3A)</text>
      <circle cx="233" cy="32" r="24" className="cible" />
      <g transform="translate(220 19) scale(1.08)"><path className="vert" d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM13 14h3v3M20 13v4M13 20h3M19 20h2" /></g>
      <path className="gris" d="M283 24a11 11 0 1 0 12 0M289 19v13" />
    </svg>
  );
}

function BoutonImage({ libelle, recevoir, principal }: { libelle: string; recevoir: (fichier: Blob) => void; principal?: boolean }) {
  return (
    <label className={principal ? "bouton" : "bouton discret"}>
      <Icone nom="image" taille={20} /> {libelle}
      <input type="file" accept="image/*" className="cache" onChange={evenement => {
        const fichier = evenement.target.files?.[0];
        evenement.target.value = "";
        if (fichier) recevoir(fichier);
      }} />
    </label>
  );
}

/** Gardé sur l'appareil : le téléphone peut fermer Sèchepas pendant que l'élève est dans PRONOTE. */
interface Depart {
  etablissement: Etablissement | null;
  /** Le code à mettre dans PRONOTE. Choisi ici, donc pas à retaper au retour. */
  code: string;
}

export default function Connexion() {
  const [depart, setDepart] = useState<Depart | null>(null);
  const [direct, setDirect] = useState(false);
  const [qr, setQr] = useState<CodeQr | null>(null);
  const [aSaisir, setASaisir] = useState(false);
  const [camera, setCamera] = useState(false);
  const [souci, setSouci] = useState<Souci | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [ent, setEnt] = useState<string | null>(null);

  const adresse = depart?.etablissement?.url;
  useEffect(() => {
    setEnt(null);
    if (!adresse) return;
    let abandon = false;
    // Sans réponse, le bouton mène à PRONOTE, qui renvoie lui-même vers l'ENT.
    trouverEnt(depart!.etablissement!).then(trouve => { if (!abandon) setEnt(trouve); }, () => {});
    return () => { abandon = true; };
  }, [adresse]);

  const copierLien = async () => {
    const copie = await navigator.clipboard.writeText(pageAvecQr(depart!.etablissement!)).then(() => true, () => false);
    dire(copie ? "Lien copié." : "Copie impossible. Reste appuyé sur le bouton bleu pour copier son lien.");
  };

  const retenir = (nouveau: Depart) => {
    setDepart(nouveau);
    // Stockage bloqué : le parcours marche quand même tant que la page reste ouverte.
    ecrire("connexion", nouveau).catch(() => {});
  };

  const essayer = async (code: CodeQr, pin: string, etablissement: Etablissement | null) => {
    setEnCours(true);
    setSouci(null);
    const probleme = await connecter(code, pin);
    if (!probleme) {
      // L'établissement servira à la prochaine reconnexion, le code non.
      retenir({ etablissement, code: creerCode() });
      aller("/");
      return;
    }
    setSouci(probleme);
    setEnCours(false);
    setASaisir(true);
  };

  const recevoir = (texte: string | null, { etablissement, code } = depart!) => {
    setCamera(false);
    if (texte === null) {
      setSouci({ titre: "Aucun QR code trouvé dans l’image", aide: "Recadre-la autour du QR code, ou prends une capture plus nette." });
      return;
    }
    const lecture = lireCodeQr(texte);
    setQr(lecture.ok ? lecture.qr : null);
    setSouci(lecture.ok ? null : RAISONS[lecture.raison]);
    setASaisir(!etablissement);
    if (lecture.ok && etablissement) void essayer(lecture.qr, code, etablissement);
  };
  const recevoirImage = (image: Blob, pour = depart!) => void lireImage(image).then(texte => recevoir(texte, pour), () => recevoir(null, pour));

  useEffect(() => {
    void (async () => {
      const retenu = await lire<Depart>("connexion").catch(() => undefined) ?? { etablissement: null, code: creerCode() };
      retenir(retenu);
      if (!location.search.includes("partage")) return;
      history.replaceState(null, "", "/connexion");
      const image = await prendrePartage().catch(() => null);
      if (image) recevoirImage(image, retenu);
    })();
  }, []);

  const valider = (evenement: FormEvent<HTMLFormElement>) => {
    evenement.preventDefault();
    void essayer(qr!, String(new FormData(evenement.currentTarget).get("pin")), depart!.etablissement);
  };

  if (!depart) return null;
  const { etablissement, code } = depart;

  const viseur = camera && <Camera trouver={recevoir} echouer={probleme => { setCamera(false); setSouci(probleme); }} />;
  const boutonCamera = (
    <button type="button" className="bouton discret" onClick={() => { setSouci(null); setCamera(!camera); }}>
      <Icone nom="camera" taille={20} /> {camera ? "Éteindre la caméra" : "Scanner avec la caméra"}
    </button>
  );

  let contenu;
  if (qr && !aSaisir) {
    contenu = <p role="status">QR code lu. Connexion à PRONOTE…</p>;
  } else if (qr) {
    contenu = (
      <form onSubmit={valider} className="formulaire">
        <p>QR code lu. Il est lié à <strong>{new URL(qr.url).host}</strong>.</p>
        <label>Le code à 4 chiffres mis dans PRONOTE
          <input name="pin" className="pin" required inputMode="numeric" pattern="[0-9]{4}" minLength={4} maxLength={4} autoComplete="off" autoFocus title="4 chiffres" defaultValue={etablissement ? code : ""} disabled={enCours} />
        </label>
        <div className="actions">
          <button type="button" className="bouton discret" onClick={() => { setQr(null); setSouci(null); }} disabled={enCours}>Changer de QR code</button>
          <button className="bouton" disabled={enCours}>{enCours ? "Connexion…" : "Me connecter"}</button>
        </div>
      </form>
    );
  } else if (etablissement) {
    contenu = (
      <>
        <p className="choisi"><strong>{etablissement.nom}</strong>
          <button type="button" className="bouton discret" onClick={() => { setSouci(null); retenir({ ...depart, etablissement: null }); }}>Changer</button>
        </p>
        <ol className="etapes">
          <li><div>
            <h2>Connecte-toi{ent && " à ton ENT"}</h2>
            <p>C’est le vrai site : Sèchepas ne voit pas ton mot de passe.</p>
            <a className="bouton" href={ent ?? pageAvecQr(etablissement)} target="_blank" rel="noopener noreferrer">{ent ? `Ouvrir ${new URL(ent).host}` : "Me connecter"} <Icone nom="lien" taille={20} /></a>
            <p>Dès que tu vois ton accueil, <strong>reviens ici</strong>. Déjà connecté ? Passe à la suite.</p>
          </div></li>
          <li><div>
            <h2>Affiche ton QR code</h2>
            <p>Retiens ce code, PRONOTE va te le demander :</p>
            <p className="code-pronote"><mark className="fluo">{code}</mark></p>
            <a className="bouton" href={pageAvecQr(etablissement)} target="_blank" rel="noopener noreferrer">Ouvrir la page du QR code <Icone nom="lien" taille={20} /></a>
            <Repere />
            <p>Touche le petit QR code vert, tout en haut, à droite de ton nom. Zoome si c’est petit. Mets <strong>{code}</strong>, puis « Générer le QR Code ».</p>
            <details>
              <summary>Ça ne marche pas</summary>
              <h3>« Cette connexion n’est pas sécurisée », ou rien ne s’ouvre</h3>
              <p>N’appuie pas sur Continuer. Ouvre {ent ? <strong>{new URL(ent).host}</strong> : "ton ENT"} dans {estApple() ? "Safari" : "ton navigateur"}. S’il ne s’ouvre pas non plus, c’est lui qui a un problème : réessaie plus tard.</p>
              <h3>Le haut de la page est tout vert</h3>
              <p>C’est la version téléphone, elle n’a pas de QR code. Reviens ici et rappuie sur « Ouvrir la page du QR code ».</p>
              <h3>Toujours pareil</h3>
              <p>Connecte-toi à l’ENT dans {estApple() ? "Safari" : "ton navigateur"}, puis colle ce lien dans la barre d’adresse.</p>
              <button type="button" className="bouton discret" onClick={() => void copierLien()}>Copier le lien</button>
              {estApple() && <p>Encore la page verte ? Dans Réglages, Apps, Safari, active « Version pour ordinateur » pour tous les sites, puis rouvre le lien. Tu pourras la couper après.</p>}
            </details>
          </div></li>
          <li><div>
            <h2>Fais une capture d’écran</h2>
            <p>Puis reviens ici et choisis-la. Sèchepas fait le reste.</p>
            <BoutonImage principal libelle="Choisir ma capture" recevoir={recevoirImage} />
            {estInstallee() && !estApple() && <p className="aide">Encore plus court : dans la capture, appuie sur Partager, puis Sèchepas.</p>}
          </div></li>
        </ol>
        <details open={camera}>
          <summary>Le QR code est sur un autre écran</summary>
          {viseur}
          <div className="actions">{boutonCamera}</div>
        </details>
      </>
    );
  } else if (direct) {
    contenu = (
      <>
        {viseur}
        <div className="actions empilees">{boutonCamera}<BoutonImage libelle="Importer une image" recevoir={recevoirImage} /></div>
        <p className="suite"><button type="button" className="bouton discret" onClick={() => { setDirect(false); setCamera(false); setSouci(null); }}>Je n’ai pas de QR code</button></p>
      </>
    );
  } else {
    contenu = (
      <>
        <ChoixEtablissement choisir={choisi => { setSouci(null); retenir({ etablissement: choisi, code: creerCode() }); scrollTo(0, 0); }} />
        <p className="suite"><button type="button" className="bouton discret" onClick={() => setDirect(true)}><Icone nom="qr" taille={20} /> J’ai déjà un QR code</button></p>
        <p className="aide">Sèchepas ne te demande jamais ton mot de passe. La clé que PRONOTE lui donne reste sur cet appareil.</p>
      </>
    );
  }

  return (
    <main id="contenu" tabIndex={-1} className="etroit">
      <a className="retour" {...lien("/")}><Icone nom="gauche" taille={20} /> Retour</a>
      <h1>Connecter PRONOTE</h1>
      {souci && <div className="probleme" role="alert"><p><strong>{souci.titre}.</strong> {souci.aide}</p></div>}
      {contenu}
    </main>
  );
}
