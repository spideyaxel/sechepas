import { create } from "zustand";

import {
  generateMockGrades, generateMockHomeworks, generateMockPeriods, generateMockTimetable, MOCK_PROFILE, mockWeeks,
} from "@/services/mock/data";
import type { Pronote } from "@/services/pronote";
import type { Identifiants } from "@/services/pronote/refresh";
import type { Period, PeriodGrades } from "@/services/shared/grade";
import type { Homework } from "@/services/shared/homework";
import type { Course } from "@/services/shared/timetable";
import { ajouterJours, cleJour, lundiDe } from "@/utils/dates";
import { formatSchoolName } from "@/utils/format/formatSchoolName";
import { getCurrentPeriod } from "@/utils/grades/helper/period";
import { GetIdentityFromPronoteUsername } from "@/utils/pronote/name";
import type { CodeQr } from "@/utils/pronote/qrcode";

import { calme, oublierApparence } from "./apparence";
import { expliquer, INATTENDU, type Souci } from "./erreurs";
import { oublierNotifs, suivre } from "./notifs";
import { ecrire, lire, toutEffacer } from "./stockage";

export interface Profil {
  mode: "demo" | "pronote";
  prenom: string;
  nom: string;
  classe?: string;
  etablissement: string;
}

/** Ce qui vient de PRONOTE. Reste lisible hors ligne. */
export interface Donnees {
  semaines: Record<string, Course[]>;
  devoirs: Homework[];
  periodes: Period[];
  notes: Record<string, PeriodGrades>;
  maj: Date | null;
  /** Cases cochées sans réseau, à envoyer à PRONOTE dès que possible. */
  enAttente: Record<string, boolean>;
}

const VIDE: Donnees = { semaines: {}, devoirs: [], periodes: [], notes: {}, maj: null, enAttente: {} };

interface Etat {
  pret: boolean;
  profil: Profil | null;
  donnees: Donnees;
  perso: Homework[];
  /** Devoirs tout juste cochés : ils restent à l'écran le temps de leur sortie. */
  sortants: string[];
  synchro: boolean;
  souci: Souci | null;
  /** Semaines en cours de chargement, par lundi. */
  semainesEnCours: string[];
  message: string | null;
  pinDemande: { dejaRefuse: boolean; repondre: (pin: string) => void; annuler: () => void } | null;
}

export const useEtat = create<Etat>(() => ({
  pret: false, profil: null, donnees: VIDE, perso: [], sortants: [], synchro: false, souci: null,
  semainesEnCours: [], message: null, pinDemande: null,
}));
const { getState: etat, setState: changer } = useEtat;

// ---------------------------------------------------------------- Écriture

// Change à chaque déconnexion. Une réponse de PRONOTE partie avant arrive avec
// l'ancien numéro : elle est jetée au lieu de se réécrire sur l'appareil.
let epoque = 0;

function changerDonnees(nouvelles: Partial<Donnees>, attendue = epoque) {
  if (attendue !== epoque) return;
  const donnees = { ...etat().donnees, ...nouvelles };
  changer({ donnees });
  void ecrire("donnees", donnees);
}

let effacerMessage: ReturnType<typeof setTimeout>;
export function dire(message: string) {
  clearTimeout(effacerMessage);
  changer({ message });
  effacerMessage = setTimeout(() => changer({ message: null }), 4000);
}

// ----------------------------------------------------------------- PRONOTE

const creerCoffre = (attendue = epoque) => ({
  lire: async () => (await lire<Identifiants>("identifiants")) ?? null,
  ecrire: async (identifiants: Identifiants) => {
    if (attendue !== epoque) throw new PinAnnule();
    await ecrire("identifiants", identifiants);
  },
});

class PinAnnule extends Error {}

const demanderPin = (dejaRefuse: boolean) => new Promise<string>((resolve, reject) => {
  const fermer = () => changer({ pinDemande: null });
  changer({
    pinDemande: {
      dejaRefuse,
      repondre: pin => { fermer(); resolve(pin); },
      annuler: () => { fermer(); reject(new PinAnnule()); },
    },
  });
});

let client: Promise<Pronote> | null = null;
// Pawnote et sa cryptographie pèsent lourd : chargés seulement si on s'en sert.
const pronote = () => (client ??= import("@/services/pronote").then(({ Pronote }) => new Pronote(creerCoffre(), demanderPin)));

// ----------------------------------------------------------------- Actions

export async function demarrer() {
  try {
    const [profil, donnees, perso] = await Promise.all([
      lire<Profil>("profil"), lire<Donnees>("donnees"), lire<Homework[]>("perso"),
    ]);
    changer({ profil: profil ?? null, donnees: { ...VIDE, ...donnees }, perso: perso ?? [] });
  } catch {
    // Navigation privée stricte : l'appli marche, mais ne retiendra rien.
    dire("Ton navigateur bloque le stockage : rien ne sera retenu.");
  }
  changer({ pret: true });
  if (etat().profil) void synchroniser();
}

