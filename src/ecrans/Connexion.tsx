import "../styles/scenes.css";
import "../styles/connexion.css";

import { type FormEvent, useEffect, useRef, useState } from "react";

import { type CodeQr, lireCodeQr } from "@/utils/pronote/qrcode";

import { calme } from "../apparence";
import { ChoixEtablissement } from "../composants/ChoixEtablissement";
import { ChoixNavigateur } from "../composants/ChoixNavigateur";
import { rang } from "../composants/commun";
import { EncreDeLEntete, Entete } from "../composants/Entete";
import { Film } from "../composants/Film";
import type { Humeur } from "../composants/Mascotte";
import { type NomScene, Scene, Vignette } from "../composants/Scenes";
import { rideau } from "../encre/Rideau";
import type { Souci } from "../erreurs";
import { connecter, dire } from "../etat";
import { Icone } from "../icones";
import { estApple, estInstallee } from "../installation";
import { creerCode, type Etablissement, pageAvecQr, pageOrdi } from "../logique/etablissements";
import { lireCamera, lireImage } from "../logique/lecteurQr";
import { gesteOrdi, type Navigateur, navigateurActuel, NAVIGATEURS } from "../logique/navigateurs";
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

function BoutonImage({ libelle, recevoir, className = "" }: { libelle: string; recevoir: (fichier: Blob) => void; className?: string }) {
  return (
    <label className={`bouton ${className}`}>
      <Icone nom="image" taille={20} /> {libelle}
      <input type="file" accept="image/*" className="cache" onChange={evenement => {
        const fichier = evenement.target.files?.[0];
        evenement.target.value = "";
        if (fichier) recevoir(fichier);
      }} />
    </label>
  );
}

const Code = ({ children }: { children: string }) => (
  <p className="code-pronote" aria-label={`Ton code : ${[...children].join(" ")}`}>{[...children].map((chiffre, i) => <span key={i} className="titre entre" style={rang(i)}>{chiffre}</span>)}</p>
);

/** Gardé sur l'appareil : le téléphone peut fermer Sèchepas pendant que l'élève est dans PRONOTE. */
interface Depart {
  etablissement: Etablissement | null;
  /** Le code à mettre dans PRONOTE. Choisi ici, donc pas à retaper au retour. */
  code: string;
  /** PRONOTE a été ouvert : au retour, on demande la capture. */
  parti?: boolean;
  /** Sur iPhone, là où ouvrir PRONOTE. */
  navigateur?: Navigateur;
}

/** Ce que l'élève peut voir en arrivant dans PRONOTE, et quoi faire dans chaque cas. */
interface Situation { apple: boolean; code: string; geste: ReturnType<typeof gesteOrdi> }
const VUES: { nom: Exclude<NomScene, "ordi"> | "ordinateur"; vu: string; titre: (apple: boolean) => string; texte: (situation: Situation) => string }[] = [
  {
    nom: "qr", vu: "Un petit QR code vert", titre: () => "Parfait, touche-le",
    texte: ({ code }) => `Trop petit ? Écarte deux doigts pour zoomer. Mets ${code}, puis « Générer le QR Code ». Fais une capture d’écran et reviens ici.`,
  },
  {
    nom: "verte", vu: "Du vert, mais pas de QR code", titre: () => "C’est la version téléphone",
    texte: ({ geste: { menu, ligne } }) => `Elle n’a jamais le QR code. Sur cette page verte, touche ${menu}, puis « ${ligne} ». Ça reste vert, c’est normal : reviens ici et rouvre PRONOTE.`,
  },
  {
    nom: "securise", vu: "« Pas sécurisée », ou rien", titre: apple => apple ? "Change de navigateur" : "L’ENT ne répond pas",
    texte: ({ apple }) => apple
      ? "Certains ENT refusent Safari quand il cache ton adresse IP. Ouvre PRONOTE avec Chrome, Opera ou Firefox, et connecte-toi là-bas."
      : "Coupe ton VPN si tu en as un, puis réessaie. Toujours rien ? Copie le lien et ouvre-le dans un autre navigateur.",
  },
  {
    nom: "ent", vu: "L’accueil de mon ENT", titre: () => "Tu y es presque",
    texte: () => "Tu es connecté. Rouvre PRONOTE d’ici : cette fois, tu arriveras au bon endroit.",
  },
  {
    nom: "ordinateur", vu: "Rien, mais j’ai un ordi", titre: () => "Encore plus simple",
    texte: ({ code }) => `Sur l’ordi, ouvre PRONOTE et clique sur le petit QR code vert, à droite de ton nom. Mets ${code}, puis scanne le grand QR code ici.`,
  },
];

