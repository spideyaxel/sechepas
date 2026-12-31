import "../styles/scenes.css";
import "../styles/vitrine.css";

import { type CSSProperties, type PointerEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { generateMockGrades, generateMockPeriods, generateMockTimetable } from "@/services/mock/data";
import type { Homework } from "@/services/shared/homework";
import { ajouterJours, debutDuJour, duree, heure, lundiDe } from "@/utils/dates";

import { calme, couleursDeLEncre } from "../apparence";
import { rang } from "../composants/commun";
import { LigneDevoir } from "../composants/Devoir";
import { EncreDeLEntete, Entete } from "../composants/Entete";
import { Etire } from "../composants/Etire";
import { Film, FILMS_PRETS, type NomFilm } from "../composants/Film";
import { Installer } from "../composants/Installer";
import { type Humeur, Mascotte } from "../composants/Mascotte";
import { type NomScene, Scene } from "../composants/Scenes";
import { Simulateur } from "../composants/Simulateur";
import { type Bassin, creerBassin } from "../encre/bassin";
import { feter } from "../encre/eclats";
import { rideau } from "../encre/Rideau";
import { dire, essayerDemo, faireSortir, useEtat } from "../etat";
import { Icone } from "../icones";
import a2 from "../images/lettres/a2.webp";
import c from "../images/lettres/c.webp";
import e from "../images/lettres/e.webp";
import h from "../images/lettres/h.webp";
import p2 from "../images/lettres/p2.webp";
import s from "../images/lettres/s.webp";
import s2 from "../images/lettres/s2.webp";
import { estApple } from "../installation";
import { bilanDuJour, phraseDuMoment } from "../logique/journee";
import { aller, lien } from "../routeur";

const CODE = "https://github.com/spideyaxel/sechepas";

const ouvrirDemo = () => rideau(async () => { aller("/"); await essayerDemo(); }, "joie");
const versConnexion = lien("/connexion");
const connecter = {
  ...versConnexion,
  onClick: (evenement: Parameters<typeof versConnexion.onClick>[0]) => {
    if (evenement.metaKey || evenement.ctrlKey || evenement.shiftKey || evenement.button !== 0) return;
    evenement.preventDefault();
    void rideau(() => aller("/connexion"), "clin");
  },
};

// ------------------------------------------------------------------ Le titre

/** Les lettres posées sur l'encre, sur une planche de 1080 de large (voir `dessins`). */
const PLANCHE = { largeur: 1080, haut: -150, bas: 640 };
const LETTRES: { image: string; x: number; y: number; l: number; h: number; cx: number; cy: number }[] = [
  { image: s, x: -60, y: -9.7, l: 322, h: 351, cx: 101, cy: 151 },
  { image: e, x: 158.7, y: -10.2, l: 326, h: 352, cx: 322, cy: 151 },
  { image: c, x: 380, y: -9.8, l: 316, h: 351, cx: 538, cy: 151 },
  { image: h, x: 596.3, y: -71.7, l: 315, h: 411, cx: 754, cy: 119 },
  { image: e, x: 813.3, y: -10.2, l: 326, h: 352, cx: 977, cy: 151 },
  { image: p2, x: -60, y: 231.4, l: 454, h: 435, cx: 167, cy: 434 },
  { image: a2, x: 309.2, y: 231.1, l: 450, h: 360, cx: 535, cy: 396 },
  { image: s2, x: 690.9, y: 230.9, l: 449, h: 358, cx: 915, cy: 395 },
];
const ACCENT = { x: 334, y: -18, cote: 232 };
const enX = (x: number) => `${x / PLANCHE.largeur * 100}%`;
const enY = (y: number) => `${(y - PLANCHE.haut) / (PLANCHE.bas - PLANCHE.haut) * 100}%`;

function Heros() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const planche = useRef<HTMLDivElement>(null);
  const accent = useRef<HTMLButtonElement>(null);
  const bassin = useRef<Bassin | null>(null);
  const [humeur, setHumeur] = useState<Humeur>("content");

  useEffect(() => {
    const zone = planche.current!;
    const pieces = [...zone.querySelectorAll<HTMLElement>(".lettre > img")];
    const flotteuse = accent.current!.querySelector<HTMLElement>(".flotte")!;
    let place = { left: 0, top: 0, echelle: 1 };
    const mesurer = () => {
      const [cadre, toile] = [zone.getBoundingClientRect(), canvas.current!.getBoundingClientRect()];
      place = { left: cadre.left - toile.left, top: cadre.top - toile.top, echelle: cadre.width / PLANCHE.largeur };
    };
    const ou = (x: number, y: number) => [place.left + x * place.echelle, place.top + (y - PLANCHE.haut) * place.echelle] as const;

    // Les lettres flottent pour de vrai : chacune suit la hauteur et la pente de l'encre sous elle.
    const flotter = (temps: number) => {
      LETTRES.forEach(({ cx, cy }, i) => {
        const [haut, penteX, penteY] = bassin.current?.lire(...ou(cx, cy)) ?? [0, 0, 0];
        const houle = Math.sin(temps * 1.15 + i * 1.35) * 3.2 + Math.sin(temps * .68 + i * 2.1) * 2.2;
        const tourne = Math.sin(temps * .8 + i * 1.9) * 1.1 + penteX * 26;
        pieces[i].style.transform = `translate(${(-penteX * 60).toFixed(2)}px, ${(houle - penteY * 60 - haut * 12).toFixed(2)}px) rotate(${tourne.toFixed(2)}deg) scale(${(1 + haut * .1).toFixed(3)})`;
      });
      const [haut, penteX] = bassin.current?.lire(...ou(LETTRES[1].cx, LETTRES[1].cy)) ?? [0, 0, 0];
      const houle = Math.sin(temps * 1.15 + 1.35) * 3.2 + Math.sin(temps * .68 + 2.1) * 2.2;
      flotteuse.style.transform = `translateY(${(houle - haut * 20).toFixed(2)}px) rotate(${(Math.sin(temps * .8 + 1.9) * 1.6 + penteX * 40).toFixed(2)}deg)`;
    };

    mesurer();
    bassin.current = creerBassin(canvas.current!, couleursDeLEncre(), { figee: calme(), chaqueImage: calme() ? undefined : flotter });
    const tailles = new ResizeObserver(mesurer);
    tailles.observe(zone);
    void document.fonts.ready.then(mesurer);

    // L'arrivée : chaque lettre crève la surface, puis la goutte tombe pile à sa place.
    const minuteurs = calme() ? [] : [
      ...LETTRES.map(({ cx, cy }, i) => setTimeout(() => bassin.current?.toucher(...ou(cx, cy), .75, 40 * place.echelle * 3), 260 + i * 75)),
      setTimeout(() => {
        bassin.current?.toucher(...ou(ACCENT.x, 60), 1.5, 34);
        setHumeur("joie");
      }, 1480),
      setTimeout(() => setHumeur("content"), 3200),
    ];
    // De temps en temps, une goutte tombe quelque part.
    const pluie = calme() ? 0 : setInterval(() => {
      const { clientWidth, clientHeight } = canvas.current!;
      bassin.current?.toucher(Math.random() * clientWidth, Math.random() * clientHeight, .6, 24);
    }, 2800);
    return () => {
      minuteurs.forEach(clearTimeout);
      clearInterval(pluie);
      tailles.disconnect();
      bassin.current?.arreter();
      bassin.current = null;
    };
  }, []);

  const dernier = useRef<[number, number]>([0, 0]);
  const suivre = (evenement: PointerEvent, appui: boolean) => {
    const { left, top } = canvas.current!.getBoundingClientRect();
    const [x, y] = [evenement.clientX - left, evenement.clientY - top];
    const vitesse = Math.hypot(x - dernier.current[0], y - dernier.current[1]);
    dernier.current = [x, y];
    if (appui) bassin.current?.toucher(x, y, 1.3, 30);
    else if (vitesse > 2) bassin.current?.toucher(x, y, Math.min(.34, vitesse * .018), 20);
  };
  const sauter = () => {
    setHumeur("joie");
    setTimeout(() => setHumeur("content"), 1700);
    if (calme()) return;
    accent.current!.animate([
      { transform: "none" }, { transform: "scale(1.18, .76)", offset: .14 },
      { transform: "translateY(-46%) scale(.9, 1.14) rotate(14deg)", offset: .5, easing: "cubic-bezier(.6, 0, .9, .4)" },
      { transform: "scale(1.2, .74)", offset: .84 }, { transform: "none" },
    ], { duration: 820, easing: "cubic-bezier(.2, .8, .4, 1)" });
  };

  return (
    <section className="heros" onPointerMove={evenement => suivre(evenement, false)} onPointerDown={evenement => suivre(evenement, true)}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="heros-contenu">
        <h1>
          <span className="cache">Sèche pas,</span>
          <div ref={planche} className="planche" style={{ aspectRatio: `${PLANCHE.largeur} / ${PLANCHE.bas - PLANCHE.haut}` }}>
            {LETTRES.map(({ image, x, y, l, h: hauteur }, i) => (
              <span key={i} className="lettre" style={{ left: enX(x), top: enY(y), width: enX(l), aspectRatio: `${l} / ${hauteur}`, ...rang(i) }}>
                <img src={image} alt="" draggable={false} />
              </span>
            ))}
            <button ref={accent} type="button" className="accent" onClick={sauter} aria-label="Toucher Grave, la mascotte"
              style={{ left: enX(ACCENT.x - ACCENT.cote / 2), top: enY(ACCENT.y - ACCENT.cote * .82), width: enX(ACCENT.cote) }}>
              <span className="flotte"><Mascotte humeur={humeur} taille="100%" /></span>
            </button>
          </div>
          <mark className="fluo titre">t’as contrôle.</mark>
        </h1>
        <div className="heros-texte">
          <p>Ton PRONOTE, en clair : où tu vas, quoi rendre, et combien t’as.</p>
          <div className="actions">
            <a className="bouton jaune" {...connecter}>Connecter mon PRONOTE</a>
            <button type="button" className="bouton contour" onClick={() => void ouvrirDemo()}>Essayer la démo</button>
          </div>
          <p className="petit">Gratuit, sans pub, non officiel.</p>
        </div>
      </div>
    </section>
  );
}

