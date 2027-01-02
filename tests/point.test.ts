import "fake-indexeddb/auto";

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { Pronote } from "../services/pronote";
import type { Identifiants } from "../services/pronote/refresh";
import { type Course, CourseType } from "../services/shared/timetable";
import type { Donnees } from "../src/etat";
import { accorder } from "../src/logique/abonnement";
import { calculerReprise, JAMAIS, type Nouveaute, rediger, type Suivi } from "../src/logique/nouveautes";
import { faireLePoint } from "../src/point";
import { ecrire, ecrireSiConnecte, lire, toutEffacer } from "../src/stockage";
import { lireCodeQr } from "../utils/pronote/qrcode";
import { loadSubjectFormats } from "../utils/subjects/utils";
import { FauxPronote } from "./faux-pronote";

// Jeudi de rentrée, à 18 h.
const SOIR = new Date(2027, 0, 7, 18);
const VIDE: Donnees = { semaines: {}, devoirs: [], periodes: [], notes: {}, maj: null, enAttente: {} };
const propre = (texte?: string) => texte?.replaceAll("\u00a0", " ");

let pronote: FauxPronote;
let enPanne: boolean;
const point = async (quand = SOIR, engager?: () => void) => {
  const { avis, ...reste } = await faireLePoint(quand, engager);
  return { ...reste, titre: propre(avis?.titre), texte: propre(avis?.texte), page: avis?.page, discret: avis?.discret };
};

beforeAll(loadSubjectFormats);

