import { magasinBlob } from "../notifs/blob.js";
import { creerReveil } from "../notifs/index.js";

const reveiller = creerReveil({ magasin: magasinBlob });

/** Lancée par Vercel aux heures de `vercel.json`. Elle n'a pas d'adresse publique. */
export async function POST(): Promise<Response> {
  return Response.json(await reveiller());
}
