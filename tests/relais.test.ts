import { describe, expect, it, vi } from "vitest";

import { creerRelais } from "../relais";
import { estAdressePublique } from "../relais/adresses";
import { lireDemande } from "../relais/demande";
import { type Carnet, creerLimite } from "../relais/limite";

const PAGE = "https://0750001a.index-education.net/pronote/mobile.eleve.html?fd=1&login=true";
const ENTREE = "https://0750001a.index-education.net/pronote/eleve.html?fd=1";
const APPEL = "https://0750001a.index-education.net/pronote/appelfonction/6/1234567/a1b2c3d4";
const CORPS = JSON.stringify({ session: 1234567, no: "a1b2c3d4", id: "Identification", dataSec: "00" });

const demander = (corps: unknown, entetes: Record<string, string> = {}) => new Request("https://sechepas.vercel.app/api/relais", {
  method: "POST",
  headers: { host: "sechepas.vercel.app", origin: "https://sechepas.vercel.app", "sec-fetch-site": "same-origin", "x-sechepas": "1", "x-real-ip": "1.2.3.4", ...entetes },
  body: JSON.stringify(corps),
});
const publique = async () => ({ address: "93.184.216.34", family: 4 });
const outils = { resoudre: publique, envoyer: async () => ({ statut: 200, contenu: "<title>PRONOTE</title>" }) };
const code = async (reponse: Response) => [reponse.status, (await reponse.json()).erreur];

describe("adresses", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255",
    "::1", "::", "::ffff:127.0.0.1", "::ffff:7f00:1", "fe80::1", "fd00::1", "64:ff9b::a00:1", "2002:7f00:1::", "2001:db8::1", "pas-une-ip"])("refuse %s", adresse => {
    expect(estAdressePublique(adresse)).toBe(false);
  });
  it.each(["93.184.216.34", "172.32.0.1", "8.8.8.8", "2a00:1450:4007:80e::200e"])("accepte %s", adresse => {
    expect(estAdressePublique(adresse)).toBe(true);
  });
});

describe("demandes", () => {
  it("accepte la page élève et l'appel de fonction", () => {
    expect(lireDemande({ url: PAGE, methode: "GET" })).not.toBeNull();
    expect(lireDemande({ url: APPEL, methode: "POST", corps: CORPS })).not.toBeNull();
  });
  it.each([
    ["HTTP", PAGE.replace("https", "http")],
    ["fichier local", "file:///etc/passwd/mobile.eleve.html"],
    ["localhost", "https://localhost/mobile.eleve.html"],
    ["sous-domaine localhost", "https://a.localhost/mobile.eleve.html"],
    ["nom interne", "https://db.internal/mobile.eleve.html"],
    ["nom sans point", "https://intranet/mobile.eleve.html"],
    ["IP", "https://93.184.216.34/mobile.eleve.html"],
    ["IP décimale", "https://2130706433/mobile.eleve.html"],
    ["IP hexadécimale", "https://0x7f.1/mobile.eleve.html"],
    ["IPv6", "https://[::1]/mobile.eleve.html"],
    ["identifiants dans l'adresse", "https://a:b@x.index-education.net/mobile.eleve.html"],
    ["autre port", "https://x.index-education.net:22/mobile.eleve.html"],
    ["autre page", "https://x.index-education.net/pronote/admin.html"],
    ["espace parent", "https://x.index-education.net/pronote/mobile.parent.html"],
    ["paramètre inconnu", `${PAGE}&redirect=https://ailleurs.fr`],
    ["entrée avec un autre paramètre", `${ENTREE}&x=1`],
    ["entrée d'une adresse interne", ENTREE.replace("0750001a.index-education.net", "10.0.0.1")],
  ])("refuse : %s", (_nom, url) => {
    expect(lireDemande({ url, methode: "GET" })).toBeNull();
  });
  it("refuse un corps ou une méthode inattendus", () => {
    expect(lireDemande({ url: APPEL, methode: "POST", corps: "nom=valeur" })).toBeNull();
    expect(lireDemande({ url: APPEL, methode: "POST" })).toBeNull();
    expect(lireDemande({ url: APPEL, methode: "GET" })).toBeNull();
    expect(lireDemande({ url: PAGE, methode: "DELETE" })).toBeNull();
    expect(lireDemande(null)).toBeNull();
  });
});

