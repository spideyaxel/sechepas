import QRCode from "qrcode";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { generateMockGrades, generateMockHomeworks, generateMockPeriods, generateMockTimetable } from "../services/mock/data";
import { type Course, CourseStatus, CourseType } from "../services/shared/timetable";
import { grouper, urgence } from "../src/logique/devoirs";
import { chercherCommunes, chercherEtablissements, creerCode, depuisAdresse, depuisPageOrdi, filtrer, pageAvecQr, pageOrdi } from "../src/logique/etablissements";
import { tracer } from "../src/logique/courbe";
import { composer } from "../src/logique/etirement";
import { bornes, placer } from "../src/logique/grille";
import { bilanDuJour, journeeAMontrer, phraseDuMoment } from "../src/logique/journee";
import { trouverZone } from "../src/logique/lecteurQr";
import { gesteOrdi, navigateurActuel, NAVIGATEURS } from "../src/logique/navigateurs";
import { dernieresNotes, periodeAMontrer, simuler } from "../src/logique/notes";
import { ajouterJours, cleJour, depuisCle, dire as direDate, duree, joursEntre, jourRelatif, lundiDe } from "../utils/dates";
import { formatHTML } from "../utils/format/html";
import { getOverallAverage, getSubjectAverage } from "../utils/grades/algorithms/subject";
import { getAveragesOverTime } from "../utils/grades/algorithms/time";
import { getShortSubjectName, getSubjectName } from "../utils/subjects/name";
import { loadSubjectFormats } from "../utils/subjects/utils";

const LUNDI = new Date(2027, 0, 4);
const a = (jour: number, h: number, min = 0) => new Date(2027, 0, 4 + jour, h, min);
const cours = (subject: string, from: Date, to: Date, plus: Partial<Course> = {}): Course =>
  ({ id: `${subject}-${from.getTime()}`, subject, from, to, room: "B 204", type: CourseType.LESSON, ...plus });
const propre = (texte: string) => texte.replaceAll("\u00a0", " ");

beforeAll(loadSubjectFormats);

describe("dates", () => {
  it("trouve le lundi, même un dimanche ou au nouvel an", () => {
    expect(lundiDe(new Date(2027, 0, 10, 23))).toEqual(LUNDI);
    expect(lundiDe(new Date(2027, 0, 1))).toEqual(new Date(2026, 11, 28));
  });
  it("compte les jours à travers le changement d'heure", () => {
    expect(joursEntre(new Date(2027, 2, 27, 23), new Date(2027, 2, 29, 1))).toBe(2);
    expect(depuisCle(cleJour(new Date(2027, 2, 28)))).toEqual(new Date(2027, 2, 28));
  });
  it("parle comme on parle", () => {
    expect([jourRelatif(a(0, 8), a(0, 7)), jourRelatif(a(1, 8), a(0, 7)), jourRelatif(a(3, 8), a(0, 7))]).toEqual(["aujourd’hui", "demain", "jeudi"]);
    expect([direDate(new Date(2027, 0, 1), "long"), direDate(new Date(2027, 0, 21), "jourMois")]).toEqual(["vendredi 1er janvier", "21 janvier"]);
    expect([duree(30_000), duree(12 * 60_000), duree(65 * 60_000), duree(120 * 60_000)].map(propre)).toEqual(["1 min", "12 min", "1 h 05", "2 h"]);
  });
});

