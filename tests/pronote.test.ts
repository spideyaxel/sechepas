import "fake-indexeddb/auto";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { creerRelais } from "../relais";
import { Pronote } from "../services/pronote";
import type { Coffre, Identifiants } from "../services/pronote/refresh";
import { CourseStatus } from "../services/shared/timetable";
import { ajouterJours, lundiDe } from "../utils/dates";
import { lireCodeQr } from "../utils/pronote/qrcode";
import { FauxPronote } from "./faux-pronote";

// Jeudi de rentrée, à midi.
const JEUDI = new Date(2027, 0, 7, 12);

let pronote: FauxPronote;
let coffre: Coffre & { valeur: Identifiants | null };
let instances: number[];
let coupures: number;
/** Le réseau meurt juste après la réponse à cet appel. */
let mortApres: string | null;

/** Chaque appel tombe sur une instance différente du relais, comme sur Vercel. */
function brancher() {
  const envoyer = async (demande: Parameters<FauxPronote["repondre"]>[0]) => pronote.repondre(demande);
  const relais = [0, 1].map(() => creerRelais({ resoudre: async () => ({ address: "93.184.216.34", family: 4 }), envoyer }));
  instances = [0, 0];
  let tour = 0;
  vi.stubGlobal("fetch", async (chemin: string, options: RequestInit) => {
    expect(chemin).toBe("/api/relais");
    if (coupures > 0 || (mortApres && pronote.appels.at(-1) === mortApres)) {
      coupures = Math.max(0, coupures - 1);
      throw new TypeError("Failed to fetch");
    }
    const instance = tour++ % 2;
    instances[instance]++;
    return relais[instance](new Request("https://sechepas.vercel.app/api/relais", {
      ...options,
      headers: { ...options.headers as Record<string, string>, host: "sechepas.vercel.app", origin: "https://sechepas.vercel.app" },
    }));
  });
}

const lireQr = () => {
  const lecture = lireCodeQr(pronote.qr());
  if (!lecture.ok) throw new Error("QR code illisible");
  return lecture.qr;
};
const sansPin = () => Promise.reject(new Error("PIN demandé"));

