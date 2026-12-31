import { getCache } from "@vercel/functions";

import { creerRelais } from "../relais/index.js";

const relais = creerRelais({
  carnet: {
    lire: async cle => (await getCache({ namespace: "limite" }).get(cle)) as Record<string, number> | null,
    ecrire: (cle, comptes) => getCache({ namespace: "limite" }).set(cle, comptes, { ttl: 60 }),
  },
});

export function POST(requete: Request): Promise<Response> {
  return relais(requete);
}
