import { creerRelais } from "../relais/index.js";

const relais = creerRelais();

export function POST(requete: Request): Promise<Response> {
  return relais(requete);
}