export async function essayerDemo() {
  const profil: Profil = { mode: "demo", ...MOCK_PROFILE };
  changer({ profil, donnees: VIDE, perso: [], souci: null });
  await ecrire("profil", profil);
  await synchroniser();
}

export async function connecter(qr: CodeQr, pin: string): Promise<Souci | null> {
  try {
    const compte = await (await pronote()).connecter(qr, pin);
    const { firstName, lastName } = GetIdentityFromPronoteUsername(compte.nom);
    const profil: Profil = {
      mode: "pronote", prenom: firstName, nom: lastName,
      classe: compte.classe, etablissement: formatSchoolName(compte.etablissement),
    };
    const memeEleve = etat().profil?.mode === "pronote" && etat().profil?.nom === profil.nom && etat().profil?.prenom === profil.prenom;
    // Une reconnexion garde les devoirs perso ; un autre élève repart de zéro.
    if (!memeEleve) {
      changer({ donnees: VIDE, perso: [] });
      await Promise.all([ecrire("donnees", VIDE), ecrire("perso", [])]);
    }
    changer({ profil, souci: null });
    await ecrire("profil", profil);
    void synchroniser();
    return null;
  } catch (erreur) {
    if (erreur instanceof PinAnnule) return { titre: "Connexion annulée", aide: "Refais un QR code pour recommencer." };
    const souci = expliquer(erreur);
    // Un mauvais PIN déchiffre n'importe quoi : PRONOTE répond alors un peu au hasard.
    return souci.reconnexion || souci === INATTENDU
      ? { titre: "Code ou QR code refusé", aide: "Vérifie les 4 chiffres. Si c’est les bons, refais un QR code : il ne sert qu’une fois et expire vite." }
      : souci;
  }
}

let enCours: Promise<void> | null = null;
export const synchroniser = () => (enCours ??= faireSynchro().finally(() => { enCours = null; }));

async function faireSynchro() {
  const { profil } = etat();
  if (!profil) return;
  const maintenant = new Date();
  const lundi = lundiDe(maintenant);
  const debut = epoque;

  if (profil.mode === "demo") {
    const faits = new Map(etat().donnees.devoirs.map(devoir => [devoir.id, devoir.isDone]));
    const periodes = generateMockPeriods(maintenant);
    changerDonnees({
      semaines: Object.fromEntries(mockWeeks(maintenant).map(semaine => [cleJour(semaine), generateMockTimetable(semaine)])),
      devoirs: generateMockHomeworks(maintenant).map(devoir => ({ ...devoir, isDone: faits.get(devoir.id) ?? devoir.isDone })),
      periodes,
      notes: Object.fromEntries(periodes.map(periode => [periode.id, generateMockGrades(periode, maintenant)])),
      maj: maintenant,
    });
    return;
  }

  if (!navigator.onLine) {
    changer({ souci: null });
    return;
  }

  changer({ synchro: true, souci: null });
  let souci: unknown = null;
  // Chaque partie est indépendante : un emploi du temps masqué n'empêche pas les notes.
  const partie = async (action: () => Promise<void>) => {
    if (souci && expliquer(souci).reconnexion) return;
    if (debut !== epoque) return;
    try {
      await action();
    } catch (erreur) {
      souci = erreur;
    }
  };

  try {
    const api = await pronote();
    await partie(() => envoyerCases(api));
    for (const semaine of [lundi, ajouterJours(lundi, 7)]) {
      await partie(async () => {
        const cours = await api.cours(semaine);
        changerDonnees({ semaines: { ...garderRecentes(etat().donnees.semaines, lundi), [cleJour(semaine)]: cours } }, debut);
      });
    }
    await partie(async () => changerDonnees({ devoirs: await api.devoirs(ajouterJours(lundi, -7), ajouterJours(lundi, 34)) }, debut));
    await partie(async () => {
      const periodes = await api.periodes();
      changerDonnees({ periodes }, debut);
      const actuelle = getCurrentPeriod(periodes);
      if (!actuelle) return;
      const notes = await api.notes(actuelle);
      changerDonnees({ notes: { ...etat().donnees.notes, [actuelle.id]: notes } }, debut);
    });
    if (!souci) changerDonnees({ maj: maintenant }, debut);
    if (!souci && debut === epoque) {
      const { periodes, notes, devoirs } = etat().donnees;
      const actuelle = getCurrentPeriod(periodes);
      void api.calendrier().then(calendrier => suivre(actuelle && notes[actuelle.id], devoirs, calendrier, maintenant)).catch(() => {});
    }
  } catch (erreur) {
    souci = erreur;
  }
  if (debut !== epoque) return;
  changer({ synchro: false, souci: souci && !(souci instanceof PinAnnule) ? expliquer(souci) : null });
}

