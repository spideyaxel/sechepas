import { request } from "node:https";
import type { Readable } from "node:stream";
import { createGunzip, createInflate } from "node:zlib";

import type { Adresse } from "./adresses.js";
import { type Demande, ENTREE } from "./demande.js";

export interface Reponse {
  statut: number;
  contenu: string;
  /** Où le serveur renvoie. Jamais suivi. */
  vers?: string;
}

const DELAI_MS = 15_000;
// Vercel plafonne une réponse de fonction à 4,5 Mo.
const TAILLE_MAX_REPONSE = 4 * 1024 * 1024;

// PRONOTE n'ouvre l'espace mobile qu'à son appli. Même valeur que Papillon.
const NAVIGATEUR =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 PRONOTE Mobile APP Version/2.0.11";

// À l'entrée, on se présente comme le navigateur de l'élève, pas comme l'appli.
const SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";

/** Envoie la demande à l'adresse déjà vérifiée. Ne suit aucune redirection. */
export function envoyer(demande: Demande, adresse: Adresse): Promise<Reponse> {
  const { url, methode, corps = "" } = demande;
  const entree = ENTREE.test(url.pathname);

  return new Promise((resolve, reject) => {
    const requete = request(
      {
        host: url.hostname,
        servername: url.hostname,
        port: url.port || 443,
        path: url.pathname + url.search,
        method: methode,
        lookup: (_hote, options, retour) => {
          if (options.all) retour(null, [adresse]);
          else retour(null, adresse.address, adresse.family);
        },
        headers: {
          "User-Agent": entree ? SAFARI : NAVIGATEUR,
          "Accept-Encoding": "gzip, deflate",
          ...(entree ? {} : methode === "GET"
            ? { Cookie: "appliMobile=1" }
            : { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(corps) }),
        },
        signal: AbortSignal.timeout(DELAI_MS),
      },
      reponse => {
        const encodage = reponse.headers["content-encoding"];
        const flux: Readable =
          encodage === "gzip" ? reponse.pipe(createGunzip())
          : encodage === "deflate" ? reponse.pipe(createInflate())
          : reponse;
        const morceaux: Buffer[] = [];
        let taille = 0;

        reponse.on("error", reject);
        flux.on("error", reject);
        flux.on("data", (morceau: Buffer) => {
          taille += morceau.length;
          if (taille > TAILLE_MAX_REPONSE) {
            requete.destroy();
            reject(new Error("trop-gros"));
            return;
          }
          morceaux.push(morceau);
        });
        flux.on("end", () => resolve({
          statut: reponse.statusCode ?? 502,
          contenu: Buffer.concat(morceaux).toString("utf8"),
          vers: reponse.headers.location,
        }));
      }
    );
    requete.on("error", reject);
    requete.end(corps);
  });
}
