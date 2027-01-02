import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from "node:crypto";

/** Là où un téléphone reçoit ses notifications, et de quoi chiffrer pour lui seul. */
export interface Abonnement {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Nos clés : elles prouvent à Apple, Google ou Mozilla que l'envoi vient bien de nous. */
export interface Cles {
  publique: string;
  privee: string;
}

const SITE = "https://sechepas.vercel.app";
// Les seuls services qui livrent des notifications aux navigateurs. Sans cette liste, on nous ferait appeler n'importe quel serveur.
const SERVICES = /^(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
const COURBE = "prime256v1";
const octets = (texte: string) => Buffer.from(texte, "base64url");

/** Vérifie un abonnement envoyé par le site. Renvoie `null` s'il sort des clous. */
export function lireAbonnement(brut: unknown): Abonnement | null {
  if (typeof brut !== "object" || brut === null) return null;
  const { endpoint, p256dh, auth } = brut as Record<string, unknown>;
  if (typeof endpoint !== "string" || typeof p256dh !== "string" || typeof auth !== "string") return null;
  if (endpoint.length > 600 || !URL.canParse(endpoint)) return null;
  const { protocol, host, username, password, hash } = new URL(endpoint);
  if (protocol !== "https:" || !SERVICES.test(host) || username || password || hash) return null;
  if (octets(auth).length !== 16 || octets(p256dh).length !== 65) return null;
  try {
    // Refuse une clé qui n'est pas sur la courbe.
    const essai = createECDH(COURBE);
    essai.generateKeys();
    essai.computeSecret(octets(p256dh));
  } catch {
    return null;
  }
  return { endpoint, p256dh, auth };
}

export function creerCles(): Cles {
  const courbe = createECDH(COURBE);
  courbe.generateKeys();
  // Sans les zéros de tête, une clé sur 256 serait trop courte.
  const privee = Buffer.concat([Buffer.alloc(32), courbe.getPrivateKey()]).subarray(-32);
  return { publique: courbe.getPublicKey("base64url"), privee: privee.toString("base64url") };
}

/** Chiffre le message pour ce téléphone : le service qui le livre ne peut pas le lire (RFC 8291 et 8188). */
export function chiffrer(message: string, { p256dh, auth }: Abonnement, sel = randomBytes(16), serveur = createECDH(COURBE)): Buffer {
  let publique: Buffer;
  try {
    publique = serveur.getPublicKey();
  } catch {
    publique = serveur.generateKeys();
  }
  const telephone = octets(p256dh);
  const deriver = (secret: Buffer, selDerivation: Buffer, info: Buffer | string, taille: number) => Buffer.from(hkdfSync("sha256", secret, selDerivation, info, taille));
  const base = deriver(serveur.computeSecret(telephone), octets(auth), Buffer.concat([Buffer.from("WebPush: info\0"), telephone, publique]), 32);
  const chiffre = createCipheriv("aes-128-gcm", deriver(base, sel, "Content-Encoding: aes128gcm\0", 16), deriver(base, sel, "Content-Encoding: nonce\0", 12));
  const taille = Buffer.alloc(4);
  taille.writeUInt32BE(4096);
  // L'octet 2 marque la fin du message.
  return Buffer.concat([sel, taille, Buffer.from([publique.length]), publique, chiffre.update(message, "utf8"), chiffre.update(Buffer.from([2])), chiffre.final(), chiffre.getAuthTag()]);
}

/** La signature demandée par les services de livraison (RFC 8292). */
export function signer(endpoint: string, { publique, privee }: Cles, maintenant = Date.now()): string {
  const json = (objet: object) => Buffer.from(JSON.stringify(objet)).toString("base64url");
  const corps = `${json({ typ: "JWT", alg: "ES256" })}.${json({ aud: new URL(endpoint).origin, exp: Math.floor(maintenant / 1000) + 12 * 3600, sub: SITE })}`;
  const point = octets(publique);
  const cle = createPrivateKey({
    format: "jwk",
    key: { kty: "EC", crv: "P-256", d: privee, x: point.subarray(1, 33).toString("base64url"), y: point.subarray(33).toString("base64url") },
  });
  return `vapid t=${corps}.${sign("sha256", Buffer.from(corps), { key: cle, dsaEncoding: "ieee-p1363" }).toString("base64url")}, k=${publique}`;
}

export interface Message {
  titre: string;
  texte: string;
  /** « point » : le téléphone va voir PRONOTE, puis remplace ce texte. « bienvenue » : tel quel. */
  type: "point" | "bienvenue";
}

/**
 * Le message suit le format déclaratif d'Apple : si le service worker n'a pas le
 * temps de répondre, l'iPhone affiche ce texte-ci au lieu de nous couper les
 * notifications. Les autres navigateurs le lisent comme un message ordinaire.
 */
export const ecrireMessage = ({ titre, texte, type }: Message) => JSON.stringify({
  web_push: 8030,
  mutable: true,
  notification: { title: titre, body: texte, navigate: `${SITE}/`, lang: "fr", dir: "ltr", tag: "sechepas", silent: type === "point", data: { type } },
});

/** Envoie un message. Renvoie la réponse du service : 201 livré ou en route, 404 ou 410 plus personne au bout. */
export async function pousser(abonnement: Abonnement, message: Message, cles: Cles): Promise<number> {
  const reponse = await fetch(abonnement.endpoint, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: signer(abonnement.endpoint, cles),
      "Content-Type": "application/octet-stream",
      "Content-Encoding": "aes128gcm",
      // Un téléphone éteint trois heures n'a plus besoin du point d'hier soir. « Topic » : le dernier message remplace le précédent.
      TTL: String(3 * 3600),
      Topic: "sechepas",
      Urgency: "high",
    },
    body: new Uint8Array(chiffrer(ecrireMessage(message), abonnement)),
  });
  await reponse.body?.cancel();
  return reponse.status;
}
