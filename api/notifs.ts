import { waitUntil } from "@vercel/functions";

import { magasinBlob } from "../notifs/blob.js";
import { creerNotifs } from "../notifs/index.js";
import { vientDuSite } from "../relais/index.js";
import { creerLimite } from "../relais/limite.js";
import { carnet } from "../relais/carnet.js";

const notifs = creerNotifs({ magasin: magasinBlob, passe: creerLimite(40, carnet("notifs")), vientDuSite, apres: waitUntil });

export { notifs as DELETE, notifs as POST, notifs as PUT };
