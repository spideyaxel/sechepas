/** L'abonnement aux notifications, vu du téléphone. Sert à la page et au service worker. */
import type { CodeNotifs } from "@/notifs";

import { ecrireSiConnecte, lire } from "../stockage";
import { type Avis, JAMAIS } from "./nouveautes";

export interface Reglage {
  heures: number[];
  /** Pas de réveil avant ce jour. Vide : pas de pause. */
  reprise: string;
}

export class ErreurNotifs extends Error {
  constructor(public readonly code: CodeNotifs | "hors-ligne") {
    super(code);
    this.name = "ErreurNotifs";
  }
}

const decrire = (abonnement: PushSubscription) => {
  const { endpoint, keys } = abonnement.toJSON();
  return { endpoint, p256dh: keys?.p256dh, auth: keys?.auth };
};

async function demander(method: "POST" | "PUT" | "DELETE", corps: object): Promise<{ cle?: string }> {
  const reponse = await fetch("/api/notifs", {
    method,
    headers: { "Content-Type": "application/json", "X-Sechepas": "1" },
    body: JSON.stringify(corps),
    cache: "no-store",
    credentials: "omit",
    // Une déconnexion doit arriver même si l'appli se ferme aussitôt.
    keepalive: method === "DELETE",
  }).catch(() => { throw new ErreurNotifs("hors-ligne"); });
  const resultat = await reponse.json().catch(() => null);
  if (!reponse.ok) throw new ErreurNotifs(resultat?.erreur ?? "indisponible");
  return resultat;
}

export const afficher = (registration: ServiceWorkerRegistration, { titre, texte, page, discret }: Avis) => registration.showNotification(titre, {
  body: texte, lang: "fr", dir: "ltr", icon: "/icones/icone-192.png", badge: "/icones/badge.png",
  // Une seule notification à la fois : la nouvelle remplace l'ancienne.
  tag: "sechepas", renotify: !discret, silent: discret, data: { page },
  // Exigé par les iPhone récents, ignoré ailleurs.
  navigate: new URL(page, location.origin).href,
} as NotificationOptions);

export const lireReglage = () => lire<Reglage>("notifs");

/** Note qu'un réveil vient d'arriver : si plus rien ne vient pendant des jours, c'est que l'abonnement est mort. */
export const noterReveil = () => ecrireSiConnecte({ reveil: Date.now() });

/** Abonne cet appareil. Avec `bienvenue`, une première notification part tout de suite : on sait que ça marche. */
export async function abonner(registration: ServiceWorkerRegistration, reglage: Reglage, bienvenue: boolean): Promise<void> {
  const { cle } = await demander("POST", {});
  await (await registration.pushManager.getSubscription())?.unsubscribe();
  const abonnement = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle });
  await demander("PUT", { abonnement: decrire(abonnement), reglage, bienvenue });
  await ecrireSiConnecte({ notifs: reglage, reveil: Date.now() });
}

/** Change les heures ou la pause. Ne dérange le serveur que si quelque chose change. */
export async function accorder(registration: ServiceWorkerRegistration, changement: Partial<Reglage>): Promise<Reglage | undefined> {
  const avant = await lireReglage();
  if (!avant) return undefined;
  const reglage = { ...avant, ...changement };
  if (JSON.stringify(reglage) === JSON.stringify(avant)) return avant;
  const abonnement = await registration.pushManager.getSubscription();
  if (!abonnement) return avant;
  // Plus aucun réveil prévu : le serveur n'a aucune raison de garder ce téléphone. Il le retrouvera à la reprise.
  if (reglage.reprise === JAMAIS) await demander("DELETE", { abonnement: decrire(abonnement), reglage: avant });
  else await demander("PUT", { abonnement: decrire(abonnement), reglage, avant });
  await ecrireSiConnecte({ notifs: reglage });
  return reglage;
}

/** Oublie cet appareil : ici, chez nous et chez le service de livraison. */
export async function desabonner(registration: ServiceWorkerRegistration): Promise<void> {
  const reglage = await lireReglage();
  const abonnement = await registration.pushManager.getSubscription();
  if (abonnement && reglage) await demander("DELETE", { abonnement: decrire(abonnement), reglage }).catch(() => {});
  // Même si notre serveur n'a rien reçu : la prochaine tournée verra que plus personne ne répond.
  await abonnement?.unsubscribe();
}