describe("le point du soir", () => {
  beforeEach(async () => {
    vi.stubGlobal("navigator", { onLine: false });
    vi.stubGlobal("localStorage", { clear: () => {} });
    vi.stubGlobal("sessionStorage", { clear: () => {} });
    await toutEffacer();
    pronote = new FauxPronote(SOIR, false);
    enPanne = false;
    vi.stubGlobal("fetch", async (_adresse: string, { body }: { body: string }) => {
      if (enPanne) throw new TypeError("Failed to fetch");
      const { url, methode, corps } = JSON.parse(body);
      return Response.json(pronote.repondre({ url: new URL(url), methode, corps }));
    });
    const lecture = lireCodeQr(pronote.qr());
    if (!lecture.ok) throw new Error("QR code illisible");
    await new Pronote({
      lire: async () => (await lire<Identifiants>("identifiants")) ?? null,
      ecrire: async identifiants => { await ecrire("identifiants", identifiants); },
    }, () => Promise.reject(new Error("PIN"))).connecter(lecture.qr, "1234");
    await ecrire("profil", { mode: "pronote", prenom: "Alex", nom: "Durand", etablissement: "" });
    await ecrire("donnees", VIDE);
  });

  it("ne fait pas sonner ce qui était déjà là, et range tout pour l'ouverture", async () => {
    expect(await point()).toEqual({
      titre: "Demain, Maths à 8 h", texte: "2 devoirs à rendre. Rien de neuf dans PRONOTE.", page: "/", discret: true, nonLus: 0, reprise: "",
    });
    const donnees = (await lire<Donnees>("donnees"))!;
    expect([donnees.devoirs.length, Object.keys(donnees.semaines), Object.keys(donnees.notes), donnees.maj]).toEqual([2, ["2027-01-04"], ["P1"], SOIR]);
  });

  it("annonce une note et un devoir, une seule fois, jusqu'à ce qu'ils soient vus", async () => {
    await point();
    pronote.ajouts.notes.push({ matiere: "MATHEMATIQUES", valeur: "17", sujet: "Interro sur Thalès" });
    pronote.ajouts.devoirs.push({ matiere: "ANGLAIS LV1", texte: "Apprendre les verbes", dans: 5 });
    const nouveau = { titre: "Du neuf : 1 note et 1 devoir", texte: "Notes : Maths.\nDevoirs : Anglais LV1 pour mardi.", page: "/", nonLus: 2, reprise: "" };
    expect(await point()).toEqual({ ...nouveau, discret: false });
    // PRONOTE renumérote tout à chaque session : ce n'est pas du neuf.
    pronote.numeros = "88#";
    expect(await point()).toEqual({ ...nouveau, discret: true });
    await ecrire("suivi", { ...await lire<Suivi>("suivi"), nonLus: [] });
    expect(await point()).toMatchObject({ titre: "Demain, Maths à 8 h", discret: true, nonLus: 0 });
  });

  it("ne réannonce pas des devoirs cachés le soir puis remontrés", async () => {
    await point();
    pronote.devoirsCaches = true;
    expect(await point()).toMatchObject({ discret: true, texte: "Rien de neuf dans PRONOTE." });
    pronote.devoirsCaches = false;
    expect(await point()).toMatchObject({ discret: true, nonLus: 0 });
  });

  it("n'écrase pas une case cochée hors ligne", async () => {
    await point();
    const donnees = (await lire<Donnees>("donnees"))!;
    await ecrire("donnees", { ...donnees, devoirs: donnees.devoirs.map(devoir => ({ ...devoir, isDone: true })), enAttente: { T1: true } });
    await point();
    expect((await lire<Donnees>("donnees"))!.devoirs.map(({ isDone }) => isDone)).toEqual([true, true]);
  });

  it("le dit une fois quand le lien est rompu, puis se tait", async () => {
    pronote.jetons.clear();
    expect(await point()).toEqual({
      titre: "PRONOTE ne reconnaît plus ce lien", texte: "Ouvre Sèchepas pour refaire le lien. D’ici là, pas de notifs.", page: "/", discret: false, nonLus: 0, reprise: JAMAIS,
    });
  });

  it("fait oublier le téléphone au serveur tant que le lien est rompu", async () => {
    const abonnement = { toJSON: () => ({ endpoint: "https://web.push.apple.com/a", keys: {} }) };
    const registration = { pushManager: { getSubscription: async () => abonnement } } as unknown as ServiceWorkerRegistration;
    const demandes: [string, unknown, unknown][] = [];
    vi.stubGlobal("fetch", async (_adresse: string, { method, body }: { method: string; body: string }) => {
      const { reglage, avant } = JSON.parse(body);
      demandes.push([method, reglage, avant]);
      return Response.json({ ok: true });
    });
    const [actif, coupe] = [{ heures: [18], reprise: "" }, { heures: [18], reprise: JAMAIS }];
    await ecrire("notifs", actif);
    await accorder(registration, { reprise: JAMAIS });
    await accorder(registration, { reprise: JAMAIS });
    await accorder(registration, { reprise: "" });
    expect(demandes).toEqual([["DELETE", actif, undefined], ["PUT", actif, coupe]]);
    expect(await lire("notifs")).toEqual(actif);
  });

  it("demande d'ouvrir l'appli quand PRONOTE veut un code PIN", async () => {
    pronote.doubleAuth = { pin: "4321" };
    expect(await point()).toMatchObject({ titre: "PRONOTE veut ton code PIN", reprise: JAMAIS });
  });

  it("ne dit rien de faux sans réseau, et n'use pas le jeton trop tard", async () => {
    const jeton = (await lire<Identifiants>("identifiants"))!.token;
    enPanne = true;
    expect(await point()).toEqual({ nonLus: 0 });
    enPanne = false;
    expect(await point(SOIR, () => { throw new Error("trop tard"); })).toEqual({ nonLus: 0 });
    expect((await lire<Identifiants>("identifiants"))!.token).toBe(jeton);
    expect(await point()).toMatchObject({ titre: "Demain, Maths à 8 h" });
  });

  it("n'écrit plus rien après une déconnexion", async () => {
    const { repondre } = pronote;
    // L'élève se déconnecte pendant que le téléphone interroge PRONOTE.
    pronote.repondre = function (demande) {
      if (this.appels.at(-1) === "DernieresNotes") void toutEffacer();
      return repondre.call(this, demande);
    };
    await point();
    expect(await Promise.all(["profil", "donnees", "suivi", "identifiants"].map(lire))).toEqual([undefined, undefined, undefined, undefined]);
    expect(await ecrireSiConnecte({ donnees: VIDE })).toBe(false);
    expect(await point()).toEqual({ nonLus: 0 });
  });

  it("se met en pause pendant les vacances", async () => {
    pronote.vacances = [[new Date(2027, 0, 8), new Date(2027, 0, 24)]];
    expect(await point()).toMatchObject({ reprise: "2027-01-24" });
  });
});

