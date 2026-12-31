import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

import { calme } from "../apparence";
import { composer, type Ligne, type Mesure, REFERENCE } from "../logique/etirement";

const POLICE = `900 ${REFERENCE}px Anybody`;
const LARGEURS = [50, 100, 150] as const;
const mesures = new Map<string, Mesure>();
let policePrete = false;

/** Largeur d'un texte à 100 px, en étroit, normal et large. */
function mesurer(texte: string): Mesure {
  const connue = policePrete ? mesures.get(texte) : undefined;
  if (connue) return connue;
  const regle = document.createElement("span");
  regle.textContent = texte;
  Object.assign(regle.style, { position: "absolute", visibility: "hidden", whiteSpace: "nowrap", font: POLICE });
  document.body.append(regle);
  const trouvees = LARGEURS.map(largeur => {
    regle.style.fontStretch = `${largeur}%`;
    return regle.getBoundingClientRect().width;
  }) as Mesure;
  regle.remove();
  if (policePrete) mesures.set(texte, trouvees);
  return trouvees;
}

/** Un grand titre élastique. `max` : hauteur maximale des lettres, en pixels. */
export function Etire({ lignes, max = 88, balise: Balise = "h1", className = "", children }: {
  lignes: string[]; max?: number; balise?: "h1" | "h2" | "p"; className?: string; children?: ReactNode;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  const cle = lignes.join("\n");
  // Une mise en page ne vaut que pour le texte qu'elle a mesuré.
  const [mesuree, setMesuree] = useState<{ cle: string; mise: Ligne[] }>({ cle: "", mise: [] });
  const mise = mesuree.cle === cle ? mesuree.mise : [];

  useLayoutEffect(() => {
    const element = ref.current!;
    const calculer = () => {
      const { width } = element.getBoundingClientRect();
      // Les pages en train d'arriver sont un peu réduites : on lit la vraie largeur.
      const largeur = element.offsetWidth || width;
      if (largeur > 0) setMesuree({ cle, mise: composer(cle.split("\n"), largeur - 1, max, mesurer) });
    };
    calculer();
    const observateur = new ResizeObserver(calculer);
    observateur.observe(element);
    if (!policePrete) {
      void document.fonts.load(POLICE).then(() => {
        policePrete = true;
        calculer();
      });
    }
    return () => observateur.disconnect();
  }, [cle, max]);

  // Les lettres arrivent serrées, puis s'étalent.
  const arrivee = useRef("");
  useLayoutEffect(() => {
    if (mise.length === 0 || arrivee.current === cle || calme()) return;
    arrivee.current = cle;
    const style = getComputedStyle(document.documentElement);
    ref.current!.querySelectorAll<HTMLElement>(":scope > span").forEach((ligne, i) => {
      ligne.animate(
        [{ fontStretch: "50%", opacity: 0, transform: "translateY(.35em)" }, { opacity: 1, offset: .25 }, { fontStretch: `${mise[i]?.etirement ?? 100}%`, opacity: 1, transform: "none" }],
        { duration: 950, delay: i * 70, easing: style.getPropertyValue("--ressort").trim() || "ease-out", fill: "backwards" }
      );
    });
  }, [mesuree, cle]);

  return (
    <Balise ref={ref} className={`titre etire ${className}`}>
      {lignes.map((ligne, i) => (
        <span key={i} style={mise[i] && { fontSize: `${mise[i].taille.toFixed(2)}px`, fontStretch: `${mise[i].etirement.toFixed(2)}%` }}>
          {ligne}{i < lignes.length - 1 && " "}
        </span>
      ))}
      {children}
    </Balise>
  );
}