export default function Connexion() {
  const [depart, setDepart] = useState<Depart | null>(null);
  const [direct, setDirect] = useState(false);
  const [vue, setVue] = useState<typeof VUES[number]["nom"] | null>(null);
  const [bloque, setBloque] = useState(false);
  const [qr, setQr] = useState<CodeQr | null>(null);
  const [aSaisir, setASaisir] = useState(false);
  const [camera, setCamera] = useState(false);
  const [souci, setSouci] = useState<Souci | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [film, setFilm] = useState(false);
  const [choixNavigateur, setChoixNavigateur] = useState(false);
  const apple = estApple();
  const solution = useRef<HTMLDivElement>(null);
  useEffect(() => { void solution.current?.scrollIntoView({ behavior: calme() ? "auto" : "smooth", block: "nearest" }); }, [vue]);

  const retenir = (nouveau: Depart) => {
    setDepart(nouveau);
    // Stockage bloqué : le parcours marche quand même tant que la page reste ouverte.
    ecrire("connexion", nouveau).catch(() => {});
  };
  const enHaut = () => scrollTo({ top: 0, behavior: "smooth" });

  /** PRONOTE est ouvert ailleurs : au retour, on demandera la capture. */
  const partir = (navigateur = depart?.navigateur) => {
    setChoixNavigateur(false);
    retenir({ ...depart!, navigateur, parti: true });
    scrollTo(0, 0);
  };
  const attente = useRef<AbortController | null>(null);
  useEffect(() => () => attente.current?.abort(), []);
  /** On ne part que si Sèchepas passe vraiment derrière une autre appli. Sinon, l'élève peut en choisir une autre. */
  const guetter = (navigateur: Navigateur) => {
    attente.current?.abort();
    const { signal } = attente.current = new AbortController();
    document.addEventListener("visibilitychange", () => partir(navigateur), { once: true, signal });
  };
  /**
   * Où envoyer ce navigateur. Sur iPhone, s'il garde la version ordinateur d'un
   * site à l'autre, on la lui fait d'abord demander sur notre page de passage.
   */
  const adresse = (navigateur: Navigateur) =>
    (apple && !gesteOrdi(navigateur).parSite ? pageOrdi : pageAvecQr)(depart!.etablissement!);
  const copier = async (lien: string, navigateur?: Navigateur) => {
    const copie = await navigator.clipboard.writeText(lien).then(() => true, () => false);
    if (copie) partir(navigateur);
    else setChoixNavigateur(false);
    dire(copie ? "Lien copié. Colle-le dans l’adresse de ton navigateur." : "Copie impossible sur ce téléphone.");
  };

  const essayer = async (code: CodeQr, pin: string, etablissement: Etablissement | null) => {
    setEnCours(true);
    setSouci(null);
    const probleme = await connecter(code, pin);
    if (!probleme) {
      // L'établissement et le navigateur serviront à la prochaine reconnexion, le code non.
      retenir({ etablissement, code: creerCode(), navigateur: depart?.navigateur });
      void rideau(() => aller("/"), "joie");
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
  const { etablissement, code, parti } = depart;

  const viseur = camera && <Camera trouver={recevoir} echouer={probleme => { setCamera(false); setSouci(probleme); }} />;
  const boutonCamera = (
    <button type="button" className="bouton" onClick={() => { setSouci(null); setCamera(!camera); }}>
      <Icone nom="camera" taille={20} /> {camera ? "Éteindre la caméra" : "Scanner avec la caméra"}
    </button>
  );
  // L'appli installée sur iPhone ouvre ses liens dans une fenêtre Safari à part. Mieux vaut le navigateur de l'élève.
  const choisi = apple && etablissement ? depart.navigateur : undefined;
  const aChoisir = apple && (choisi || estInstallee());
  const navigateur = choisi ?? (aChoisir ? undefined : navigateurActuel());
  const geste = gesteOrdi(navigateur, apple);
  const dessin = { code, apple, safari: apple && navigateur === "safari", menu: geste.ligne };
  const ouvrir = (libelle: string, className: string) => {
    if (!etablissement) return null;
    if (choisi === "autre") return <button type="button" className={`bouton ${className}`} onClick={() => void copier(adresse("autre"), "autre")}><Icone nom="copier" taille={20} /> Copier le lien de PRONOTE</button>;
    const appli = NAVIGATEURS.find(({ id }) => id === choisi);
    if (appli) return <a className={`bouton ${className}`} href={appli.vers(adresse(appli.id))} onClick={() => guetter(appli.id)}>{libelle} avec {appli.nom}</a>;
    if (aChoisir) return <button type="button" className={`bouton ${className}`} onClick={() => setChoixNavigateur(true)}>{libelle} <Icone nom="lien" taille={20} /></button>;
    return (
      // « origin » : certains ENT refusent une visite qui n'annonce pas d'où elle vient.
      <a className={`bouton ${className}`} href={adresse(navigateurActuel())} target="_blank" rel="noopener" referrerPolicy="origin" onClick={() => setTimeout(partir, 700)}>
        {libelle} <Icone nom="lien" taille={20} />
      </a>
    );
  };
  const changer = choisi && <button type="button" className="bouton discret" onClick={() => setChoixNavigateur(true)}>Changer de navigateur</button>;

  let entete: { etape: string; lignes: string[]; niveau: number; humeur: Humeur; phrase: string; retour?: () => void };
  let contenu;

  if (qr && !aSaisir) {
    entete = { etape: "Étape 3 sur 3", lignes: ["QR code", "bien lu"], niveau: 1, humeur: "joie", phrase: "Je me connecte à PRONOTE…" };
    contenu = <p role="status" className="attente"><span className="tourne" /> Ça prend quelques secondes.</p>;
  } else if (qr) {
    entete = { etape: "Étape 3 sur 3", lignes: ["Et ton", "code ?"], niveau: .9, humeur: "content", phrase: "Les 4 chiffres que tu as mis dans PRONOTE.", retour: () => { setQr(null); setSouci(null); } };
    contenu = (
      <form onSubmit={valider} className="formulaire carte">
        <p>QR code lu. Il est lié à <strong>{new URL(qr.url).host}</strong>.</p>
        <label>Le code à 4 chiffres
          <input name="pin" className="pin" required inputMode="numeric" pattern="[0-9]{4}" minLength={4} maxLength={4} autoComplete="off" autoFocus title="4 chiffres" defaultValue={etablissement ? code : ""} disabled={enCours} />
        </label>
        <div className="actions">
          <button type="button" className="bouton discret" onClick={() => { setQr(null); setSouci(null); }} disabled={enCours}>Changer de QR code</button>
          <button className="bouton" disabled={enCours}>{enCours ? "Connexion…" : "Me connecter"}</button>
        </div>
      </form>
    );
  } else if (direct) {
    entete = { etape: "J’ai déjà un QR code", lignes: ["Montre-moi", "ton QR code"], niveau: .7, humeur: "clin", phrase: "Celui créé dans PRONOTE, il y a moins de 10 minutes.", retour: () => { setDirect(false); setCamera(false); setSouci(null); } };
    contenu = (
      <div className="carte pile">
        {viseur}
        {boutonCamera}
        <BoutonImage className="discret" libelle="Importer une image" recevoir={recevoirImage} />
      </div>
    );
  } else if (!etablissement) {
    entete = { etape: "Étape 1 sur 3", lignes: ["C’est quoi", "ton bahut ?"], niveau: .25, humeur: "content", phrase: "Commence par ta ville, je le retrouve." };
    contenu = (
      <>
        <div className="carte">
          <ChoixEtablissement choisir={choisi => { setSouci(null); retenir({ etablissement: choisi, code: creerCode() }); scrollTo(0, 0); }} />
        </div>
        <button type="button" className="bouton discret" onClick={() => setDirect(true)}><Icone nom="qr" taille={20} /> J’ai déjà un QR code</button>
        <p className="promesse"><Icone nom="cadenas" /> Sèchepas ne te demande jamais ton mot de passe. La clé que PRONOTE lui donne reste sur cet appareil.</p>
      </>
    );
  } else if (!parti) {
    const gestes: { nom: NomScene; titre: string; texte: string; legende: string }[] = [
      apple && navigateur && !geste.parSite
        ? { nom: "ordi", titre: "Passe en version ordi", texte: `Une page bleue s’ouvre d’abord : touche ${geste.menu}, puis « ${geste.ligne} ». Ensuite, connecte-toi comme d’habitude. Sèchepas ne voit pas ton mot de passe.`, legende: `Sur la page bleue, tu touches ${geste.menu}, puis « ${geste.ligne} ». PRONOTE s’ouvre comme sur un ordinateur.` }
        : { nom: "connexion", titre: "Connecte-toi", texte: `${apple && !navigateur ? "Si une page bleue s’ouvre d’abord, suis-la. Puis connecte-toi comme" : "Comme"} d’habitude (ENT, ÉduConnect…). C’est le vrai site : Sèchepas ne voit pas ton mot de passe.`, legende: "Sur la page de ton ENT, tu entres ton identifiant et ton mot de passe, puis tu te connectes." },
      { nom: "qr", titre: "Touche le petit QR code vert", texte: `Tout en haut, à droite de ton nom. ${apple ? "Trop petit ? Écarte deux doigts pour zoomer. " : ""}Mets ton code, puis « Générer le QR Code ».`, legende: "En haut de PRONOTE, à droite de ton nom, tu touches le petit QR code vert. Tu entres ton code, et un grand QR code s’affiche." },
      { nom: "capture", titre: "Fais une capture d’écran", texte: "Avec le grand QR code dessus. Puis reviens ici.", legende: "Tu appuies sur les deux boutons du téléphone en même temps pour prendre une capture d’écran du QR code." },
    ];
    entete = { etape: "Étape 2 sur 3", lignes: ["3 gestes", "dans PRONOTE"], niveau: .55, humeur: "clin", phrase: "Regarde d’abord, puis lance-toi.", retour: () => { setSouci(null); retenir({ ...depart, etablissement: null }); } };
    contenu = (
      <>
        <section className="carte memo">
          <h2>Retiens ce code</h2>
          <Code>{code}</Code>
          <p className="aide">PRONOTE va te le demander. Pour {etablissement.nom}.</p>
        </section>
        <ol className="gestes">
          {gestes.map(({ nom, titre, texte, legende }, i) => (
            <li key={nom} className="carte entre" style={rang(i)}>
              <Scene nom={nom} legende={legende} {...dessin} />
              <h2>{titre}</h2>
              <p>{texte}</p>
            </li>
          ))}
        </ol>
        <div className="actions">
          <button type="button" className="bouton discret" onClick={() => setFilm(true)}><Icone nom="lecture" taille={20} /> Voir la vidéo</button>
          {changer}
          <button type="button" className="bouton discret" onClick={() => partir()}>J’ai déjà ma capture</button>
        </div>
        <div className="appel">{ouvrir("Ouvrir PRONOTE", "jaune large")}</div>
      </>
    );
  } else {
    const choisie = VUES.find(({ nom }) => nom === vue);
    const revoir = () => { setVue(null); setBloque(false); setCamera(false); setSouci(null); retenir({ ...depart, parti: false }); scrollTo(0, 0); };
    entete = { etape: "Étape 3 sur 3", lignes: ["T’as ta", "capture ?"], niveau: .82, humeur: bloque ? "inquiet" : "surpris", phrase: bloque ? "Pas de panique, on va trouver." : "Celle avec le grand QR code.", retour: revoir };
    contenu = (
      <>
        <section className="carte pile">
          <Scene nom="choix" legende="Tu choisis la capture d’écran du QR code dans tes photos." />
          <BoutonImage className="large" libelle="Choisir ma capture" recevoir={recevoirImage} />
          {estInstallee() && !apple && <p className="aide">Encore plus court : dans la capture, appuie sur Partager, puis Sèchepas.</p>}
          {ouvrir("Rouvrir PRONOTE", "discret large")}
          {!bloque && <button type="button" className="bouton discret large" onClick={() => setBloque(true)}>Je suis bloqué</button>}
        </section>
        {bloque && (
          <section className="blocage">
            <h2 id="titre-blocage">Dans PRONOTE, tu vois quoi ?</h2>
            <div className="vues" role="group" aria-labelledby="titre-blocage">
              {VUES.map(({ nom, vu }, i) => (
                <button type="button" key={nom} className="entre" style={rang(i)} aria-pressed={vue === nom} onClick={() => { setVue(nom); setCamera(false); }}>
                  {nom === "ordinateur" ? <span className="vignette ordi"><Icone nom="ordi" taille={44} /></span> : <Vignette nom={nom} apple={apple} />}
                  <span>{vu}</span>
                </button>
              ))}
            </div>
            {choisie && (
              <div key={choisie.nom} ref={solution} className="carte pile solution entre" role="status">
                {choisie.nom !== "ordinateur" && <Scene nom={choisie.nom} legende={choisie.texte({ apple, code, geste })} {...dessin} />}
                <h3>{choisie.titre(apple)}</h3>
                <p>{choisie.texte({ apple, code, geste })}</p>
                {choisie.nom === "ordinateur" && <>{viseur}{boutonCamera}</>}
                {choisie.nom === "securise" && apple && (
                  <>
                    <button type="button" className="bouton" onClick={() => setChoixNavigateur(true)}>Choisir un navigateur</button>
                    <p className="aide">Tu n’as que Safari ? Touche le bouton Menu de la page, à gauche de l’adresse, puis « Afficher l’adresse IP ».</p>
                  </>
                )}
                {choisie.nom === "securise" && !apple && <button type="button" className="bouton" onClick={() => void copier(pageAvecQr(etablissement))}><Icone nom="copier" taille={20} /> Copier le lien</button>}
                {["qr", "verte", "ent"].includes(choisie.nom) && <>{ouvrir("Rouvrir PRONOTE", "")}{changer}</>}
                {choisie.nom === "verte" && (
                  <>
                    <p className="aide">Encore vert ? Copie ce lien, puis colle-le dans l’adresse de la page verte, à la place de l’ancien.</p>
                    <button type="button" className="bouton discret" onClick={() => void copier(pageAvecQr(etablissement), navigateur)}><Icone nom="copier" taille={20} /> Copier le lien</button>
                  </>
                )}
              </div>
            )}
          </section>
        )}
        <div className="rappel">
          <p>Ton code : <strong className="titre">{code}</strong></p>
          <button type="button" className="bouton discret" onClick={() => { revoir(); enHaut(); }}>Revoir les 3 gestes</button>
        </div>
      </>
    );
  }

  return (
    <div className="scene connexion">
      <EncreDeLEntete />
      <main id="contenu" tabIndex={-1}>
        <Entete
          avant={<>{entete.retour
            ? <button type="button" className="rond" onClick={entete.retour} aria-label="Revenir en arrière"><Icone nom="gauche" /></button>
            : <a className="rond" {...lien("/")} aria-label="Quitter la connexion"><Icone nom="gauche" /></a>}
          <span className="salut">{entete.etape}</span></>}
          lignes={entete.lignes} max={72} niveau={entete.niveau} humeur={entete.humeur}
        >
          <p>{entete.phrase}</p>
        </Entete>
        <div className="contenu pile">
          {souci && <div className="probleme" role="alert"><p><strong>{souci.titre}.</strong> {souci.aide}</p></div>}
          {contenu}
        </div>
      </main>
      {choixNavigateur && etablissement && <ChoixNavigateur adresse={adresse} choisir={guetter} copier={() => void copier(adresse("autre"), "autre")} fermer={() => setChoixNavigateur(false)} />}
      {film && <Film nom="connexion" titre="La connexion en vidéo" fermer={() => setFilm(false)} />}
    </div>
  );
}