/** L'encre du dessus dégouline sur la suite de la page. */
const Coulures = () => (
  <svg className="coulures" viewBox="0 0 1200 150" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
    <path d="M0 0H1200V14H0Z" />
    {[[40, 62, 34], [118, 30, 26], [196, 92, 40], [300, 44, 30], [386, 70, 36], [470, 26, 24], [540, 104, 42], [642, 50, 32], [716, 82, 38], [810, 32, 28], [884, 66, 34], [968, 98, 40], [1062, 40, 28], [1140, 74, 36]].map(([x, long, large], i) => (
      <path key={x} style={rang(i)} d={`M${x - large} 0C${x - large * .55} 12 ${x - large / 2} 22 ${x - large / 2} 40V${long}a${large / 2} ${large / 2} 0 0 0 ${large} 0V40C${x + large / 2} 22 ${x + large * .55} 12 ${x + large} 0Z`} />
    ))}
  </svg>
);

/** Ajoute une classe la première fois qu'on voit l'élément. */
function useVu<T extends Element>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [vu, setVu] = useState(false);
  useEffect(() => {
    const observateur = new IntersectionObserver(([entree]) => {
      if (!entree.isIntersecting) return;
      setVu(true);
      observateur.disconnect();
    }, { threshold: .18 });
    observateur.observe(ref.current!);
    return () => observateur.disconnect();
  }, []);
  return [ref, vu];
}

