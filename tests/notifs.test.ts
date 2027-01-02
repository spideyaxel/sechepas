import { createDecipheriv, createECDH, createPublicKey, hkdfSync, verify } from "node:crypto";

import { describe, expect, it } from "vitest";

import { type Abonnement, chiffrer, creerCles, ecrireMessage, lireAbonnement, type Message, signer } from "../notifs/envoi";
import { cheminDe, lireChemin } from "../notifs/fiches";
import { creerNotifs, creerReveil, type Magasin } from "../notifs/index";

const octets = (texte: string) => Buffer.from(texte, "base64url");

/** Un téléphone : il s'abonne et sait déchiffrer ce qu'on lui envoie. */
function telephone(nom: string, service = "web.push.apple.com") {
  const courbe = createECDH("prime256v1");
  const publique = courbe.generateKeys();
  const auth = Buffer.alloc(16, nom);
  const abonnement: Abonnement = { endpoint: `https://${service}/${nom}`, p256dh: publique.toString("base64url"), auth: auth.toString("base64url") };
  const lire = (corps: Buffer) => {
    const [sel, serveur] = [corps.subarray(0, 16), corps.subarray(21, 86)];
    const deriver = (secret: Buffer, s: Buffer, info: Buffer | string, n: number) => Buffer.from(hkdfSync("sha256", secret, s, info, n));
    const base = deriver(courbe.computeSecret(serveur), auth, Buffer.concat([Buffer.from("WebPush: info\0"), publique, serveur]), 32);
    const chiffre = createDecipheriv("aes-128-gcm", deriver(base, sel, "Content-Encoding: aes128gcm\0", 16), deriver(base, sel, "Content-Encoding: nonce\0", 12));
    chiffre.setAuthTag(corps.subarray(-16));
    const clair = Buffer.concat([chiffre.update(corps.subarray(86, -16)), chiffre.final()]);
    return clair.subarray(0, -1).toString("utf8");
  };
  return { abonnement, lire };
}

function magasinEnMemoire() {
  const fichiers = new Map<string, string>();
  const magasin: Magasin = {
    lister: async dossier => [...fichiers.keys()].filter(chemin => chemin.startsWith(dossier)),
    lire: async chemin => fichiers.get(chemin) ?? null,
    ecrire: async (chemin, contenu, remplacer) => {
      if (fichiers.has(chemin) && !remplacer) throw new Error("existe déjà");
      fichiers.set(chemin, contenu);
    },
    effacer: async chemins => { for (const chemin of chemins) fichiers.delete(chemin); },
  };
  return { fichiers, magasin };
}

describe("chiffrement des notifications", () => {
  it("suit l'exemple de la norme (RFC 8291)", () => {
    const serveur = createECDH("prime256v1");
    serveur.setPrivateKey(octets("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"));
    expect(chiffrer("When I grow up, I want to be a watermelon", {
      endpoint: "", auth: "BTBZMqHH6r4Tts7J_aSIgg",
      p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
    }, octets("DGv6ra1nlYgDCS1FRnbzlw"), serveur).toString("base64url")).toBe(
      "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
    );
  });

  it("se déchiffre sur le téléphone, et nulle part ailleurs", () => {
    const [moi, autre] = [telephone("moi"), telephone("autre")];
    const message: Message = { type: "point", titre: "Le point", texte: "Été, œuf, 18\u00a0h" };
    const corps = chiffrer(ecrireMessage(message), moi.abonnement);
    expect(JSON.parse(moi.lire(corps))).toMatchObject({
      web_push: 8030, mutable: true,
      notification: { title: "Le point", body: message.texte, navigate: "https://sechepas.vercel.app/", data: { type: "point" } },
    });
    expect(() => autre.lire(corps)).toThrow();
  });

  it("signe chaque envoi pour son service", () => {
    const cles = creerCles();
    const [, jeton, publique] = /^vapid t=(.+), k=(.+)$/.exec(signer("https://web.push.apple.com/abc", cles, 1_800_000_000_000))!;
    const [entete, corps, signature] = jeton.split(".");
    expect(publique).toBe(cles.publique);
    expect(JSON.parse(octets(entete).toString())).toEqual({ typ: "JWT", alg: "ES256" });
    expect(JSON.parse(octets(corps).toString())).toEqual({ aud: "https://web.push.apple.com", exp: 1_800_043_200, sub: "https://sechepas.vercel.app" });
    const point = octets(publique);
    const cle = createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: point.subarray(1, 33).toString("base64url"), y: point.subarray(33).toString("base64url") } });
    expect(verify("sha256", Buffer.from(`${entete}.${corps}`), { key: cle, dsaEncoding: "ieee-p1363" }, octets(signature))).toBe(true);
  });

  it("n'écrit qu'aux vrais services de notification", () => {
    const { abonnement } = telephone("moi");
    for (const service of ["web.push.apple.com", "fcm.googleapis.com", "updates.push.services.mozilla.com", "par02p.notify.windows.com"]) {
      expect(lireAbonnement({ ...abonnement, endpoint: `https://${service}/abc` })).not.toBeNull();
    }
    for (const endpoint of [
      "http://web.push.apple.com/abc", "https://web.push.apple.com.pres.fr/abc", "https://127.0.0.1/abc", "https://moi@fcm.googleapis.com/abc",
      "https://fcm.googleapis.com:8443/abc", "https://notify.windows.com/abc", "https://a.b.notify.windows.com/abc", `https://web.push.apple.com/${"a".repeat(700)}`, "abc",
    ]) expect(lireAbonnement({ ...abonnement, endpoint })).toBeNull();
    expect(lireAbonnement({ ...abonnement, auth: "abc" })).toBeNull();
    expect(lireAbonnement({ ...abonnement, p256dh: Buffer.alloc(65, 4).toString("base64url") })).toBeNull();
    expect(lireAbonnement(null)).toBeNull();
  });
});

