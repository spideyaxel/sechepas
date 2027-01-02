/**
 * Les notifications.
 *
 * Le serveur ne sait pas ce qu'il y a dans PRONOTE et ne peut pas aller voir :
 * les clés ne quittent pas le téléphone. Il se contente de réveiller les
 * téléphones aux heures choisies. C'est le téléphone, réveillé, qui interroge
 * PRONOTE, compare et écrit la notification.
 *
 * Il retient donc deux choses : l'adresse de livraison donnée par Apple, Google
 * ou Mozilla, et les heures. Aucun journal. Ne pas ajouter de console.log ici.
 */
import { type Abonnement, type Cles, creerCles, lireAbonnement, type Message, pousser as envoyer } from "./envoi.js";
import { cheminDe, lireChemin, lireReglage, type Magasin, toutesLesFiches } from "./fiches.js";
import { HEURE_DU_DIMANCHE } from "./heures.js";

export type { Magasin } from "./fiches.js";
export type CodeNotifs = "origine" | "limite" | "demande" | "indisponible";

export interface Outils {
  magasin: Magasin;
  /** Dit si cette adresse IP peut encore demander quelque chose. */
  passe: (ip: string) => Promise<boolean>;
  vientDuSite: (requete: Request) => boolean;
  /** Finit un travail après avoir répondu. */
  apres: (travail: Promise<unknown>) => void;
  pousser?: typeof envoyer;
  attendre?: (ms: number) => Promise<unknown>;
  maintenant?: () => Date;
}

const ENTETES = { "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" };
const TAILLE_MAX = 4096;
const CLES = "cles/vapid.json";
const PARTIS = [404, 410];
// Un abonnement tout neuf met parfois plusieurs secondes à être connu partout chez Google : d'ici là, il répond « parti ».
const PAUSES_MS = [0, 1000, 2000, 4000, 8000, 12_000];

const repondre = (statut: number, corps: object) => new Response(JSON.stringify(corps), { status: statut, headers: ENTETES });
const refuser = (statut: number, erreur: CodeNotifs) => repondre(statut, { erreur });

/** Nos clés d'envoi, fabriquées par le serveur à la première demande. Personne ne les voit passer. */
function creerTrousseau(magasin: Magasin) {
  let cles: Promise<Cles> | null = null;
  const connues = async () => {
    const texte = await magasin.lire(CLES);
    return texte && JSON.parse(texte) as Cles;
  };
  const chercher = async (): Promise<Cles> => {
    const deja = await connues();
    if (deja) return deja;
    const neuves = creerCles();
    try {
      await magasin.ecrire(CLES, JSON.stringify(neuves));
      return neuves;
    } catch (erreur) {
      // Une autre instance a pu être plus rapide : ce sont alors les siennes qui comptent.
      const autres = await connues();
      if (autres) return autres;
      throw erreur;
    }
  };
  return () => (cles ??= chercher().catch(erreur => {
    cles = null;
    throw erreur;
  }));
}

const enHeures = (heures: number[]) => heures.map(heure => `${heure}\u00a0h`).join(", ").replace(/, ([^,]+)$/, " et $1");

