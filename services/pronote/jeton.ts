import { createSessionHandle, type SessionHandle } from "@blockshub/pawnote-lts";
import forge from "node-forge";
import { inflateRaw } from "pako";

import { customFetcher } from "@/utils/pronote/fetcher";

/** La réponse de PRONOTE à « Authentification », ou `null` si on n'arrive pas à la lire. Mêmes étapes que Pawnote. */
function lireReponse({ information }: SessionHandle, contenu: string): Record<string, unknown> | null {
  const empreinte = (texte: string) => forge.md.md5.create().update(texte).digest();
  try {
    let corps: unknown = (JSON.parse(contenu) as { dataSec?: unknown }).dataSec;
    if (!information.skipEncryption) {
      const dechiffreur = forge.cipher.createDecipher("AES-CBC", empreinte(information.aesKey));
      dechiffreur.start({ iv: empreinte(information.aesIV) });
      dechiffreur.update(forge.util.createBuffer(forge.util.hexToBytes(corps as string)));
      if (!dechiffreur.finish()) return null;
      corps = information.skipCompression ? dechiffreur.output.toString() : dechiffreur.output.toHex();
    }
    if (!information.skipCompression) {
      corps = inflateRaw(Uint8Array.from(forge.util.hexToBytes(corps as string), lettre => lettre.charCodeAt(0)), { to: "string" });
    }
    if (typeof corps === "string") corps = JSON.parse(corps);
    return (corps as { data: Record<string, unknown> }).data;
  } catch {
    return null;
  }
}

/**
 * Une session qui met le prochain jeton à l'abri dès qu'il arrive.
 *
 * Un jeton ne sert qu'une fois : PRONOTE en donne un nouveau en répondant à
 * « Authentification ». Pawnote ne le rend qu'après une demande de plus. Si
 * l'appli est fermée entre les deux, le jeton est perdu et l'élève doit refaire
 * un QR code. Un service worker peut être coupé à tout moment : pour lui, ce
 * n'est pas un cas rare.
 */
export function creerSession(garderJeton: (jeton: string) => Promise<void>, engager?: () => void): SessionHandle {
  const session: SessionHandle = createSessionHandle(async demande => {
    const identification = typeof demande.content === "string" && /"id":"Authentification"/.test(demande.content);
    if (identification) engager?.();
    const reponse = await customFetcher(demande);
    const recu = identification ? lireReponse(session, reponse.content) : null;
    // Avec une double authentification en cours, ce jeton-là n'est pas encore le bon.
    if (typeof recu?.jetonConnexionAppliMobile === "string" && !recu.actionsDoubleAuth) await garderJeton(recu.jetonConnexionAppliMobile);
    return reponse;
  });
  return session;
}