/** Huit semaines de part et d'autre suffisent : inutile de grossir toute l'année. */
function garderRecentes(semaines: Donnees["semaines"], lundi: Date): Donnees["semaines"] {
  const [debut, fin] = [cleJour(ajouterJours(lundi, -56)), cleJour(ajouterJours(lundi, 56))];
  return Object.fromEntries(Object.entries(semaines).filter(([cle]) => cle >= debut && cle <= fin));
}

async function envoyerCases(api: Pronote) {
  const debut = epoque;
  for (const [id, fait] of Object.entries(etat().donnees.enAttente)) {
    await api.marquerDevoir(id, fait);
    const { [id]: _envoyee, ...reste } = etat().donnees.enAttente;
    changerDonnees({ enAttente: reste }, debut);
  }
}

/** Charge une semaine d'emploi du temps si on ne l'a pas déjà. */
export async function chargerSemaine(lundi: Date) {
  const cle = cleJour(lundi);
  const { profil, donnees, semainesEnCours } = etat();
  if (!profil || donnees.semaines[cle] || semainesEnCours.includes(cle)) return;
  if (profil.mode === "demo") {
    changerDonnees({ semaines: { ...donnees.semaines, [cle]: generateMockTimetable(lundi) } });
    return;
  }
  if (!navigator.onLine) return;
  const debut = epoque;
  changer({ semainesEnCours: [...semainesEnCours, cle] });
  try {
    const cours = await (await pronote()).cours(lundi);
    changerDonnees({ semaines: { ...etat().donnees.semaines, [cle]: cours } }, debut);
  } catch (erreur) {
    changer({ souci: expliquer(erreur) });
  } finally {
    changer({ semainesEnCours: etat().semainesEnCours.filter(autre => autre !== cle) });
  }
}

export async function chargerNotes(periode: Period) {
  const { profil, donnees } = etat();
  if (profil?.mode !== "pronote" || donnees.notes[periode.id] || !navigator.onLine) return;
  const debut = epoque;
  try {
    const notes = await (await pronote()).notes(periode);
    changerDonnees({ notes: { ...etat().donnees.notes, [periode.id]: notes } }, debut);
  } catch (erreur) {
    changer({ souci: expliquer(erreur) });
  }
}

const SORTIE_MS = 1150;

export function faireSortir(id: string) {
  if (calme()) return;
  changer({ sortants: [...etat().sortants, id] });
  setTimeout(() => changer({ sortants: etat().sortants.filter(autre => autre !== id) }), SORTIE_MS);
}

export async function cocherDevoir(devoir: Homework, fait: boolean) {
  if (fait) faireSortir(devoir.id);
  const cocher = (liste: Homework[]) => liste.map(autre => (autre.id === devoir.id ? { ...autre, isDone: fait } : autre));
  if (devoir.custom) {
    changerPerso(cocher(etat().perso));
    return;
  }
  const enAttente = etat().profil?.mode === "pronote" ? { ...etat().donnees.enAttente, [devoir.id]: fait } : {};
  changerDonnees({ devoirs: cocher(etat().donnees.devoirs), enAttente });
  if (etat().profil?.mode !== "pronote" || !navigator.onLine) return;
  try {
    await envoyerCases(await pronote());
  } catch {
    dire("Coché ici. PRONOTE sera prévenu à la prochaine synchro.");
  }
}

function changerPerso(perso: Homework[]) {
  changer({ perso });
  void ecrire("perso", perso);
}

export function enregistrerPerso(devoir: Homework) {
  const { perso } = etat();
  changerPerso(perso.some(autre => autre.id === devoir.id)
    ? perso.map(autre => (autre.id === devoir.id ? devoir : autre))
    : [...perso, devoir]);
}

export const supprimerPerso = (id: string) => changerPerso(etat().perso.filter(devoir => devoir.id !== id));

const onglets = "BroadcastChannel" in globalThis ? new BroadcastChannel("sechepas") : null;
if (onglets) onglets.onmessage = oublierTout;

function oublierTout() {
  epoque++;
  client = null;
  enCours = null;
  etat().pinDemande?.annuler();
  changer({ profil: null, donnees: VIDE, perso: [], sortants: [], souci: null, synchro: false, semainesEnCours: [], message: null });
  oublierApparence();
}

/** Efface tout de l'appareil : identifiants, notes, devoirs perso, réglages. Dans tous les onglets. */
export async function deconnecter() {
  oublierTout();
  onglets?.postMessage("deconnexion");
  await oublierNotifs();
  await toutEffacer();
}
