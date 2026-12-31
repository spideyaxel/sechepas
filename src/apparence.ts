import { create } from "zustand";

export type Theme = "auto" | "clair" | "sombre";
export const ENCRES = ["bleue", "violette", "verte", "rouge", "noire"] as const;
export type Encre = typeof ENCRES[number];

interface Apparence { theme: Theme; encre: Encre; animations: boolean }

const PAR_DEFAUT: Apparence = { theme: "auto", encre: "bleue", animations: true };

function lireChoix(): Apparence {
  try {
    const theme = localStorage.getItem("theme");
    const encre = localStorage.getItem("encre") as Encre | null;
    return {
      theme: theme === "clair" || theme === "sombre" ? theme : "auto",
      encre: encre && ENCRES.includes(encre) ? encre : "bleue",
      animations: localStorage.getItem("animations") !== "non",
    };
  } catch {
    return PAR_DEFAUT;
  }
}

/** Les réglages d'affichage. `public/theme.js` les applique avant le premier rendu. */
export const useApparence = create<Apparence>(lireChoix);

function retenir(cle: string, valeur: string | null) {
  try {
    if (valeur === null) localStorage.removeItem(cle);
    else localStorage.setItem(cle, valeur);
  } catch { /* Stockage bloqué : le choix tient jusqu'à la fermeture. */ }
}

export function changerApparence(choix: Partial<Apparence>) {
  useApparence.setState(choix);
  const { theme, encre, animations } = useApparence.getState();
  const racine = document.documentElement;
  if (theme === "auto") racine.removeAttribute("data-theme");
  else racine.dataset.theme = theme;
  if (encre === "bleue") racine.removeAttribute("data-encre");
  else racine.dataset.encre = encre;
  racine.toggleAttribute("data-calme", !animations);
  retenir("theme", theme === "auto" ? null : theme);
  retenir("encre", encre === "bleue" ? null : encre);
  retenir("animations", animations ? null : "non");
}

/** À la déconnexion : le stockage est vidé à part. */
export function oublierApparence() {
  useApparence.setState(PAR_DEFAUT);
  for (const attribut of ["data-theme", "data-encre", "data-calme"]) document.documentElement.removeAttribute(attribut);
}

const systeme = matchMedia("(prefers-reduced-motion: reduce)");

/** Vrai si l'élève ou son appareil demande moins d'animations. */
export const calme = () => systeme.matches || !useApparence.getState().animations;

/** Les couleurs de l'encre choisie, lues dans la feuille de style. */
export function couleursDeLEncre() {
  const style = getComputedStyle(document.documentElement);
  const lire = (nom: string) => style.getPropertyValue(nom).trim();
  return { base: lire("--bleu"), clair: lire("--bleu-clair"), fonce: lire("--bleu-fonce"), verre: lire("--verre") };
}
