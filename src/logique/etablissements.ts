/**
 * Trouve l'adresse PRONOTE d'un établissement à partir d'une ville : l'annuaire
 * des communes de l'État donne la position, celui de PRONOTE les établissements
 * autour. Les deux sont publics et répondent directement au navigateur.
 */
import { formatSchoolName } from "@/utils/format/formatSchoolName";
import { customFetcher } from "@/utils/pronote/fetcher";

export interface Commune { nom: string; codePostal: string; lat: number; lon: number }
export interface Etablissement { nom: string; codePostal: string; url: string }

const COMMUNES = "https://geo.api.gouv.fr/communes";
const ANNUAIRE = "https://www.index-education.com/swie/geoloc.php";

async function demander(url: string, options: RequestInit): Promise<unknown> {
  const reponse = await fetch(url, { ...options, credentials: "omit" });
  if (!reponse.ok) throw new Error("annuaire");
  return reponse.json();
}

export async function chercherCommunes(texte: string, signal?: AbortSignal): Promise<Commune[]> {
  const parCode = /^\d+$/.test(texte);
  if (texte.length < 2 || (parCode && texte.length !== 5)) return [];
  const parametres = new URLSearchParams({ [parCode ? "codePostal" : "nom"]: texte, fields: "nom,centre,codesPostaux", limit: "6", ...(!parCode && { boost: "population" }) });
  const communes = await demander(`${COMMUNES}?${parametres}`, { signal }) as { nom: string; centre?: { coordinates: [number, number] }; codesPostaux?: string[] }[];
  return communes.flatMap(({ nom, centre, codesPostaux = [] }) => centre
    ? [{ nom, codePostal: parCode ? texte : codesPostaux[0] ?? "", lat: centre.coordinates[1], lon: centre.coordinates[0] }]
    : []);
}

/** Une adresse de PRONOTE en HTTPS, sans la page ni les paramètres. `null` si ça n'y ressemble pas. */
function nettoyer(adresse: string): string | null {
  if (!URL.canParse(adresse)) return null;
  const url = new URL(adresse);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
  return `https://${url.host}${url.pathname.replace(/\/[^/]*\.html$/, "").replace(/\/+$/, "")}`;
}

// L'annuaire écrit tout en capitales, sans accents.
const nommer = (nom: string) => formatSchoolName(nom).replace(/\bCollege\b/, "Collège").replace(/\bLycee\b/, "Lycée");

export async function chercherEtablissements({ lat, lon }: Commune, signal?: AbortSignal): Promise<Etablissement[]> {
  const lignes = await demander(ANNUAIRE, {
    method: "POST",
    body: new URLSearchParams({ data: JSON.stringify({ nomFonction: "geoLoc", lat: String(lat), long: String(lon) }) }),
    signal,
  }) as { url: string; nomEtab: string; lat: string; long: string; cp: string }[];
  // À cette échelle, la Terre est plate : seul l'ordre compte.
  const eloignement = (ligne: { lat: string; long: string }) =>
    (Number(ligne.lat) - lat) ** 2 + ((Number(ligne.long) - lon) * Math.cos(lat * Math.PI / 180)) ** 2;
  return (Array.isArray(lignes) ? lignes : [])
    .toSorted((a, b) => eloignement(a) - eloignement(b))
    .flatMap(({ url, nomEtab, cp }) => {
      const adresse = nettoyer(url);
      return adresse ? [{ nom: nommer(nomEtab), codePostal: cp, url: adresse }] : [];
    });
}

/** Pour les établissements absents de l'annuaire : l'adresse de leur PRONOTE, collée telle quelle. */
export function depuisAdresse(texte: string): Etablissement | null {
  if (!/^https?:\/\/\S*pronote/i.test(texte.trim())) return null;
  const url = nettoyer(texte.trim());
  return url ? { nom: new URL(url).host, codePostal: "", url } : null;
}

/** Sans accents, tirets ni majuscules, pour comparer ce que l'élève tape. */
const simplifier = (texte: string) =>
  texte.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/gi, " ").trim().toLowerCase();

export function filtrer(liste: Etablissement[], recherche: string): Etablissement[] {
  const mots = simplifier(recherche).split(" ");
  return liste.filter(({ nom, codePostal }) => {
    const cible = `${simplifier(nom)} ${codePostal}`;
    return mots.every(mot => cible.includes(mot));
  });
}

/**
 * La version ordinateur de l'espace élève, la seule qui ait le QR code. Sans
 * « fd=1 », PRONOTE renvoie les téléphones vers sa version mobile. Si
 * l'établissement passe par un ENT, PRONOTE y envoie d'abord l'élève.
 */
export const pageAvecQr = ({ url }: Etablissement) => `${url}/eleve.html?fd=1`;

// Les ENT Edifice (ex-NEO), d'après le code libre d'edificeio/entcore et pronotepy.
const EDIFICE = new RegExp(`^(${[
  "ent.ecollege78.fr", "ent77.seine-et-marne.fr", "ent.iledefrance.fr", "ent.parisclassenumerique.fr", "mon.lyceeconnecte.fr",
  "www.moncollege-ent.essonne.fr", "monecole-ent.essonne.fr", "moncollege-ent.var.fr", "ent.l-educdenormandie.fr", "enthdf.fr",
  "www.eduprovence.fr", "www.aucollege84.vaucluse.fr", "ent04.fr", "ent.colleges05.fr", "ent.leia.corsica", "karukera.ac-guadeloupe.fr",
  "wilapa-guyane.com", "colibri.ac-martinique.fr", "ariane57.moselle-education.fr", "panda.vosges.fr", "nati.pf",
].map(hote => hote.replaceAll(".", "\\.")).join("|")}|[a-z0-9-]+\\.(edifice\\.io|opendigitaleducation\\.com))$`);

/**
 * L'adresse qui connecte l'élève à son ENT puis l'amène à la page du QR code.
 *
 * Les ENT Edifice enchaînent des redirections dont certaines, comme sur l'ENT 78,
 * passent par du HTTP : l'iPhone s'arrête alors sur « Cette connexion n'est pas
 * sécurisée ». Ouvrir directement leur page de connexion, avec l'adresse de
 * retour en HTTPS, évite tout ça. Pour les autres, `null` : le lien de PRONOTE
 * suffit.
 */
export function pageConnexion(entree: string): string | null {
  if (!URL.canParse(entree)) return null;
  const { hostname, pathname, searchParams } = new URL(entree);
  const service = searchParams.get("service");
  if (!service || !EDIFICE.test(hostname)) return null;
  const retour = `https://${hostname}${pathname}?service=${encodeURIComponent(service)}`;
  return `https://${hostname}/auth/login?callback=${encodeURIComponent(retour)}`;
}

/** Demande à PRONOTE, par le relais, à quel ENT il renvoie. */
export async function trouverConnexion(etablissement: Etablissement): Promise<string | null> {
  return pageConnexion((await customFetcher({ url: new URL(pageAvecQr(etablissement)) })).content);
}

/** Quatre chiffres différents, faciles à recopier. */
export function creerCode(): string {
  const chiffres = [..."123456789"];
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), hasard => chiffres.splice(hasard % chiffres.length, 1)[0]).join("");
}
