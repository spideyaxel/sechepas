/**
 * Le service worker. Il garde l'appli lisible hors ligne, reçoit les captures
 * partagées depuis Android et, quand le serveur le réveille, va voir PRONOTE.
 */
import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, createHandlerBoundToURL, type PrecacheEntry, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";

import { accorder } from "./logique/abonnement";
import type { Avis } from "./logique/nouveautes";
import { faireLePoint } from "./point";

// TypeScript ne sait pas mélanger les types d'une page et ceux d'un service worker : voici ceux dont on se sert.
interface Etendu extends Event { waitUntil: (travail: Promise<unknown>) => void }
interface Recu extends Etendu { data: { json: () => unknown } | null; notification?: Notification }
interface Clic extends Etendu { notification: Notification }
interface Fenetre { focus: () => Promise<unknown>; postMessage: (message: unknown) => void }
declare const self: {
  __WB_MANIFEST: (string | PrecacheEntry)[];
  registration: ServiceWorkerRegistration;
  clients: { matchAll: (options: object) => Promise<Fenetre[]>; openWindow: (adresse: string) => Promise<unknown> };
  skipWaiting: () => Promise<void>;
  addEventListener: {
    (nom: "push", suite: (evenement: Recu) => void): void;
    (nom: "notificationclick", suite: (evenement: Clic) => void): void;
  };
};

// Sans ça, une nouvelle version attend que tous les onglets soient fermés.
void self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
registerRoute(new NavigationRoute(createHandlerBoundToURL("/index.html"), { denylist: [/^\/api\//] }));

// Sur Android, « Partager » une capture vers Sèchepas arrive ici. Elle reste sur l'appareil : la page la lit, puis l'efface.
registerRoute(({ url }) => url.pathname === "/partage", async ({ request }) => {
  const image = (await request.formData()).get("image");
  if (image instanceof File) await (await caches.open("partage")).put("/partage/image", new Response(image));
  return Response.redirect("/connexion?partage", 303);
}, "POST");

// -------------------------------------------------------------- Notifications

// Safari coupe un service worker 10 secondes après l'avoir réveillé. Les autres sont plus patients.
const PRESSE = !/(Chrome|Firefox)\//.test(navigator.userAgent);
const [DELAI_MS, DERNIER_MOMENT_MS] = PRESSE ? [8000, 4500] : [25_000, 15_000];

interface Message { title?: string; body?: string; data?: { type?: string } }

/** Ce que le serveur a envoyé. Un iPhone récent le donne déjà mis en forme. */
function lireMessage(evenement: Recu): Message {
  if (evenement.notification) return evenement.notification;
  try {
    return (evenement.data?.json() as { notification?: Message }).notification ?? {};
  } catch {
    return {};
  }
}

const afficher = ({ titre, texte, page, discret }: Avis) => self.registration.showNotification(titre, {
  body: texte, lang: "fr", dir: "ltr", icon: "/icones/icone-192.png", badge: "/icones/badge.png",
  // Une seule notification à la fois : la nouvelle remplace l'ancienne.
  tag: "sechepas", renotify: !discret, silent: discret, data: { page },
  // Exigé par les iPhone récents, ignoré ailleurs.
  navigate: new URL(page, location.origin).href,
} as NotificationOptions);

async function reveiller(evenement: Recu): Promise<void> {
  const debut = Date.now();
  const { title, body, data } = lireMessage(evenement);
  const secours: Avis = { titre: title ?? "Le point PRONOTE", texte: body ?? "Ouvre Sèchepas pour voir s’il y a du nouveau.", page: "/", discret: data?.type !== "bienvenue" };
  if (data?.type === "bienvenue") return void await afficher(secours);

  const point = await Promise.race([
    faireLePoint(new Date(), () => {
      // Trop tard pour se connecter : coupé au milieu, on perdrait le jeton et l'élève devrait refaire un QR code.
      if (Date.now() - debut > DERNIER_MOMENT_MS) throw new Error("trop tard");
    }).catch(() => null),
    new Promise<null>(resolve => setTimeout(resolve, DELAI_MS, null)),
  ]);
  await afficher(point?.avis ?? secours);
  if (!point?.avis) return;
  await Promise.all([
    "setAppBadge" in navigator && navigator.setAppBadge(point.nonLus),
    point.reprise !== undefined && accorder(self.registration, { reprise: point.reprise }),
  ]).catch(() => { /* La pastille et la pause attendront la prochaine ouverture. */ });
}

self.addEventListener("push", evenement => evenement.waitUntil(reveiller(evenement)));

self.addEventListener("notificationclick", evenement => {
  evenement.notification.close();
  const page = (evenement.notification.data as { page?: string } | null)?.page ?? "/";
  evenement.waitUntil((async () => {
    const [fenetre] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (!fenetre) return self.clients.openWindow(page);
    fenetre.postMessage({ aller: page });
    return fenetre.focus();
  })());
});
