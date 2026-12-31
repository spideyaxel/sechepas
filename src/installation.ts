import { useSyncExternalStore } from "react";

interface InvitationInstall extends Event {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
}

let invitation: InvitationInstall | null = null;
const abonnes = new Set<() => void>();
const changer = (nouvelle: InvitationInstall | null) => {
  invitation = nouvelle;
  abonnes.forEach(abonne => abonne());
};

addEventListener("beforeinstallprompt", evenement => {
  evenement.preventDefault();
  changer(evenement as InvitationInstall);
});
addEventListener("appinstalled", () => changer(null));

export const estInstallee = () =>
  matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && navigator.standalone === true);

export const estApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Renvoie de quoi lancer l'installation, ou `null` si le navigateur ne le propose pas. */
export function useInstallation(): (() => Promise<void>) | null {
  const actuelle = useSyncExternalStore(
    abonne => {
      abonnes.add(abonne);
      return () => abonnes.delete(abonne);
    },
    () => invitation
  );
  return actuelle && (async () => {
    await actuelle.prompt();
    changer(null);
  });
}
