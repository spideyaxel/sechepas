import { type MouseEvent, useSyncExternalStore } from "react";

const abonnes = new Set<() => void>();
const prevenir = () => abonnes.forEach(abonne => abonne());
addEventListener("popstate", prevenir);

export function aller(chemin: string) {
  if (chemin === location.pathname) return;
  history.pushState(null, "", chemin);
  scrollTo(0, 0);
  prevenir();
}

export const useChemin = () => useSyncExternalStore(
  abonne => {
    abonnes.add(abonne);
    return () => abonnes.delete(abonne);
  },
  () => location.pathname
);

/** Un vrai lien, donc ouvrable dans un nouvel onglet, qui ne recharge pas la page. */
export const lien = (chemin: string) => ({
  href: chemin,
  onClick: (evenement: MouseEvent) => {
    if (evenement.metaKey || evenement.ctrlKey || evenement.shiftKey || evenement.button !== 0) return;
    evenement.preventDefault();
    aller(chemin);
  },
});