function Panneau({ lignes, texte, className, avant, children }: { lignes: string[]; texte?: string; className: string; avant?: ReactNode; children: ReactNode }) {
  const [ref, vu] = useVu<HTMLElement>();
  return (
    <section ref={ref} className={`panneau ${className} ${vu ? "vu" : ""}`}>
      {avant}
      <div className="panneau-dedans">
        <div className="panneau-titre">
          <Etire key={String(vu)} balise="h2" lignes={lignes} max={104} />
          {texte && <p>{texte}</p>}
        </div>
        <div className="panneau-corps">{children}</div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Les démos

/** On fait glisser l'heure, et l'accueil de l'appli suit. C'est le vrai, avec de faux cours. */
function DemoHeure() {
  const [minute, setMinute] = useState(8 * 60 + 48);
  const mardi = useMemo(() => ajouterJours(lundiDe(new Date()), 1), []);
  const cours = useMemo(() => generateMockTimetable(lundiDe(mardi)), [mardi]);
  const maintenant = new Date(debutDuJour(mardi).getTime());
  maintenant.setHours(0, minute);
  const phrase = phraseDuMoment(cours.filter(autre => autre.from.getDate() === mardi.getDate()), maintenant);
  const { total, reste } = bilanDuJour(cours, mardi, maintenant);

  return (
    <div className="ecran-demo">
      <div className="scene">
        <EncreDeLEntete />
        <Entete avant={<p className="salut">Salut toi</p>} actions={<p className="heure-demo titre">{heure(maintenant)}</p>}
          lignes={reste > 0 ? phrase.lignes : ["C’est fini", "file"]} max={72} niveau={reste / total} humeur={reste > 0 ? "content" : "joie"}>
          {reste > 0 && phrase.salle && <p className="ou"><mark className="fluo titre">{/^[a-z]?\s?\d/i.test(phrase.salle) ? "Salle " : ""}{phrase.salle}</mark></p>}
          <p className="niveau">{reste > 0 ? <>Encore <strong>{duree(reste)}</strong> de cours aujourd’hui</> : "Plus de cours aujourd’hui"}</p>
        </Entete>
      </div>
      <label className="glisse-heure">Fais glisser l’heure
        <input type="range" min={7 * 60 + 30} max={17 * 60} step={2} value={minute} onChange={evenement => setMinute(Number(evenement.target.value))}
          aria-valuetext={heure(maintenant)} style={{ "--plein": `${(minute - 450) / 570 * 100}%` } as CSSProperties} />
      </label>
    </div>
  );
}

function DemoDevoirs() {
  const maintenant = useMemo(() => new Date(), []);
  const depart = useMemo<Homework[]>(() => [
    ["Mathématiques", "Exercices 42 à 47, et sans la calculette.", 1],
    ["Français", "Lire Germinal. En entier. Oui, en entier.", 1],
    ["Anglais", "Apprendre « to procrastinate » au prétérit.", 3],
  ].map(([subject, content, jours], i) => ({
    id: `vitrine-${i}`, subject: String(subject), content: String(content), dueDate: ajouterJours(debutDuJour(maintenant), Number(jours)),
    isDone: false, attachments: [], evaluation: i === 0, custom: false,
  })), []);
  const [devoirs, setDevoirs] = useState(depart);
  const sortants = useEtat(etat => etat.sortants);
  const restants = devoirs.filter(devoir => !devoir.isDone || sortants.includes(devoir.id));

  const cocher = (devoir: Homework, fait: boolean) => {
    if (fait) faireSortir(devoir.id);
    const suite = devoirs.map(autre => autre.id === devoir.id ? { ...autre, isDone: fait } : autre);
    setDevoirs(suite);
    if (suite.every(autre => autre.isDone)) setTimeout(feter, 700);
  };

  return restants.length > 0
    ? <ul className="devoirs">{restants.map((devoir, i) => <LigneDevoir key={devoir.id} devoir={devoir} maintenant={maintenant} cocher={cocher} i={i} />)}</ul>
    : (
      <div className="tout-fait entre">
        <Mascotte humeur="fier" taille="8rem" />
        <p className="titre">Tout est fait</p>
        <button type="button" className="bouton" onClick={() => setDevoirs(depart)}>Encore</button>
      </div>
    );
}

function DemoNotes() {
  const notes = useMemo(() => {
    const maintenant = new Date();
    const [premier] = generateMockPeriods(maintenant);
    return generateMockGrades(premier, premier.end);
  }, []);
  return <Simulateur notes={notes} />;
}

// --------------------------------------------------------------------- Page

const GESTES: { nom: NomScene; titre: string; texte: string }[] = [
  { nom: "connexion", titre: "Tu ouvres PRONOTE", texte: "On te mène au bon endroit. Tu te connectes comme d’habitude." },
  { nom: "qr", titre: "Tu touches le QR code vert", texte: "Avec un code à 4 chiffres qu’on te donne." },
  { nom: "choix", titre: "Tu nous donnes la capture", texte: "Une capture d’écran, et c’est branché pour de bon." },
];

const QUESTIONS: [question: string, reponse: ReactNode][] = [
  ["C’est l’appli officielle ?", "Non. Sèchepas n’a aucun lien avec PRONOTE ni Index Éducation. En cas de doute, c’est PRONOTE qui a raison."],
  ["C’est vraiment gratuit ?", "Oui, et sans pub ni abonnement. Le code est public : tout le monde peut vérifier ce qu’il fait."],
  ["Ça marche sur mon téléphone ?", "iPhone, Android, tablette, ordi : si ça ouvre une page web, ça marche. Et tu peux la mettre sur ton écran d’accueil."],
  ["Et sans réseau ?", "Tout ce que tu as déjà ouvert reste lisible. Même dans le bus, même au sous-sol."],
  ["Mes parents peuvent s’en servir ?", "Pas encore : Sèchepas ne lit que l’espace élève."],
];

function Donnees() {
  return (
    <ol className="trajet">
      <li>
        <Icone nom="telephone" taille={34} />
        <h3>Ton téléphone</h3>
        <p>Tes notes, tes cours et la clé de PRONOTE restent ici, et nulle part ailleurs.</p>
      </li>
      <li className="tuyau" aria-hidden="true"><i /><i /><i /></li>
      <li>
        <Mascotte humeur="dort" taille="4.2rem" />
        <h3>Notre relais</h3>
        <p>Il fait passer les messages les yeux fermés, puis il oublie. Rien n’est enregistré.</p>
      </li>
      <li className="tuyau" aria-hidden="true"><i /><i /><i /></li>
      <li>
        <Icone nom="cadenas" taille={34} />
        <h3>PRONOTE</h3>
        <p>Ton mot de passe se tape là-bas, sur le vrai site. Nous, on ne le voit jamais.</p>
      </li>
    </ol>
  );
}

export default function Vitrine() {
  const [film, setFilm] = useState<NomFilm | null>(null);
  const [appel, setAppel] = useState(false);
  const page = useRef<HTMLElement>(null);

  // Le bouton du bas arrive quand celui du haut s'en va.
  useEffect(() => {
    const heros = page.current!.querySelector(".heros")!;
    const pied = page.current!.querySelector(".pied")!;
    const vus = new Map<Element, boolean>([[heros, true], [pied, false]]);
    const observateur = new IntersectionObserver(entrees => {
      for (const { target, isIntersecting } of entrees) vus.set(target, isIntersecting);
      setAppel(![...vus.values()].some(Boolean));
    });
    observateur.observe(heros);
    observateur.observe(pied);
    return () => observateur.disconnect();
  }, []);

  const partager = async () => {
    const lienPublic = { title: "Sèchepas", text: "Ton PRONOTE, en clair.", url: `${location.origin}/` };
    if (navigator.share) return void await navigator.share(lienPublic).catch(() => {});
    const copie = await navigator.clipboard.writeText(lienPublic.url).then(() => true, () => false);
    dire(copie ? "Lien copié, colle-le dans le groupe de la classe." : lienPublic.url);
  };

  return (
    <main ref={page} id="contenu" tabIndex={-1} className="vitrine">
      <Heros />
      <Panneau className="ou-tu-vas" lignes={["Où tu vas,", "et quand"]} texte="Une phrase, une salle. Et l’encre baisse jusqu’à la fin de la journée." avant={<Coulures />}>
        <DemoHeure />
      </Panneau>
      <Panneau className="quoi-rendre" lignes={["Quoi", "rendre"]} texte="Trié par urgence. Tu coches, et PRONOTE est prévenu. Vas-y, essaie.">
        <DemoDevoirs />
      </Panneau>
      <Panneau className="combien" lignes={["Combien", "t’as"]} texte="Et combien t’auras : essaie une note avant de l’avoir.">
        <DemoNotes />
      </Panneau>
      <Panneau className="trois-gestes" lignes={["Branché", "en 3 gestes"]}>
        <ol className="gestes">
          {GESTES.map(({ nom, titre, texte }, i) => (
            <li key={nom} style={rang(i)}>
              <Scene nom={nom} legende={`${titre}. ${texte}`} apple={estApple()} />
              <h3>{titre}</h3>
              <p>{texte}</p>
            </li>
          ))}
        </ol>
        <div className="actions">
          <a className="bouton" {...connecter}>Connecter mon PRONOTE</a>
          {FILMS_PRETS && <button type="button" className="bouton discret" onClick={() => setFilm("connexion")}><Icone nom="lecture" taille={20} /> Voir la vidéo</button>}
        </div>
      </Panneau>
      <Panneau className="donnees" lignes={["Et mes", "données ?"]} texte="Elles sont à toi. Alors elles restent chez toi.">
        <Donnees />
      </Panneau>
      {FILMS_PRETS && <Panneau className="bande" lignes={["À montrer", "à ta classe"]}>
        <button type="button" className="affiche-film" onClick={() => setFilm("bande-annonce")} aria-label="Lire la vidéo de présentation">
          <img src="/videos/bande-annonce.webp" alt="" loading="lazy" width={720} height={1280} />
          <span className="lecture"><Icone nom="lecture" taille={44} /></span>
        </button>
        <button type="button" className="bouton" onClick={() => void partager()}>Partager Sèchepas</button>
      </Panneau>}
      <Panneau className="questions" lignes={["Questions", "pas bêtes"]}>
        <div className="reponses">
          {QUESTIONS.map(([question, reponse]) => (
            <details key={question} name="questions"><summary>{question}</summary><p>{reponse}</p></details>
          ))}
        </div>
        <Installer />
      </Panneau>
      <footer className="pied">
        <img src="/icones/logo-sur-bleu.svg" alt="Sèchepas" width={600} height={157} loading="lazy" />
        <div className="actions">
          <a className="bouton jaune" {...connecter}>Connecter mon PRONOTE</a>
          <button type="button" className="bouton contour" onClick={() => void ouvrirDemo()}>Essayer la démo</button>
        </div>
        <p>
          Appli non officielle, sans lien avec PRONOTE ni Papillon. Elle est basée sur le code de Papillon, modifié, et reste libre comme lui (GPL-3.0).
        </p>
        <p><a {...lien("/a-propos")}>À propos et données</a> <a href={CODE} target="_blank" rel="noopener noreferrer">Code source</a></p>
      </footer>
      <div className={appel ? "appel-fixe visible" : "appel-fixe"} inert={!appel}>
        <a className="bouton jaune" {...connecter}>Connecter</a>
      </div>
      {film && <Film nom={film} titre={film === "connexion" ? "La connexion en vidéo" : "Sèchepas en vidéo"} fermer={() => setFilm(null)} />}
    </main>
  );
}
