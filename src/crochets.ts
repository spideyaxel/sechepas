import { useEffect, useState, useSyncExternalStore } from "react";

/** L'heure qu'il est, rafraîchie toutes les 20 secondes et au retour sur l'appli. */
export function useMaintenant(): Date {
  const [maintenant, setMaintenant] = useState(() => new Date());
  useEffect(() => {
    const actualiser = () => setMaintenant(new Date());
    const minuteur = setInterval(actualiser, 20_000);
    document.addEventListener("visibilitychange", actualiser);
    return () => {
      clearInterval(minuteur);
      document.removeEventListener("visibilitychange", actualiser);
    };
  }, []);
  return maintenant;
}

export const useEnLigne = () => useSyncExternalStore(
  abonne => {
    addEventListener("online", abonne);
    addEventListener("offline", abonne);
    return () => {
      removeEventListener("online", abonne);
      removeEventListener("offline", abonne);
    };
  },
  () => navigator.onLine
);