describe("relais", () => {
  it("transmet et renvoie la réponse sans la mettre en cache", async () => {
    const reponse = await creerRelais(outils)(demander({ url: PAGE, methode: "GET" }));
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get("cache-control")).toBe("no-store");
    expect(await reponse.json()).toEqual({ statut: 200, contenu: "<title>PRONOTE</title>" });
  });
  it.each([
    ["un autre site", { origin: "https://ailleurs.fr" }],
    ["un site au nom proche", { origin: "https://sechepas.vercel.app.ailleurs.fr" }],
    ["une requête d'un autre site", { "sec-fetch-site": "cross-site" }],
    ["une origine opaque", { origin: "null" }],
    ["l'en-tête du site absent", { "x-sechepas": "" }],
  ])("refuse %s", async (_nom, entetes) => {
    expect(await code(await creerRelais(outils)(demander({ url: PAGE, methode: "GET" }, entetes)))).toEqual([403, "origine"]);
  });
  it("refuse un nom public qui mène à une adresse privée, sans rien envoyer", async () => {
    const envoyer = vi.fn();
    const relais = creerRelais({ resoudre: async () => null, envoyer });
    expect(await code(await relais(demander({ url: PAGE, methode: "GET" })))).toEqual([403, "adresse"]);
    expect(envoyer).not.toHaveBeenCalled();
  });
  it("dit par quel ENT passer, sans suivre la redirection", async () => {
    const entrer = (reponse: { statut: number; contenu: string; vers?: string }) => creerRelais({ ...outils, envoyer: async () => reponse })(demander({ url: ENTREE, methode: "GET" }));
    const cas = "https://ent.fr/cas/login?service=https:%2F%2F0750001A.index-education.net%2Fpronote%2Feleve.html%3Ffd%3D1%26p%3DdaCas";
    expect(await (await entrer({ statut: 302, contenu: "", vers: cas })).json()).toEqual({ statut: 302, contenu: cas });
    expect(await (await entrer({ statut: 302, contenu: "", vers: cas.replace("0750001A", "ailleurs") })).json()).toEqual({ statut: 302, contenu: "" });
    expect(await (await entrer({ statut: 200, contenu: "<title>PRONOTE</title>" })).json()).toEqual({ statut: 200, contenu: "" });
    expect(await code(await entrer({ statut: 200, contenu: "<h1>Boutique</h1>" }))).toEqual([502, "pas-pronote"]);
  });
  it("ne révèle pas vers où PRONOTE renvoie pour les autres pages", async () => {
    const relais = creerRelais({ ...outils, envoyer: async () => ({ statut: 302, contenu: "PRONOTE", vers: "https://ailleurs.fr" }) });
    expect(await (await relais(demander({ url: PAGE, methode: "GET" }))).json()).toEqual({ statut: 302, contenu: "PRONOTE" });
  });
  it("refuse un serveur qui n'est pas PRONOTE", async () => {
    const relais = creerRelais({ ...outils, envoyer: async () => ({ statut: 200, contenu: "<h1>Boutique</h1>" }) });
    expect(await code(await relais(demander({ url: PAGE, methode: "GET" })))).toEqual([502, "pas-pronote"]);
  });
  it("limite le nombre de demandes par adresse", async () => {
    const relais = creerRelais({ ...outils, parIp: 2 });
    const appel = (ip: string) => relais(demander({ url: PAGE, methode: "GET" }, { "x-real-ip": ip })).then(reponse => reponse.status);
    expect([await appel("1.1.1.1"), await appel("1.1.1.1"), await appel("1.1.1.1"), await appel("2.2.2.2")]).toEqual([200, 200, 429, 200]);
  });
  it("n'écrit rien dans les journaux et ne révèle pas l'erreur", async () => {
    const espions = (["log", "info", "warn", "error", "debug"] as const).map(methode => vi.spyOn(console, methode).mockImplementation(() => {}));
    const relais = creerRelais({ ...outils, envoyer: async () => { throw new Error("ECONNREFUSED secret.fr"); } });
    const reponse = await relais(demander({ url: APPEL, methode: "POST", corps: CORPS }));
    expect(await reponse.text()).toBe('{"erreur":"injoignable"}');
    for (const espion of espions) {
      expect(espion).not.toHaveBeenCalled();
      espion.mockRestore();
    }
  });
});

describe("limite", () => {
  const carnetPartage = () => {
    const pages = new Map<string, Record<string, number>>();
    const carnet: Carnet = { lire: async cle => pages.get(cle) ?? null, ecrire: async (cle, comptes) => { pages.set(cle, comptes); } };
    return { pages, carnet };
  };

  it("remet le compteur à zéro à la minute suivante", async () => {
    const passe = creerLimite(1);
    expect([await passe("a", 0), await passe("a", 1), await passe("a", 60_000)]).toEqual([true, false, true]);
  });
  it("compte entre plusieurs instances", async () => {
    const { pages, carnet } = carnetPartage();
    const instances = Array.from({ length: 4 }, () => creerLimite(100, carnet));
    let acceptees = 0;
    for (let i = 0; i < 1000; i++) if (await instances[i % 4]("1.2.3.4", 0)) acceptees++;
    expect(acceptees).toBeGreaterThanOrEqual(80);
    expect(acceptees).toBeLessThan(180);
    // Une autre adresse n'est pas touchée, et l'IP n'apparaît pas dans le carnet.
    expect(await instances[0]("5.6.7.8", 0)).toBe(true);
    expect(JSON.stringify([...pages])).not.toContain("1.2.3.4");
  });
  it("ne dérange pas le carnet pour un usage normal, et survit à sa panne", async () => {
    const { pages, carnet } = carnetPartage();
    const passe = creerLimite(300, carnet);
    for (let i = 0; i < 15; i++) await passe("a", 0);
    expect(pages.size).toBe(0);
    const enPanne = creerLimite(300, { lire: async () => { throw new Error(); }, ecrire: async () => {} });
    for (let i = 0; i < 40; i++) expect(await enPanne("a", 0)).toBe(true);
  });
});
