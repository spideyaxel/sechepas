import { getCache } from "@vercel/functions";

import type { Carnet } from "./limite.js";

/** Le carnet partagé entre les instances : le Runtime Cache de Vercel. Une page s'efface au bout d'une minute. */
export const carnet = (nom: string): Carnet => ({
  lire: async cle => (await getCache({ namespace: nom }).get(cle)) as Record<string, number> | null,
  ecrire: (cle, comptes) => getCache({ namespace: nom }).set(cle, comptes, { ttl: 60 }),
});