describe("phrase de l'accueil", () => {
  const maths = cours("MATHEMATIQUES", a(0, 9), a(0, 10), { teacher: "M. Dubois" });
  const svt = cours("SVT", a(0, 8), a(0, 9), { status: CourseStatus.CANCELED });
  const dire = (liste: Course[], quand: Date) => {
    const phrase = phraseDuMoment(liste, quand);
    return [propre(phrase.lignes.join(" ")), phrase.salle, phrase.precision && propre(phrase.precision)];
  };
  it("annonce le prochain cours", () => {
    expect(dire([maths], a(0, 8, 48))).toEqual(["Maths dans 12 min", "B 204", "Avec M. Dubois, jusqu’à 10 h."]);
    expect(dire([maths], a(-1, 20))).toEqual(["Demain, Maths à 9 h", "B 204", "Avec M. Dubois, jusqu’à 10 h."]);
  });
  it("saute un cours annulé et le dit s'il ouvrait la journée", () => {
    expect(dire([svt, maths], a(0, 7))).toEqual(["Maths dans 2 h", "B 204", "SVT de 8 h est annulé. Rendors-toi."]);
  });
  it("suit le cours en cours", () => {
    expect(dire([maths], a(0, 9))).toEqual(["Maths jusqu’à 10 h", "B 204", "Après, c’est fini pour aujourd’hui."]);
  });
  it("annonce les contrôles et le vide", () => {
    expect(dire([{ ...maths, status: CourseStatus.EVALUATED }], a(0, 8, 48))[0]).toBe("Contrôle de Maths dans 12 min");
    expect(dire([], a(0, 8))[0]).toBe("Aucun cours en vue");
  });
  it("passe à la journée suivante quand tout est fini", () => {
    const demain = cours("Anglais", a(1, 8), a(1, 9));
    expect(journeeAMontrer([maths, demain], a(0, 12))?.cours).toEqual([demain]);
    expect(journeeAMontrer([maths], a(0, 12))).toBeNull();
  });
  it("mesure ce qu'il reste de la journée, sans compter deux fois ni les cours annulés", () => {
    const option = cours("LATIN", a(0, 9, 30), a(0, 11));
    const H = 3_600_000;
    expect(bilanDuJour([svt, maths, option], LUNDI, a(0, 9, 30))).toEqual({ total: 2 * H, reste: 1.5 * H, debut: a(0, 9), fin: a(0, 11) });
    expect(bilanDuJour([svt, maths], LUNDI, a(0, 7)).reste).toBe(H);
    expect(bilanDuJour([maths], LUNDI, a(0, 12))).toMatchObject({ total: H, reste: 0 });
    expect(bilanDuJour([maths], a(1, 0), a(0, 12))).toEqual({ total: 0, reste: 0 });
  });
});

describe("courbe", () => {
  it("passe par tous les points sans dépasser", () => {
    const trace = tracer([[0, 10], [10, 0], [20, 0], [30, 8]]);
    expect(trace.startsWith("M0 10C")).toBe(true);
    const nombres = trace.match(/-?[\d.]+/g)!.map(Number);
    const ys = nombres.filter((_, i) => i % 2 === 1);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([0, 10]);
    expect(trace.match(/C/g)).toHaveLength(3);
    expect(tracer([])).toBe("");
  });
});

describe("titre élastique", () => {
  // Une fausse police : 10 px par lettre en étroit, 20 en normal, 30 en large, pour 100 px de haut.
  const mesure = (texte: string): [number, number, number] => [10 * texte.length, 20 * texte.length, 30 * texte.length];
  const largeur = (texte: string, { taille, etirement }: { taille: number; etirement: number }) => texte.length * taille / 100 * (etirement / 5);
  it("étire chaque ligne jusqu'au bord, à la même hauteur", () => {
    const lignes = ["Maths", "dans 12 min"];
    const [courte, longue] = composer(lignes, 300, 1000, mesure);
    expect(largeur(lignes[1], longue)).toBeCloseTo(300, 3);
    expect(largeur(lignes[0], courte)).toBeLessThanOrEqual(300.01);
    expect(longue.etirement).toBeCloseTo(64, 3);
    expect(courte.etirement).toBeGreaterThan(longue.etirement);
  });
  it("ne dépasse ni la hauteur demandée ni la largeur", () => {
    const [seule] = composer(["SVT"], 300, 80, mesure);
    expect(seule.etirement).toBe(150);
    expect(seule.taille).toBeLessThanOrEqual(80 * 1.45);
    expect(largeur("SVT", seule)).toBeLessThanOrEqual(300);
  });
});

describe("grille", () => {
  it("met côte à côte ce qui se chevauche, et seulement ça", () => {
    const places = placer([cours("A", a(0, 8), a(0, 10)), cours("B", a(0, 9), a(0, 11)), cours("C", a(0, 10), a(0, 11)), cours("D", a(0, 11), a(0, 12))]);
    expect(places.map(p => [p.cours.subject, p.colonne, p.colonnes])).toEqual([["A", 0, 2], ["B", 1, 2], ["C", 0, 2], ["D", 0, 1]]);
  });
  it("élargit la journée pour un cours qui déborde", () => {
    expect(bornes([cours("A", a(0, 7, 30), a(0, 18, 15))])).toEqual({ debut: 7, fin: 19 });
  });
});

