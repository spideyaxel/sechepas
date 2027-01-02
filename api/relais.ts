import { carnet } from "../relais/carnet.js";
import { creerRelais } from "../relais/index.js";

const relais = creerRelais({ carnet: carnet("limite") });

export function POST(requete: Request): Promise<Response> {
  return relais(requete);
}
