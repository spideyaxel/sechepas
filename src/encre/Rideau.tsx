import { useEffect, useRef, useState } from "react";

import { calme } from "../apparence";
import { type Humeur, Mascotte } from "../composants/Mascotte";

const VAGUE = "M0 100V62C14 18 27 6 41 34S66 92 79 58 94 20 100 38V100Z";

let jouer: ((action: () => unknown, humeur: Humeur) => Promise<void>) | null = null;

/** Une vague d'encre recouvre l'écran, `action` change la page dessous, puis la vague s'en va. */
export function rideau(action: () => unknown, humeur: Humeur = "joie"): Promise<void> {
  if (!jouer || calme()) return Promise.resolve(action()).then(() => {});
  return jouer(action, humeur);
}

export function Rideau() {
  const ref = useRef<HTMLDivElement>(null);
  const [humeur, setHumeur] = useState<Humeur | null>(null);

  useEffect(() => {
    let occupe = false;
    jouer = async (action, nouvelle) => {
      if (occupe) return void await action();
      occupe = true;
      setHumeur(nouvelle);
      const bouger = (de: string, a: string, duree: number, courbe: string) => ref.current!.animate(
        [{ transform: `translateY(${de})` }, { transform: `translateY(${a})` }], { duration: duree, easing: courbe, fill: "forwards" }
      );
      const montee = bouger("100%", "0%", 560, "cubic-bezier(.62, .02, .28, 1)");
      await montee.finished.catch(() => {});
      try {
        await action();
      } finally {
        // Le temps que la nouvelle page se dessine derrière.
        await new Promise(resolve => setTimeout(resolve, 260));
        const depart = bouger("0%", "-100%", 640, "cubic-bezier(.6, 0, .3, 1)");
        await depart.finished.catch(() => {});
        montee.cancel();
        depart.cancel();
        setHumeur(null);
        occupe = false;
      }
    };
    return () => { jouer = null; };
  }, []);

  return (
    <div ref={ref} className="rideau" aria-hidden="true" style={{ visibility: humeur ? "visible" : "hidden" }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d={VAGUE} /></svg>
      <div>{humeur && <Mascotte humeur={humeur} taille="9rem" />}</div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d={VAGUE} /></svg>
    </div>
  );
}