describe("serveur des notifications", () => {
  const ABONNE = telephone("abonne");
  const reglage = { heures: [18], reprise: "" };
  const demander = (notifs: (requete: Request) => Promise<Response>, method: string, corps?: unknown) =>
    notifs(new Request("https://sechepas.fr/api/notifs", { method, body: corps === undefined ? undefined : JSON.stringify(corps) }));

  const outils = { passe: async () => true, vientDuSite: () => true, attendre: async () => {} };
  function installer(statut: number | (() => number) = 201) {
    const rangement = magasinEnMemoire();
    const envois: [string, Message["type"], string][] = [];
    const suites: Promise<unknown>[] = [];
    const pousser = async ({ endpoint }: Abonnement, { type, texte }: Message) => {
      envois.push([endpoint.split("/").at(-1)!, type, texte.replaceAll("\u00a0", " ")]);
      return typeof statut === "function" ? statut() : statut;
    };
    const apres = (travail: Promise<unknown>) => void suites.push(travail);
    return { ...rangement, envois, suites, pousser, notifs: creerNotifs({ ...outils, magasin: rangement.magasin, apres, pousser }) };
  }

  it("garde les mêmes clés pour toujours, même si deux instances démarrent ensemble", async () => {
    const { magasin, notifs, fichiers } = installer();
    const autre = creerNotifs({ ...outils, magasin, apres: () => {} });
    const cles = await Promise.all([notifs, autre, notifs].map(async guichet => (await (await demander(guichet, "POST", {})).json()).cle));
    expect(new Set(cles).size).toBe(1);
    expect(octets(cles[0])).toHaveLength(65);
    expect([...fichiers.keys()]).toEqual(["cles/vapid.json"]);
    expect(JSON.stringify(await (await demander(notifs, "POST", {})).json())).not.toContain("privee");
  });

  it("inscrit un téléphone, le salue, et ne retient que l'utile", async () => {
    const { notifs, envois, suites, fichiers } = installer();
    const reponse = await demander(notifs, "PUT", { abonnement: ABONNE.abonnement, reglage: { heures: [12, 18], reprise: "2027-01-03" }, bienvenue: true, nom: "Alex" });
    expect(reponse.status).toBe(200);
    await Promise.all(suites);
    expect(envois).toEqual([["abonne", "bienvenue", "Je passe voir PRONOTE vers 12 h et 18 h, et je te dis ce qu’il y a de neuf."]]);
    const [fiche] = [...fichiers.keys()].filter(chemin => chemin.startsWith("abonnes/"));
    expect(fiche.length).toBeLessThan(950);
    expect(lireChemin(fiche)).toEqual({ qui: fiche.split("/")[1], abonnement: ABONNE.abonnement, heures: [12, 18], reprise: "2027-01-03" });

    await demander(notifs, "PUT", { abonnement: ABONNE.abonnement, reglage, avant: { heures: [12, 18], reprise: "2027-01-03" } });
    expect([...fichiers.keys()].filter(chemin => chemin.startsWith("abonnes/"))).toEqual([cheminDe({ abonnement: ABONNE.abonnement, ...reglage })]);
    expect(envois).toHaveLength(1);
    await demander(notifs, "DELETE", { abonnement: ABONNE.abonnement, reglage });
    expect([...fichiers.keys()]).toEqual(["cles/vapid.json"]);
  });

  it("insiste quand un abonnement tout neuf n'est pas encore connu partout", async () => {
    const saluer = async (statuts: number[]) => {
      const { notifs, envois, suites, fichiers } = installer(() => statuts.shift() ?? 410);
      expect((await demander(notifs, "PUT", { abonnement: ABONNE.abonnement, reglage, bienvenue: true })).status).toBe(200);
      await Promise.all(suites);
      // La fiche reste dans tous les cas : c'est la tournée du soir qui dira s'il n'y a vraiment personne.
      expect([...fichiers.keys()].filter(chemin => chemin.startsWith("abonnes/"))).toHaveLength(1);
      return envois.length;
    };
    expect(await saluer([201])).toBe(1);
    expect(await saluer([410, 404, 201])).toBe(3);
    expect(await saluer([403])).toBe(1);
    expect(await saluer([])).toBe(6);
  });

  it("refuse le reste", async () => {
    const { magasin, notifs } = installer();
    for (const corps of [null, [], { abonnement: ABONNE.abonnement }, { abonnement: ABONNE.abonnement, reglage: { heures: [], reprise: "" } }, { abonnement: ABONNE.abonnement, reglage: { heures: [3], reprise: "" } }, { abonnement: ABONNE.abonnement, reglage: { heures: [18], reprise: "../../cles" } }]) {
      expect((await demander(notifs, "PUT", corps)).status).toBe(400);
    }
    expect((await demander(notifs, "PUT", { abonnement: ABONNE.abonnement, reglage, x: "a".repeat(5000) })).status).toBe(400);
    const ferme = (autres: object) => creerNotifs({ ...outils, magasin, apres: () => {}, ...autres });
    expect((await demander(ferme({ vientDuSite: () => false }), "POST", {})).status).toBe(403);
    expect((await demander(ferme({ passe: async () => false }), "POST", {})).status).toBe(429);
    const enPanne = { ...magasin, lire: async () => { throw new Error("en panne"); } };
    expect((await demander(ferme({ magasin: enPanne }), "POST", {})).status).toBe(503);
  });

  it("réveille les bons téléphones, à l'heure de Paris", async () => {
    const abonnes = { midi: [12], soir: [18], tout: [12, 16, 18, 20], vacances: [18] };
    const reveiller = async (quand: string) => {
      const { magasin, envois, pousser } = installer();
      for (const [nom, heures] of Object.entries(abonnes)) {
        await magasin.ecrire(cheminDe({ abonnement: telephone(nom).abonnement, heures, reprise: nom === "vacances" ? "2027-01-10" : "" }), "-");
      }
      await creerReveil({ magasin, pousser, maintenant: () => new Date(quand) })();
      return envois.map(([nom]) => nom);
    };
    expect(await reveiller("2027-01-06T17:09:00Z")).toEqual(["soir", "tout"]);
    expect(await reveiller("2027-07-06T16:09:00Z")).toEqual(["soir", "tout", "vacances"]);
    expect(await reveiller("2027-01-06T11:00:00Z")).toEqual(["midi", "tout"]);
    expect(await reveiller("2027-01-06T14:30:00Z")).toEqual([]);
    // Le dimanche, tout le monde à 18 h, pour préparer le lundi.
    expect(await reveiller("2027-01-10T17:05:00Z")).toEqual(["midi", "soir", "tout", "vacances"]);
    expect(await reveiller("2027-01-10T11:05:00Z")).toEqual([]);
  });

  it("oublie les téléphones disparus et les doublons", async () => {
    const statuts = [410, 201, 500];
    const { magasin, fichiers, pousser } = installer(() => statuts.shift()!);
    const fiche = (nom: string, heures = [18]) => cheminDe({ abonnement: telephone(nom).abonnement, heures, reprise: "" });
    const [parti, ancien, recent, panne] = [fiche("parti"), fiche("double", [12, 18]), fiche("double"), fiche("panne")];
    // « double » a changé de clés entre-temps : même adresse, donc même téléphone.
    for (const chemin of [parti, ancien, recent, panne, "abonnes/abc/18/0/nimporte"]) await magasin.ecrire(chemin, "-");
    expect(await creerReveil({ magasin, pousser, maintenant: () => new Date("2027-01-06T17:00:00Z") })()).toEqual({ reveilles: 1, partis: 3 });
    expect([...fichiers.keys()].filter(chemin => chemin.startsWith("abonnes/"))).toEqual([recent, panne]);
  });
});