describe("devoirs", () => {
  it("trie par urgence", () => {
    const maintenant = a(0, 17);
    const devoirs = generateMockHomeworks(maintenant);
    expect(devoirs.every(d => d.dueDate.getDay() % 6 !== 0)).toBe(true);
    const groupes = grouper(devoirs, maintenant);
    expect(groupes.map(g => g.urgence)).toEqual(["retard", "vite", "semaine", "tard"]);
    expect(groupes.flatMap(g => g.devoirs).some(d => d.isDone)).toBe(false);
    expect(urgence({ ...devoirs[0], dueDate: a(0, 0) }, maintenant)).toBe("vite");
  });
  it("montre du texte, jamais du HTML", () => {
    expect(formatHTML("<div>Lire <b>Germinal</b><br>p. 12 &amp; 13</div><img src=x onerror=alert(1)>")).toBe("Lire Germinal\np. 12 & 13");
  });
});

describe("notes", () => {
  const maintenant = new Date(2026, 11, 31);
  const periodes = generateMockPeriods(maintenant);
  const notes = generateMockGrades(periodes[0], maintenant);
  const maths = notes.subjects[0];

  it("calcule les moyennes comme Papillon", () => {
    // (11×2 + 8/10×1 + 15,5×2 + 17×1) pondérés : 78 points sur 110.
    expect(getSubjectAverage(maths.grades!)).toBeCloseTo((78 / 110) * 20, 5);
    expect(getOverallAverage([])).toBe(-1);
  });
  it("simule une note sans toucher aux vraies", () => {
    const avant = structuredClone(notes);
    const s = simuler(notes, maths.id, 14, 20, 1);
    expect(s.matiereApres).toBeCloseTo((92 / 130) * 20, 5);
    expect(simuler(notes, maths.id, 20, 20, 2).generaleApres).toBeGreaterThan(s.generaleAvant);
    expect(simuler(notes, maths.id, 0, 20, 2).matiereApres).toBeLessThan(s.matiereAvant);
    expect(notes).toEqual(avant);
  });
  it("suit l'évolution dans l'ordre des dates", () => {
    const points = getAveragesOverTime(notes.subjects.flatMap(s => s.grades!));
    expect(points.length).toBe(notes.subjects.flatMap(s => s.grades!).length);
    expect(points.every((p, i) => i === 0 || p.date >= points[i - 1].date)).toBe(true);
    expect(points.at(-1)!.average).toBeCloseTo(notes.studentOverall.value, 5);
  });
  it("garde le trimestre qui a des notes pendant les vacances", () => {
    const toutes = Object.fromEntries(periodes.map(p => [p.id, generateMockGrades(p, new Date(2027, 0, 8))]));
    expect(periodeAMontrer(periodes, toutes, new Date(2027, 0, 8).getTime())?.name).toBe("Trimestre 1");
    expect(periodeAMontrer(periodes, {}, maintenant.getTime())?.name).toBe("Trimestre 1");
    expect(periodeAMontrer([], {})).toBeUndefined();
  });
  it("sort les notes les plus récentes d'abord", () => {
    const [premiere, seconde] = dernieresNotes(notes, 2);
    expect(premiere.givenAt! >= seconde.givenAt!).toBe(true);
  });
});

describe("démo", () => {
  it("fabrique une semaine stable avec annulations, changements et chevauchement", () => {
    const semaine = generateMockTimetable(LUNDI);
    expect(generateMockTimetable(LUNDI)).toEqual(semaine);
    for (const statut of [CourseStatus.CANCELED, CourseStatus.EDITED, CourseStatus.EVALUATED]) expect(semaine.some(c => c.status === statut)).toBe(true);
    expect(semaine.every(c => c.from >= LUNDI && c.to < ajouterJours(LUNDI, 5))).toBe(true);
  });
  it("a des notes toute l'année", () => {
    for (let mois = 0; mois < 12; mois++) {
      const jour = new Date(2027, mois, 15);
      const periodes = generateMockPeriods(jour);
      const notes = Object.fromEntries(periodes.map(p => [p.id, generateMockGrades(p, jour)]));
      const montree = periodeAMontrer(periodes, notes, jour.getTime());
      expect(dernieresNotes(notes[montree!.id], 1), `mois ${mois + 1}`).toHaveLength(1);
    }
  });
});

