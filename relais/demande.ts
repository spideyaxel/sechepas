import { isIP } from "node:net";

export interface Demande {
  url: URL;
  methode: "GET" | "POST";
  corps?: string;
}

export const TAILLE_MAX_DEMANDE = 256 * 1024;

// Les seules pages de PRONOTE dont Sèchepas a besoin : l'ouverture de l'espace
// élève, la fiche publique de l'établissement et l'appel de fonctions. Tout le
// reste est refusé.
const PAGE_ELEVE = /\/mobile\.eleve\.html$/;
export const FICHE = /\/InfoMobileApp\.json$/;
const PARAMETRE_FICHE = "?id=0D264427-EEFC-4810-A9E9-346942A862A4";
const APPEL_FONCTION = /\/appelfonction\/6\/\d{1,12}\/[0-9a-fA-F]{1,256}$/;
const PARAMETRES_PAGE = new Set(["fd", "login", "bydlg"]);
const PORTS = new Set(["", "443", "8443"]);
const NOMS_INTERNES = /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|test|example|invalid|onion|arpa)$/;

/** Vérifie une demande venue du site. Renvoie `null` si elle sort des clous. */
export function lireDemande(brut: unknown): Demande | null {
  if (typeof brut !== "object" || brut === null) return null;
  const { url: adresse, methode, corps } = brut as Record<string, unknown>;
  if (typeof adresse !== "string" || adresse.length > 2048) return null;
  if (methode !== "GET" && methode !== "POST") return null;

  let url: URL;
  try {
    url = new URL(adresse);
  } catch {
    return null;
  }

  const hote = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.username || url.password || url.hash) return null;
  if (!PORTS.has(url.port)) return null;
  if (hote.startsWith("[") || isIP(hote) || !hote.includes(".") || hote.endsWith(".")) return null;
  if (NOMS_INTERNES.test(hote)) return null;

  if (methode === "GET") {
    if (corps !== undefined) return null;
    if (FICHE.test(url.pathname)) return url.search === PARAMETRE_FICHE ? { url, methode } : null;
    if (!PAGE_ELEVE.test(url.pathname)) return null;
    for (const nom of url.searchParams.keys()) if (!PARAMETRES_PAGE.has(nom)) return null;
    return { url, methode };
  }

  if (!APPEL_FONCTION.test(url.pathname) || url.search || typeof corps !== "string") return null;
  try {
    const contenu: unknown = JSON.parse(corps);
    if (typeof contenu !== "object" || contenu === null || !("session" in contenu)) return null;
  } catch {
    return null;
  }
  return { url, methode, corps };
}