describe.each([["chiffrés", true], ["en clair dans le HTTPS", false]])("messages %s", (_nom, chiffre) => {
  beforeEach(() => {
    vi.stubGlobal("navigator", { onLine: true });
    pronote = new FauxPronote(JEUDI, chiffre);
    coupures = 0;
    mortApres = null;
    coffre = {
      valeur: null,
      lire: async () => coffre.valeur,
      ecrire: async identifiants => { coffre.valeur = identifiants; },
    };
    brancher();
  });

  describe("session PRONOTE", () => {
    it("se connecte par QR code et garde le jeton sur l'appareil", async () => {
      const compte = await new Pronote(coffre, sansPin).connecter(lireQr(), "1234");
      expect(compte).toEqual({ nom: "DURAND Alex", classe: "2DE4", etablissement: "LYCEE JEAN MOULIN" });
      expect(coffre.valeur?.token).toBe(pronote.jetons.get(coffre.valeur!.deviceUUID));
    });

    it("refuse un mauvais PIN", async () => {
      await expect(new Pronote(coffre, sansPin).connecter(lireQr(), "9999")).rejects.toThrow();
      expect(coffre.valeur).toBeNull();
    });

    it("tient une même session à cheval sur deux instances du relais", async () => {
      const client = new Pronote(coffre, sansPin);
      await client.connecter(lireQr(), "1234");
      const lundi = lundiDe(JEUDI);
      await client.cours(lundi);
      await client.devoirs(lundi, ajouterJours(lundi, 34));
      const [periode] = await client.periodes();
      await client.notes(periode);
      expect(instances[0]).toBeGreaterThan(3);
      expect(instances[1]).toBeGreaterThan(3);
      // Une seule authentification : aucune instance n'a dû en refaire une.
      expect(pronote.appels.filter(nom => nom === "Authentification")).toHaveLength(1);
    });

    it("rouvre une session avec le jeton, qui change à chaque fois", async () => {
      await new Pronote(coffre, sansPin).connecter(lireQr(), "1234");
      const premier = coffre.valeur!.token;
      expect(await new Pronote(coffre, sansPin).cours(lundiDe(JEUDI))).toHaveLength(15);
      expect(coffre.valeur!.token).not.toBe(premier);
    });

    it("ne se connecte qu'une fois pour des demandes simultanées", async () => {
      await new Pronote(coffre, sansPin).connecter(lireQr(), "1234");
      pronote.appels.length = 0;
      const client = new Pronote(coffre, sansPin);
      await Promise.all([client.cours(lundiDe(JEUDI)), client.periodes(), client.devoirs(lundiDe(JEUDI), JEUDI)]);
      expect(pronote.appels.filter(nom => nom === "Authentification")).toHaveLength(1);
    });

    it("se reconnecte seul quand PRONOTE a coupé la session", async () => {
      const client = new Pronote(coffre, sansPin);
      await client.connecter(lireQr(), "1234");
      pronote.expirerTout();
      expect(await client.cours(lundiDe(JEUDI))).toHaveLength(15);
    });

    it("survit à une coupure réseau en pleine connexion", async () => {
      await new Pronote(coffre, sansPin).connecter(lireQr(), "1234");
      coupures = 1;
      expect(await new Pronote(coffre, sansPin).cours(lundiDe(JEUDI))).toHaveLength(15);
    });

    it("garde le nouveau jeton même si l'appli meurt juste après l'avoir reçu", async () => {
      await new Pronote(coffre, sansPin).connecter(lireQr(), "1234");
      const premier = coffre.valeur!.token;
      vi.stubGlobal("navigator", { onLine: false });
      mortApres = "Authentification";
      pronote.appels.length = 0;
      await expect(new Pronote(coffre, sansPin).cours(lundiDe(JEUDI))).rejects.toMatchObject({ code: "hors-ligne" });
      expect(pronote.appels.at(-1)).toBe("Authentification");
      expect(coffre.valeur!.token).not.toBe(premier);
      mortApres = null;
      expect(await new Pronote(coffre, sansPin).cours(lundiDe(JEUDI))).toHaveLength(15);
    });

    it("n'use pas le jeton si on lui dit qu'il est trop tard", async () => {
      await new Pronote(coffre, sansPin).connecter(lireQr(), "1234");
      const premier = coffre.valeur!.token;
      coffre.engager = () => { throw new Error("trop tard"); };
      await expect(new Pronote(coffre, sansPin).cours(lundiDe(JEUDI))).rejects.toThrow("trop tard");
      expect(coffre.valeur!.token).toBe(premier);
      coffre.engager = undefined;
      expect(await new Pronote(coffre, sansPin).cours(lundiDe(JEUDI))).toHaveLength(15);
    });

    it("signale un jeton qui ne marche plus", async () => {
      await new Pronote(coffre, sansPin).connecter(lireQr(), "1234");
      pronote.jetons.clear();
      await expect(new Pronote(coffre, sansPin).cours(lundiDe(JEUDI))).rejects.toMatchObject({ name: "BadCredentialsError" });
    });

    it("demande le PIN de sécurité jusqu'au bon", async () => {
      await new Pronote(coffre, sansPin).connecter(lireQr(), "1234");
      pronote.doubleAuth = { pin: "4321" };
      const demanderPin = vi.fn(async (dejaRefuse: boolean) => (dejaRefuse ? "4321" : "0000"));
      expect(await new Pronote(coffre, demanderPin).cours(lundiDe(JEUDI))).toHaveLength(15);
      expect(demanderPin.mock.calls).toEqual([[false], [true]]);
    });
  });

  describe("données PRONOTE", () => {
    let client: Pronote;
    beforeEach(async () => {
      client = new Pronote(coffre, sansPin);
      await client.connecter(lireQr(), "1234");
    });

    it("lit les cours, les annulations et les changements", async () => {
      const [maths, francais, histoire] = await client.cours(lundiDe(JEUDI));
      expect(maths).toMatchObject({ subject: "MATHEMATIQUES", room: "B 204", teacher: "MARTIN C.", status: undefined });
      expect([maths.from, maths.to]).toEqual([new Date(2027, 0, 4, 8), new Date(2027, 0, 4, 10)]);
      expect(francais).toMatchObject({ status: CourseStatus.CANCELED, customStatus: "Prof. absent" });
      expect(histoire).toMatchObject({ status: CourseStatus.EDITED, customStatus: "Changement de salle" });
    });

    it("lit les devoirs et coche le bon", async () => {
      const lundi = lundiDe(JEUDI);
      const [premier] = await client.devoirs(lundi, ajouterJours(lundi, 34));
      expect(premier).toMatchObject({ id: "T1", isDone: false, dueDate: new Date(2027, 0, 8) });
      await client.marquerDevoir("T1", true);
      expect((await client.devoirs(lundi, ajouterJours(lundi, 34))).map(d => d.isDone)).toEqual([true, false]);
      await client.marquerDevoir("T1", false);
      expect((await client.devoirs(lundi, ajouterJours(lundi, 34)))[0].isDone).toBe(false);
    });

    it("lit les notes, absences comprises", async () => {
      const [periode] = await client.periodes();
      const notes = await client.notes(periode);
      expect(notes.studentOverall).toEqual({ value: 13.25 });
      expect(notes.subjects.map(s => s.studentAverage?.value)).toEqual([14, 12.5]);
      expect(notes.subjects[1].grades?.[1].studentScore).toMatchObject({ disabled: true, status: "Abs." });
    });
  });
});

describe("QR code", () => {
  beforeEach(() => { pronote = new FauxPronote(JEUDI); });

  it("reconnaît celui d'un élève et passe l'adresse en HTTPS", () => {
    expect(lireCodeQr(pronote.qr().replace("https:", "http:"))).toMatchObject({ ok: true, qr: { url: "https://demo.index-education.net/pronote/mobile.eleve.html" } });
  });
  it.each([["un lien quelconque", "https://exemple.fr", "autre"], ["un nombre", "42", "autre"], ["null", "null", "autre"]])("refuse %s", (_nom, texte, raison) => {
    expect(lireCodeQr(texte)).toEqual({ ok: false, raison });
  });
  it("explique qu'un QR code parent ne marche pas", () => {
    expect(lireCodeQr(pronote.qr().replace("eleve", "parent"))).toEqual({ ok: false, raison: "pas-eleve" });
  });
});
