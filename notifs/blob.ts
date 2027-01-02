import { del, get, list, put } from "@vercel/blob";

import type { Magasin } from "./fiches.js";

/** Le rangement en ligne : un Vercel Blob privé, lisible seulement par nos fonctions. */
export const magasinBlob: Magasin = {
  async lister(dossier) {
    const fichiers: { pathname: string; uploadedAt: Date }[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: dossier, cursor });
      fichiers.push(...page.blobs);
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return fichiers.sort((a, b) => a.uploadedAt.getTime() - b.uploadedAt.getTime()).map(({ pathname }) => pathname);
  },
  async lire(chemin) {
    const fichier = await get(chemin, { access: "private", useCache: false });
    return fichier?.stream ? new Response(fichier.stream).text() : null;
  },
  ecrire: (chemin, contenu, remplacer = false) =>
    put(chemin, contenu, { access: "private", contentType: "text/plain", addRandomSuffix: false, allowOverwrite: remplacer }),
  effacer: chemins => del(chemins),
};
