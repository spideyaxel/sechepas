/**
 * Relais entre le site et PRONOTE.
 *
 * Un navigateur n'a pas le droit d'appeler PRONOTE depuis un autre site (CORS)
 * ni d'imiter l'appli mobile. Le relais transmet donc la demande, et rien
 * d'autre : il voit passer les messages et n'en retient rien. Tout l'état
 * PRONOTE (numéro de session, clé AES, compteur) vit dans le navigateur de
 * l'élève, donc deux demandes peuvent tomber sur deux instances sans se gêner.
 *
 * Rien n'est écrit : ni base, ni fichier, ni journal. Seule exception, un
 * compteur anonyme qui s'efface en une minute, pour limiter les abus. Ne pas ajouter de
 * console.log ici, même pour déboguer.
 */
import { type Adresse, resoudreAdressePublique } from "./adresses.js";
import { type Demande, FICHE, lireDemande, TAILLE_MAX_DEMANDE } from "./demande.js";
import { envoyer, type Reponse } from "./envoi.js";
import { type Carnet, creerLimite } from "./limite.js";

export type CodeRelais = "origine" | "demande" | "adresse" | "limite" | "injoignable" | "pas-pronote";

export interface Outils {
  resoudre: (hote: string) => Promise<Adresse | null>;
  envoyer: (demande: Demande, adresse: Adresse) => Promise<Reponse>;
  /** Demandes par minute et par IP. Large : tout un lycée peut partager une IP. */
  parIp: number;
  /** Pour compter entre instances. Sans lui, chacune compte seule. */
  carnet?: Carnet;
}

const ENTETES = { "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" };
const TRACES_DE_PRONOTE = /pronote|index.{0,3}ducation|adresse IP|site n'est pas disponible|momentan/i;

/** De la fiche d'un établissement, seule l'adresse de son ENT sert. Le reste s'arrête ici. */
function lireEnt(contenu: string): string | null {
  try {
    const { espaces, CAS } = JSON.parse(contenu);
    if (!Array.isArray(espaces)) return null;
    return CAS?.actif === true && typeof CAS.casURL === "string" ? CAS.casURL : "";
  } catch {
    return null;
  }
}

const refuser = (statut: number, code: CodeRelais) =>
  new Response(JSON.stringify({ erreur: code }), { status: statut, headers: ENTETES });

function vientDuSite(requete: Request): boolean {
  const hote = requete.headers.get("host");
  const origine = requete.headers.get("origin");
  if (!hote || !origine || !URL.canParse(origine) || new URL(origine).host !== hote) return false;
  const site = requete.headers.get("sec-fetch-site");
  return (site === null || site === "same-origin") && requete.headers.get("x-sechepas") === "1";
}

export function creerRelais(outils: Partial<Outils> = {}) {
  const { resoudre, envoyer: transmettre, parIp, carnet }: Outils = {
    resoudre: resoudreAdressePublique, envoyer, parIp: 300, ...outils,
  };
  const passe = creerLimite(parIp, carnet);

  return async (requete: Request): Promise<Response> => {
    if (!vientDuSite(requete)) return refuser(403, "origine");
    // Posé par Vercel : le visiteur ne peut pas le falsifier.
    if (!await passe(requete.headers.get("x-real-ip") ?? "inconnue")) return refuser(429, "limite");

    let demande: Demande | null = null;
    try {
      const texte = await requete.text();
      if (texte.length <= TAILLE_MAX_DEMANDE) demande = lireDemande(JSON.parse(texte));
    } catch {
      // JSON illisible : même refus que pour une demande invalide.
    }
    if (!demande) return refuser(400, "demande");

    try {
      const adresse = await resoudre(demande.url.hostname);
      if (!adresse) return refuser(403, "adresse");
      const reponse = await transmettre(demande, adresse);
      if (FICHE.test(demande.url.pathname)) {
        const ent = lireEnt(reponse.contenu);
        if (ent === null) return refuser(502, "pas-pronote");
        return new Response(JSON.stringify({ statut: reponse.statut, contenu: ent }), { status: 200, headers: ENTETES });
      }
      if (demande.methode === "GET" && !TRACES_DE_PRONOTE.test(reponse.contenu)) return refuser(502, "pas-pronote");
      return new Response(JSON.stringify(reponse), { status: 200, headers: ENTETES });
    } catch {
      // L'erreur d'origine peut contenir l'adresse appelée : elle s'arrête ici.
      return refuser(502, "injoignable");
    }
  };
}