it("reconnaît les matières de PRONOTE", () => {
  expect(getSubjectName("HISTOIRE-GEOGRAPHIE")).toBe("Histoire-Géographie");
  expect(getShortSubjectName("PHYSIQUE-CHIMIE")).toBe("Phys-Ch");
  expect(getSubjectName("ANGLAIS")).toBe("Anglais");
  expect(getSubjectName("ANGLAIS LV1")).toBe("Anglais LV1");
  expect(getSubjectName("Sciences économiques et sociales")).toBe("Sciences économiques et sociales");
  expect(getSubjectName("ATELIER POTERIE")).toBe("ATELIER POTERIE");
});

describe("choix de l'établissement", () => {
  const repondre = (corps: unknown) => {
    const appel = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(corps)));
    vi.stubGlobal("fetch", appel);
    return appel;
  };
  afterEach(() => vi.unstubAllGlobals());

  it("cherche la ville par nom ou par code postal, pas avant qu'il soit complet", async () => {
    const appel = repondre([{ nom: "Versailles", centre: { coordinates: [2.12, 48.8] }, codesPostaux: ["78000"] }, { nom: "Sans centre" }]);
    expect(await chercherCommunes("78")).toEqual([]);
    expect(appel).not.toHaveBeenCalled();
    expect(await chercherCommunes("versailles")).toEqual([{ nom: "Versailles", codePostal: "78000", lat: 48.8, lon: 2.12 }]);
    await chercherCommunes("78000");
    expect(appel.mock.calls.map(([url]) => new URL(url as string).search.split("&")[0])).toEqual(["?nom=versailles", "?codePostal=78000"]);
  });

  it("classe par distance et n'accepte que des adresses propres", async () => {
    repondre([
      { url: "https://loin.fr/pronote/", nomEtab: "LYCEE LOIN", lat: "49.5", long: "2.1", cp: "60000" },
      { url: "http://pres.fr/pronote/eleve.html", nomEtab: "COLLEGE GEORGES BRASSENS", lat: "48.81", long: "2.12", cp: "78000" },
      { url: "javascript:alert(1)", nomEtab: "PIEGE", lat: "48.8", long: "2.12", cp: "78000" },
    ]);
    const liste = await chercherEtablissements({ nom: "Versailles", codePostal: "78000", lat: 48.8, lon: 2.12 });
    expect(liste).toEqual([
      { nom: "Collège Georges Brassens", codePostal: "78000", url: "https://pres.fr/pronote" },
      { nom: "Lycée Loin", codePostal: "60000", url: "https://loin.fr/pronote" },
    ]);
    expect(pageAvecQr(liste[0])).toBe("https://pres.fr/pronote/eleve.html?fd=1");
    expect(filtrer(liste, "collège brassens")).toEqual([liste[0]]);
    expect(filtrer(liste, " 60000 ")).toEqual([liste[1]]);
    expect(filtrer(liste, "")).toEqual(liste);
  });

  it("accepte une adresse PRONOTE collée", () => {
    expect(depuisAdresse(" https://0781234A.index-education.net/pronote/eleve.html?identifiant=abc ")?.url).toBe("https://0781234a.index-education.net/pronote");
    expect(depuisAdresse("https://ent.ecollege78.fr/")).toBeNull();
    expect(depuisAdresse("Versailles")).toBeNull();
  });

  it("ouvre le navigateur choisi sur iPhone, à la même adresse", () => {
    const adresse = "https://pres.fr/pronote/eleve.html?fd=1";
    const suite = adresse.slice("https".length);
    expect(Object.fromEntries(NAVIGATEURS.map(({ id, vers }) => [id, vers(adresse)]))).toEqual({
      safari: `x-safari-https${suite}`,
      chrome: `googlechromes${suite}`,
      opera: `touch-https${suite}`,
      firefox: "firefox://open-url?url=https%3A%2F%2Fpres.fr%2Fpronote%2Feleve.html%3Ffd%3D1",
      edge: `microsoft-edge-https${suite}`,
      duckduckgo: `ddgQuickLink://${adresse}`,
    });
  });

  it("range l'établissement dans une adresse courte, et n'y va tout seul que chez PRONOTE", () => {
    const aller = (url: string) => {
      const page = pageOrdi({ nom: "", codePostal: "", url }, "https://sechepas.fr");
      const retour = depuisPageOrdi(new URL(page).pathname);
      return [page, retour?.etablissement.url === url, retour?.sur];
    };
    expect(aller("https://0781234a.index-education.net/pronote")).toEqual(["https://sechepas.fr/ordi/0781234a", true, true]);
    expect(aller("https://pronote.lycee.fr:8443/espace/pronote")).toEqual(["https://sechepas.fr/ordi/pronote.lycee.fr:8443/espace/pronote", true, false]);
    for (const piege of ["/ordi", "/ordi/", "/ordi/moi:mdp@pres.fr/", "/ordi/index-education.net.pres.fr/pronote", "/ordi/pres.fr/.index-education.net"]) {
      expect(depuisPageOrdi(piege)?.sur ?? false).toBe(false);
    }
  });

  it("reconnaît le navigateur d'un iPhone et parle avec ses mots", () => {
    const iphone = (fin: string) => navigateurActuel(`Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${fin}`);
    expect([
      iphone("Version/26.1 Mobile/15E148 Safari/604.1"), iphone("CriOS/142.0.7444.77 Mobile/15E148 Safari/604.1"),
      iphone("Version/18.7 Mobile/15E148 Safari/604.1 OPT/5.9.0"), iphone("FxiOS/145.0 Mobile/15E148 Safari/605.1.15"),
      iphone("Version/18.0 EdgiOS/142.0.3595.65 Mobile/15E148 Safari/605.1.15"), iphone("Version/18.7 Mobile/15E148 DuckDuckGo/7 Safari/605.1.15"),
      iphone("Mobile/15E148 Instagram 400.0"), navigateurActuel("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15"),
    ]).toEqual(["safari", "chrome", "opera", "firefox", "edge", "duckduckgo", "autre", "autre"]);
    expect(gesteOrdi("opera").ligne).toBe("Afficher la version bureau");
    expect([gesteOrdi("safari").parSite, gesteOrdi("opera").parSite, gesteOrdi(undefined, false).menu]).toEqual([true, undefined, "⋮"]);
  });

  it("trouve un QR code minuscule au milieu d'une page", () => {
    const [largeur, hauteur, pas, x0, y0] = [820, 1700, 3, 310, 640];
    const { modules } = QRCode.create("x".repeat(280), { errorCorrectionLevel: "L" });
    const data = new Uint8ClampedArray(largeur * hauteur * 4).fill(255);
    const noircir = (x: number, y: number) => data.fill(0, (y * largeur + x) * 4, (y * largeur + x) * 4 + 3);
    for (let y = 0; y < modules.size * pas; y++) {
      for (let x = 0; x < modules.size * pas; x++) if (modules.get(Math.floor(y / pas), Math.floor(x / pas))) noircir(x0 + x, y0 + y);
    }
    // Des lignes de texte tout autour : de petits traits, avec du vide entre elles.
    for (let y = 60; y < hauteur; y += 34) for (let x = 20; x < 800; x++) if (x % 7 < 3 && (y < 560 || y > 900)) for (let h = 0; h < 11; h++) noircir(x, y + h);
    const zone = trouverZone({ data, width: largeur, height: hauteur } as ImageData)!;
    const cote = modules.size * pas;
    expect(Math.abs(zone.x + zone.cote / 2 - (x0 + cote / 2))).toBeLessThan(cote * .25);
    expect(Math.abs(zone.y + zone.cote / 2 - (y0 + cote / 2))).toBeLessThan(cote * .25);
    expect(trouverZone({ data: new Uint8ClampedArray(largeur * hauteur * 4).fill(255), width: largeur, height: hauteur } as ImageData)).toBeNull();
  });

  it("propose un code de quatre chiffres différents", () => {
    for (let i = 0; i < 200; i++) expect(new Set(creerCode().match(/^[1-9]{4}$/)?.[0]).size).toBe(4);
  });
});
