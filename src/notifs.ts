/** Les notifications, vues de l'appli : les allumer, les régler, les éteindre, et noter ce que l'élève a vu. */
import { create } from "zustand";

import type { PeriodGrades } from "@/services/shared/grade";
import type { Homework } from "@/services/shared/homework";

import { estApple, estInstallee } from "./installation";
import { abonner, accorder, desabonner, ErreurNotifs, lireReglage, type Reglage } from "./logique/abonnement";
import { calculerReprise, comparer, recenser, type Suivi, type Vacances } from "./logique/nouveautes";
import { ecrireSiConnecte, lire } from "./stockage";

/** « installer » : sur iPhone, seule l'appli de l'écran d'accueil a le droit d'en recevoir. */
export type EtatNotifs = "impossible" | "installer" | "refusees" | "eteintes" | "allumees";

interface Notifs { etat: EtatNotifs; reglage: Reglage; occupe: boolean; souci: string | null }

const PAR_DEFAUT: Reglage = { heures: [18], reprise: "" };

function etatDeLAppareil(): EtatNotifs {
  if (estApple() && !estInstallee()) return "installer";
  if (!("serviceWorker" in navigator && "PushManager" in globalThis && "Notification" in globalThis)) return "impossible";
  return Notification.permission === "denied" ? "refusees" : "eteintes";
}

export const useNotifs = create<Notifs>(() => ({ etat: etatDeLAppareil(), reglage: PAR_DEFAUT, occupe: false, souci: null }));
const { getState: notifs, setState: changer } = useNotifs;

const SOUCIS: Partial<Record<ErreurNotifs["code"], string>> = {
  "hors-ligne": "Pas de réseau. Réessaie une fois connecté.",
  limite: "Trop d’essais d’un coup. Attends une minute.",
};
const expliquer = (erreur: unknown) => (erreur instanceof ErreurNotifs && SOUCIS[erreur.code]) || "Ça n’a pas marché. Réessaie dans quelques minutes.";

async function tenter(action: () => Promise<Partial<Notifs>>) {
  changer({ occupe: true, souci: null });
  try {
    changer(await action());
  } catch (erreur) {
    changer({ souci: expliquer(erreur) });
  } finally {
    changer({ occupe: false });
  }
}

/** À l'ouverture : l'élève a pu retirer l'autorisation, et le téléphone oublier l'abonnement. */
export async function verifierNotifs() {
  const reglage = await lireReglage();
  const etat = etatDeLAppareil();
  if (!reglage || etat !== "eteintes" || Notification.permission !== "granted") return changer({ etat });
  changer({ etat: "allumees", reglage });
  const registration = await navigator.serviceWorker.ready;
  if (!await registration.pushManager.getSubscription() && navigator.onLine) await abonner(registration, reglage, false).catch(() => {});
}

/** À appeler directement depuis un appui : sinon, le navigateur refuse de demander l'autorisation. */
export async function allumerNotifs() {
  const permission = Notification.requestPermission();
  await tenter(async () => {
    const reponse = await permission;
    if (reponse !== "granted") return { etat: etatDeLAppareil(), souci: reponse === "denied" ? null : "Sans ton accord, pas de notifs." };
    const reglage = { ...PAR_DEFAUT, reprise: notifs().reglage.reprise };
    await abonner(await navigator.serviceWorker.ready, reglage, true);
    return { etat: "allumees", reglage };
  });
}

export const choisirHeures = (heures: number[]) => tenter(async () => {
  const reglage = await accorder(await navigator.serviceWorker.ready, { heures });
  return reglage ? { reglage } : { etat: "eteintes" };
});

export const eteindreNotifs = () => tenter(async () => {
  await couper();
  await ecrireSiConnecte({ notifs: undefined });
  return { etat: "eteintes", reglage: { ...PAR_DEFAUT, reprise: notifs().reglage.reprise } };
});

async function couper() {
  if (!await lireReglage()) return;
  await desabonner(await navigator.serviceWorker.ready);
  await ranger();
}

/** À la déconnexion. Sans réseau, on n'attend pas : la prochaine tournée verra que plus personne ne répond. */
export async function oublierNotifs() {
  await Promise.race([couper().catch(() => {}), new Promise(resolve => setTimeout(resolve, 2000))]);
  changer({ etat: etatDeLAppareil(), reglage: PAR_DEFAUT, souci: null });
}

/** L'élève est là : la pastille et la notification n'ont plus lieu d'être. */
async function ranger() {
  if ("clearAppBadge" in navigator) await navigator.clearAppBadge().catch(() => {});
  const registration = await navigator.serviceWorker?.getRegistration();
  for (const notification of await registration?.getNotifications({ tag: "sechepas" }) ?? []) notification.close();
}

export async function toutVu() {
  const suivi = await lire<Suivi>("suivi");
  if (suivi && suivi.nonLus.length > 0) await ecrireSiConnecte({ suivi: { ...suivi, nonLus: [] } });
  await ranger();
}

/** Après une synchro dans l'appli : ce qui vient de s'afficher n'est plus une nouveauté. */
export async function suivre(notes: PeriodGrades | undefined, devoirs: Homework[], calendrier: { vacances: Vacances[]; fin: Date }, maintenant: Date) {
  const reprise = calculerReprise(calendrier.vacances, calendrier.fin, maintenant);
  const { suivi } = comparer(await lire<Suivi>("suivi"), recenser(notes, devoirs, maintenant), maintenant);
  // Même notifs éteintes : le jour où il les allume, rien d'ancien ne doit sonner.
  await ecrireSiConnecte({ suivi: { ...suivi, nonLus: [] } });
  if (notifs().etat !== "allumees") return changer({ reglage: { ...notifs().reglage, reprise } });
  const reglage = await accorder(await navigator.serviceWorker.ready, { reprise });
  if (reglage) changer({ reglage });
}
