import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { create } from "zustand";

import { calme, couleursDeLEncre, useApparence } from "../apparence";
import { type Cuve, creerCuve } from "../encre/cuve";
import { eclabousser } from "../encre/eclats";
import { dire } from "../etat";
import { Etire } from "./Etire";
import { type Humeur, Mascotte } from "./Mascotte";

interface EtatCuve {
  niveau: number;
  humeur: Humeur;
  /** Hauteur de l'en-tête, et place de son dernier bloc : l'encre monte jusque-là, pas plus. */
  hauteur: number;
  haut: number;
}
const useCuve = create<EtatCuve>(() => ({ niveau: .5, humeur: "content", hauteur: 0, haut: 0 }));

const FOND = 26;
// Même pleine, la cuve laisse la mascotte passer sous le titre.
const TETE = 74;
const MOTS = ["C’est pas Grave.", "Grave bien.", "Hé, ça chatouille.", "Glou.", "Toi aussi, sèche pas.", "Je flotte, donc je suis.", "Plouf."];

/**
 * L'encre derrière l'en-tête. Une seule pour toute l'appli : quand on change
 * d'écran, elle ne repart pas de zéro, elle clapote jusqu'à son nouveau niveau.
 */
export function EncreDeLEntete() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const flotteur = useRef<HTMLDivElement>(null);
  const corps = useRef<HTMLButtonElement>(null);
  const cuve = useRef<Cuve | null>(null);
  const [sansEncre, setSansEncre] = useState(false);
  const [reaction, setReaction] = useState<Humeur | null>(null);
  const { niveau, humeur, hauteur, haut } = useCuve();
  const { encre, animations } = useApparence();

  useEffect(() => {
    const toile = canvas.current!;
    const scene = toile.closest<HTMLElement>(".scene")!;
    const placer = (instance: Cuve) => {
      const largeur = toile.clientWidth;
      const taille = flotteur.current!.offsetWidth;
      const x = largeur - taille * .5 - Math.max(14, largeur * .045);
      const [y, pente] = instance.lire(x);
      const enfonce = taille * .74;
      // La toile est plus haute que l'en-tête, et calée en bas.
      const decalage = toile.offsetTop;
      const haut = y - enfonce + decalage;
      instance.decouper(toile.clientHeight + decalage + 1);
      // Coupée au ras de l'encre, qui passe donc devant elle.
      const [gauche, droite] = [instance.lire(x - taille / 2)[0] - y + enfonce, instance.lire(x + taille / 2)[0] - y + enfonce];
      flotteur.current!.style.transform = `translate(${(x - taille / 2).toFixed(1)}px, ${haut.toFixed(1)}px)`;
      flotteur.current!.style.opacity = "1";
      flotteur.current!.style.clipPath = `polygon(-200% -160%, 300% -160%, 300% ${(droite + (droite - gauche) * 2).toFixed(1)}px, -200% ${(gauche - (droite - gauche) * 2).toFixed(1)}px)`;
      corps.current!.style.rotate = `${(Math.atan(pente) * .75).toFixed(3)}rad`;
    };
    const depart = useCuve.getState();
    const instance = creerCuve(toile, couleursDeLEncre(), {
      figee: calme(), haut: 0, bas: FOND, depart: calme() ? depart.niveau : 0, chaqueImage: placer,
    });
    setSansEncre(!instance);
    if (!instance) return;
    cuve.current = instance;
    instance.remplir(depart.niveau, toile.clientHeight - depart.hauteur + depart.haut + TETE);

    let [dernierX, dernierY] = [0, 0];
    const place = (evenement: PointerEvent) => {
      const { left, bottom } = toile.getBoundingClientRect();
      return evenement.clientY < bottom ? evenement.clientX - left : null;
    };
    const appuyer = (evenement: PointerEvent) => {
      const x = place(evenement);
      if (x !== null) instance.pousser(x, 15, 26);
      [dernierX, dernierY] = [evenement.clientX, evenement.clientY];
    };
    const glisser = (evenement: PointerEvent) => {
      const x = place(evenement);
      const force = Math.min(6, Math.hypot(evenement.clientX - dernierX, evenement.clientY - dernierY) * .28);
      [dernierX, dernierY] = [evenement.clientX, evenement.clientY];
      if (x !== null && force > .5) instance.pousser(x, force, 22);
    };
    let defile = scrollY;
    const secouer = () => {
      instance.pencher(Math.max(-30, Math.min(30, (scrollY - defile) * .9)));
      defile = scrollY;
    };
    scene.addEventListener("pointerdown", appuyer, { passive: true });
    scene.addEventListener("pointermove", glisser, { passive: true });
    addEventListener("scroll", secouer, { passive: true });
    return () => {
      scene.removeEventListener("pointerdown", appuyer);
      scene.removeEventListener("pointermove", glisser);
      removeEventListener("scroll", secouer);
      cuve.current = null;
      instance.arreter();
    };
  }, [encre, animations]);

  useEffect(() => {
    cuve.current?.remplir(niveau, canvas.current!.clientHeight - hauteur + haut + TETE);
  }, [niveau, hauteur, haut]);

  const sauter = () => {
    const element = corps.current!;
    if (element.getAnimations().some(animation => animation.id === "saut")) return;
    setReaction(Math.random() < .5 ? "joie" : "clin");
    dire(MOTS[Math.floor(Math.random() * MOTS.length)]);
    setTimeout(() => setReaction(null), 1900);
    if (calme()) return;
    const x = canvas.current!.clientWidth - flotteur.current!.offsetWidth;
    cuve.current?.pousser(x, 15, 30);
    const saut = element.animate([
      { transform: "none", easing: "cubic-bezier(.2, .8, .4, 1)" },
      { transform: "scale(1.16, .78)", offset: .12, easing: "cubic-bezier(.15, .7, .4, 1)" },
      { transform: "translateY(-78px) scale(.9, 1.14) rotate(-16deg)", offset: .5, easing: "cubic-bezier(.6, 0, .9, .4)" },
      { transform: "scale(1.2, .74)", offset: .84, easing: "ease-out" },
      { transform: "none" },
    ], { duration: 900 });
    saut.id = "saut";
    setTimeout(() => {
      cuve.current?.pousser(x, 26, 28);
      const { left, width, top, height } = element.getBoundingClientRect();
      eclabousser(left + width / 2, top + height * .75, undefined, 14);
    }, 720);
  };

  return (
    <div className={sansEncre ? "cuve sans-encre" : "cuve"} style={{ height: hauteur || undefined }}>
      <canvas key={`${encre}${animations}`} ref={canvas} aria-hidden="true" />
      <div ref={flotteur} className="flotteur">
        <button ref={corps} type="button" onClick={sauter} aria-label="Toucher Grave, la mascotte">
          <Mascotte humeur={reaction ?? humeur} />
        </button>
      </div>
    </div>
  );
}

/** Le haut d'un écran. `niveau` : jusqu'où monte l'encre, de 0 à 1. */
export function Entete({ lignes, max, titre, avant, actions, niveau, humeur = "content", children }: {
  lignes?: string[]; max?: number; titre?: ReactNode; avant?: ReactNode; actions?: ReactNode;
  niveau: number; humeur?: Humeur; children?: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const bas = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const mesurer = () => useCuve.setState({ hauteur: ref.current!.offsetHeight, haut: bas.current!.offsetTop });
    mesurer();
    const observateur = new ResizeObserver(mesurer);
    observateur.observe(ref.current!);
    return () => observateur.disconnect();
  }, []);
  useEffect(() => { useCuve.setState({ niveau, humeur }); }, [niveau, humeur]);

  return (
    <header ref={ref} className="entete">
      <div className="barre">
        <div className="avant">{avant}</div>
        <div className="outils-entete">{actions}</div>
      </div>
      {titre ?? <Etire lignes={lignes ?? []} max={max} />}
      <div ref={bas} className="entete-bas">{children}</div>
    </header>
  );
}