/** Le guichet du site : donner la clé publique, inscrire un téléphone, le désinscrire. */
export function creerNotifs({ magasin, passe, vientDuSite, apres, pousser = envoyer, attendre = ms => new Promise(resolve => setTimeout(resolve, ms)) }: Outils) {
  const trousseau = creerTrousseau(magasin);

  /** La première notification. Si elle n'arrive jamais, rien de grave : la fiche est rangée, la tournée du soir fera foi. */
  async function saluer(abonnement: Abonnement, heures: number[]) {
    const message: Message = { type: "bienvenue", titre: "Notifs branchées", texte: `Je passe voir PRONOTE vers ${enHeures(heures)}, et je te dis ce qu’il y a de neuf.` };
    for (const pause of PAUSES_MS) {
      await attendre(pause);
      if (!PARTIS.includes(await pousser(abonnement, message, await trousseau()).catch(() => 404))) return;
    }
  }

  async function inscrire(brut: Record<string, unknown>): Promise<Response> {
    const abonnement = lireAbonnement(brut.abonnement);
    const reglage = lireReglage(brut.reglage);
    if (!abonnement || !reglage) return refuser(400, "demande");
    const chemin = cheminDe({ abonnement, ...reglage });
    await magasin.ecrire(chemin, "-", true);
    const avant = lireReglage(brut.avant);
    const ancien = avant && cheminDe({ abonnement, ...avant });
    if (ancien && ancien !== chemin) await magasin.effacer([ancien]);
    if (brut.bienvenue === true) apres(saluer(abonnement, reglage.heures));
    return repondre(200, { ok: true });
  }

  async function desinscrire(brut: Record<string, unknown>): Promise<Response> {
    const abonnement = lireAbonnement(brut.abonnement);
    const reglage = lireReglage(brut.reglage);
    if (!abonnement || !reglage) return refuser(400, "demande");
    await magasin.effacer([cheminDe({ abonnement, ...reglage })]);
    return repondre(200, { ok: true });
  }

  return async (requete: Request): Promise<Response> => {
    if (!vientDuSite(requete)) return refuser(403, "origine");
    if (!await passe(requete.headers.get("x-real-ip") ?? "inconnue")) return refuser(429, "limite");
    let brut: unknown = null;
    try {
      const texte = await requete.text();
      if (texte.length <= TAILLE_MAX) brut = JSON.parse(texte);
    } catch {
      // JSON illisible : même refus que pour une demande invalide.
    }
    if (typeof brut !== "object" || brut === null) return refuser(400, "demande");
    try {
      // Un POST, parce qu'un navigateur ne dit pas d'où vient un simple GET.
      if (requete.method === "POST") return repondre(200, { cle: (await trousseau()).publique });
      if (requete.method === "PUT") return await inscrire(brut as Record<string, unknown>);
      if (requete.method === "DELETE") return await desinscrire(brut as Record<string, unknown>);
      return refuser(405, "demande");
    } catch {
      return refuser(503, "indisponible");
    }
  };
}

/** L'heure et la date à Paris, quel que soit l'endroit où tourne le serveur. */
function aParis(quand: Date) {
  const morceaux = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", weekday: "short",
  }).formatToParts(quand).map(({ type, value }) => [type, value]));
  return { heure: Number(morceaux.hour), dimanche: morceaux.weekday === "Sun", date: `${morceaux.year}-${morceaux.month}-${morceaux.day}` };
}

const POINT: Message = { type: "point", titre: "Le point PRONOTE", texte: "Ouvre Sèchepas pour voir s’il y a du nouveau." };
const LOT = 40;

/** La tournée : réveille tous les téléphones qui ont choisi cette heure, et oublie ceux qui n'existent plus. */
export function creerReveil({ magasin, pousser = envoyer, maintenant = () => new Date() }: Pick<Outils, "magasin" | "pousser" | "maintenant">) {
  const trousseau = creerTrousseau(magasin);
  return async (): Promise<{ reveilles: number; partis: number }> => {
    const { heure, dimanche, date } = aParis(maintenant());
    const aEffacer: string[] = [];
    const fiches = new Map<string, { chemin: string; fiche: NonNullable<ReturnType<typeof lireChemin>> }>();
    for (const chemin of await toutesLesFiches(magasin)) {
      const fiche = lireChemin(chemin);
      if (!fiche) {
        aEffacer.push(chemin);
        continue;
      }
      // Deux fiches pour un même téléphone : la plus récente gagne.
      const double = fiches.get(fiche.qui);
      if (double) aEffacer.push(double.chemin);
      fiches.set(fiche.qui, { chemin, fiche });
    }

    const aReveiller = [...fiches.values()].filter(({ fiche }) =>
      fiche.reprise <= date && (dimanche ? heure === HEURE_DU_DIMANCHE : fiche.heures.includes(heure)));
    let reveilles = 0;
    for (let i = 0; i < aReveiller.length; i += LOT) {
      await Promise.all(aReveiller.slice(i, i + LOT).map(async ({ chemin, fiche }) => {
        const statut = await pousser(fiche.abonnement, POINT, await trousseau()).catch(() => 0);
        if (PARTIS.includes(statut)) aEffacer.push(chemin);
        else if (statut >= 200 && statut < 300) reveilles++;
      }));
    }
    if (aEffacer.length > 0) await magasin.effacer(aEffacer);
    return { reveilles, partis: aEffacer.length };
  };
}