describe("texte des notifications", () => {
  const nouveaute = (type: Nouveaute["type"], matiere: string, texte = "", dans = 1): Nouveaute =>
    ({ type, matiere, texte, pour: type === "devoir" ? new Date(2027, 0, 7 + dans) : undefined });
  const dire = (...nonLus: Nouveaute[]) => {
    const { titre, texte, page } = rediger({ vus: [], nonLus }, 1, [], [], SOIR);
    return [propre(titre), propre(texte), page];
  };

  it("va droit au but, sans jamais donner la note", () => {
    expect(dire(nouveaute("note", "SVT", "Volcans"))).toEqual(["Nouvelle note en SVT", "Volcans", "/notes"]);
    expect(dire(nouveaute("note", "SVT"))).toEqual(["Nouvelle note en SVT", "Viens voir.", "/notes"]);
    expect(dire(...["SVT", "MATHEMATIQUES", "SVT"].map(matiere => nouveaute("note", matiere)))).toEqual(["3 nouvelles notes", "SVT et Maths.", "/notes"]);
    expect(dire(nouveaute("devoir", "ANGLAIS", "Workbook page 12"))).toEqual(["Anglais : un devoir pour demain", "Workbook page 12", "/devoirs"]);
    expect(dire(nouveaute("devoir", "SVT", "", 4), nouveaute("devoir", "ANGLAIS"))).toEqual(["2 nouveaux devoirs", "Anglais pour demain et SVT pour lundi.", "/devoirs"]);
    expect(dire(nouveaute("devoir", "SVT", "a".repeat(300)))[1]).toHaveLength(119);
    expect(dire(...["SVT", "ANGLAIS", "FRANCAIS", "MUSIQUE", "LATIN"].map(matiere => nouveaute("note", matiere)))[1]).toBe("SVT, Anglais, Français et 2 autres.");
  });

  it("sert quand même à quelque chose quand il n'y a rien de neuf", () => {
    const cours = (subject: string, jour: number, h: number, status?: Course["status"]): Course =>
      ({ id: subject, subject, from: new Date(2027, 0, jour, h), to: new Date(2027, 0, jour, h + 1), type: CourseType.LESSON, status });
    const rien = (liste: Course[], quand = SOIR) => {
      const { titre, texte } = rediger({ vus: [], nonLus: [] }, 0, liste, [], quand);
      return [propre(titre), propre(texte)];
    };
    expect(rien([])).toEqual(["Rien de neuf dans PRONOTE", "Et aucun cours en vue. Profite."]);
    expect(rien([cours("SVT", 8, 8, 0), cours("MATHEMATIQUES", 8, 10, 3)])).toEqual(["Demain, contrôle de Maths à 10 h", "SVT de 8 h est annulé. Rien de neuf dans PRONOTE."]);
    expect(rien([cours("LATIN", 7, 14)], new Date(2027, 0, 7, 12))).toEqual(["Ensuite, Latin à 14 h", "Rien de neuf dans PRONOTE."]);
    expect(rien([cours("LATIN", 11, 9)], new Date(2027, 0, 8, 18))[0]).toBe("Lundi, Latin à 9 h");
  });

  it("reprend la veille de la rentrée, et s'arrête avec l'année scolaire", () => {
    const vacances = [{ debut: new Date(2026, 11, 19), fin: new Date(2027, 0, 3) }, { debut: new Date(2027, 2, 29), fin: new Date(2027, 2, 29) }];
    const reprise = (mois: number, jour: number, annee = 2027) => calculerReprise(vacances, new Date(2027, 6, 3), new Date(annee, mois, jour, 18));
    expect([reprise(11, 17, 2026), reprise(11, 18, 2026), reprise(0, 1), reprise(0, 2), reprise(0, 3)]).toEqual(["", "2027-01-03", "2027-01-03", "", ""]);
    expect([reprise(2, 28), reprise(6, 3), reprise(6, 4)]).toEqual(["", "", JAMAIS]);
  });
});
