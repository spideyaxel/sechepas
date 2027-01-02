/**
 * Un PRONOTE de poche, pour tester sans compte. Il parle le protocole chiffré
 * tel que Pawnote l'attend : sessions, clés AES, numéros d'ordre, jetons à
 * usage unique. Les messages sont chiffrés et compressés ou en clair dans le
 * HTTPS, comme sur le serveur de démonstration 2026.2.9 du vrai PRONOTE. Il ne prouve pas que le vrai PRONOTE répond
 * pareil, seulement que Sèchepas et le relais tiennent la conversation.
 */
import { createHash, randomBytes } from "node:crypto";

import forge from "node-forge";
import pako from "pako";

interface Session {
  id: number;
  cle: string;
  iv: string;
  ordre: number;
  identite?: { login: string; jeton: string; qr: boolean; uuid: string; alea: string; defi: string };
  connecte: boolean;
}

const md5 = (octets: string) => forge.md.md5.create().update(octets).digest();
const ivDe = (iv: string) => (iv ? md5(iv) : forge.util.createBuffer().fillWithByte(0, 16));

export function chiffrer(donnees: string, cle: string, iv: string): string {
  const chiffre = forge.cipher.createCipher("AES-CBC", md5(cle));
  chiffre.start({ iv: ivDe(iv) });
  chiffre.update(forge.util.createBuffer(donnees));
  chiffre.finish();
  return chiffre.output.toHex();
}
function dechiffrer(hexa: string, cle: string, iv: string): string {
  const chiffre = forge.cipher.createDecipher("AES-CBC", md5(cle));
  chiffre.start({ iv: ivDe(iv) });
  chiffre.update(forge.util.createBuffer(forge.util.hexToBytes(hexa)));
  chiffre.finish();
  return chiffre.output.getBytes();
}
const enOctets = (chaine: string) => Uint8Array.from(chaine, c => c.charCodeAt(0));
const enChaine = (octets: Uint8Array) => Array.from(octets, o => String.fromCharCode(o)).join("");

const deux = (n: number) => String(n).padStart(2, "0");
const jma = (d: Date) => `${deux(d.getDate())}/${deux(d.getMonth() + 1)}/${d.getFullYear()}`;
const date = (d: Date) => ({ _T: 7, V: jma(d) });
const dateHeure = (d: Date) => ({ _T: 7, V: `${jma(d)} ${deux(d.getHours())}:${deux(d.getMinutes())}:00` });
const EXPIREE = JSON.stringify({ Erreur: { Titre: "La page a expiré ! (3)" } });

export class FauxPronote {
  static readonly BASE = "https://demo.index-education.net/pronote";
  pin = "1234";
  readonly appels: string[] = [];
  readonly faits = new Map<string, boolean>();
  /** Le jeton du QR code, puis celui de chaque appareil. Chacun ne sert qu'une fois. */
  jetonQr: string | null = randomBytes(16).toString("hex");
  readonly jetons = new Map<string, string>();
  doubleAuth: { pin: string } | null = null;
  /** Ce que les profs ajoutent en cours de route. */
  readonly ajouts = { devoirs: [] as { matiere: string; texte: string; dans: number }[], notes: [] as { matiere: string; valeur: string; sujet: string }[] };
  /** Comme le vrai, qui change ses numéros d'une session à l'autre. */
  numeros = "";
  /** « Droit à la déconnexion » : le soir, plus aucun devoir à l'écran. */
  devoirsCaches = false;
  vacances: [Date, Date][] = [];
  private readonly sessions = new Map<number, Session>();
  private suivante = 1_000_001;
  private readonly aujourdhui: Date;

  private readonly chiffre: boolean;

  constructor(aujourdhui = new Date(), chiffre = true) {
    this.aujourdhui = aujourdhui;
    this.chiffre = chiffre;
  }

  /** Le contenu du QR code, comme PRONOTE l'affiche. */
  qr() {
    return JSON.stringify({
      avecPageConnexion: false,
      jeton: chiffrer(this.jetonQr ?? "", this.pin, ""),
      login: chiffrer("adurand", this.pin, ""),
      url: `${FauxPronote.BASE}/mobile.eleve.html`,
    });
  }

  expirerTout() {
    this.sessions.clear();
  }

  repondre({ url, methode, corps }: { url: URL; methode: string; corps?: string }): { statut: number; contenu: string } {
    if (methode === "GET") return { statut: 200, contenu: this.ouvrir() };
    const demande = JSON.parse(corps!);
    const session = this.sessions.get(demande.session);
    if (!session) return { statut: 200, contenu: EXPIREE };

    const ordre = ++session.ordre;
    const iv = ordre === 1 ? "" : session.iv;
    if (dechiffrer(demande.no, session.cle, iv) !== String(ordre) || !url.pathname.endsWith(demande.no)) {
      this.sessions.delete(session.id);
      return { statut: 200, contenu: EXPIREE };
    }
    const recu = this.chiffre
      ? JSON.parse(forge.util.decodeUtf8(forge.util.hexToBytes(pako.inflateRaw(enOctets(dechiffrer(demande.dataSec, session.cle, iv)), { to: "string" }))))
      : demande.dataSec;
    this.appels.push(demande.id);

    const cle = session.cle;
    if (demande.id === "FonctionParametres") session.iv = forge.util.decode64(recu.data.Uuid);
    const data = this.fonction(demande.id, recu.data, session);
    const reponse = JSON.stringify({ data });
    session.ordre++;
    if (!this.chiffre) return { statut: 200, contenu: JSON.stringify({ dataSec: { data } }) };
    return {
      statut: 200,
      contenu: JSON.stringify({ dataSec: chiffrer(enChaine(pako.deflateRaw(new TextEncoder().encode(reponse))), cle, session.iv) }),
    };
  }

  private ouvrir() {
    const id = this.suivante++;
    this.sessions.set(id, { id, cle: "", iv: "", ordre: 0, connecte: false });
    return `<!doctype html><title>PRONOTE</title><span>PRONOTE 2026.2.9</span><script>onload = function () { Start ({h:'${id}',a:6,d:false,CrA:${this.chiffre},CoA:${this.chiffre}}) }</script>`;
  }

  // Le protocole de PRONOTE n'est pas typé.
  private fonction(nom: string, data: any, session: Session): unknown {
    switch (nom) {
    case "FonctionParametres": return this.parametres();
    case "Identification": {
      const qr = data.demandeConnexionAppliMobileJeton;
      const jeton = qr ? this.jetonQr : this.jetons.get(data.uuidAppliMobile);
      session.identite = {
        login: data.identifiant, jeton: jeton ?? randomBytes(8).toString("hex"), qr, uuid: data.uuidAppliMobile,
        alea: randomBytes(8).toString("hex"), defi: randomBytes(16).toString("hex"),
      };
      return { alea: session.identite.alea, challenge: session.identite.defi, modeCompLog: 0, modeCompMdp: 0 };
    }
    case "Authentification": {
      const { login, jeton, qr, uuid, alea, defi } = session.identite!;
      const empreinte = createHash("sha256").update(alea).update(jeton).digest("hex").toUpperCase();
      const cle = forge.util.encodeUtf8(login.toLowerCase() + empreinte);
      if (login !== "adurand" || data.challenge !== chiffrer(defi, cle, session.iv)) return { Acces: 1 };

      if (qr) this.jetonQr = null;
      const nouveau = randomBytes(16).toString("hex");
      this.jetons.set(uuid, nouveau);
      session.cle = enChaine(randomBytes(16));
      session.connecte = !this.doubleAuth;
      return {
        Acces: 0,
        cle: chiffrer(Array.from(session.cle, c => c.charCodeAt(0)).join(","), cle, session.iv),
        jetonConnexionAppliMobile: nouveau,
        ...(this.doubleAuth && {
          actionsDoubleAuth: { V: "[3]" }, modesPossibles: { V: "[1..3]" }, modeSecurisationParDefaut: 3,
          reglesSaisieMDP: { min: 8, max: 32, regles: { V: "[]" } },
        }),
      };
    }
    case "SecurisationCompteDoubleAuth": {
      if (data.libelle) return { dejaConnu: false };
      const juste = data.codePin === chiffrer(this.doubleAuth!.pin, session.cle, session.iv);
      if (juste && data.strIdentification) session.connecte = true;
      return { result: juste };
    }
    }
    if (!session.connecte) return {};
    switch (nom) {
    case "ParametresUtilisateur": return this.utilisateur();
    case "PageEmploiDuTemps": return this.emploiDuTemps(data.numeroSemaine);
    case "PageCahierDeTexte": return this.devoirs();
    case "DernieresNotes": return this.notes();
    case "SaisieTAFFaitEleve":
      for (const { N, TAFFait } of data.listeTAF) this.faits.set(N, TAFFait);
      return {};
    default: throw new Error(`Fonction inconnue : ${nom}`);
    }
  }

  private lundi(semaines = 0) {
    const { aujourdhui: a } = this;
    return new Date(a.getFullYear(), a.getMonth(), a.getDate() - ((a.getDay() + 6) % 7) + 7 * semaines);
  }
  private readonly premiereSemaine = -10;

  private parametres() {
    return {
      identifiantNav: "NAV-1",
      General: {
        versionPN: "2026.2.9", PlacesParJour: 20,
        JourOuvre: date(this.aujourdhui), PremierLundi: date(this.lundi(this.premiereSemaine)),
        PremiereDate: date(this.lundi(this.premiereSemaine)), DerniereDate: date(this.lundi(30)),
        DomainesFrequences: [null, { V: "[1..40]" }, { V: "[]" }], LibellesFrequences: ["", "S1", "S2"],
        ListeHeuresFin: { V: Array.from({ length: 21 }, (_, i) => ({ G: i, L: `${8 + Math.floor(i / 2)}h${i % 2 ? "30" : "00"}` })) },
        ListePeriodes: [
          { N: "P1", G: 1, L: "Trimestre 1", dateDebut: date(this.lundi(-10)), dateFin: date(this.lundi(20)) },
          { N: "P2", G: 1, L: "Trimestre 2", dateDebut: date(this.lundi(20)), dateFin: date(this.lundi(30)) },
        ],
        listeJoursFeries: { V: this.vacances.map(([debut, fin], i) => ({ N: `F${i}`, L: "Vacances", dateDebut: date(debut), dateFin: date(fin) })) },
      },
    };
  }

  private utilisateur() {
    return {
      ressource: {
        N: "E1", G: 4, L: "DURAND Alex", Etablissement: { V: { L: "LYCEE JEAN MOULIN" } }, classeDEleve: { L: "2DE4" },
        listeOngletsPourPeriodes: { V: [{ G: 198, listePeriodes: { V: [{ N: "P1" }, { N: "P2" }] } }] },
      },
      autorisations: {},
      listeOnglets: [{ G: 16 }, { Onglet: [{ G: 88 }, { G: 198 }] }],
    };
  }

  private emploiDuTemps(semaine: number) {
    const lundi = this.lundi(this.premiereSemaine + semaine - 1);
    const cours = (id: string, jour: number, h: number, dureeH: number, matiere: string, extra = {}) => {
      const debut = new Date(lundi.getFullYear(), lundi.getMonth(), lundi.getDate() + jour, h);
      const fin = new Date(debut.getTime() + dureeH * 3_600_000);
      return {
        N: `${id}-${semaine}`, G: 0, place: jour * 20 + (h - 8) * 2, duree: dureeH * 2, CouleurFond: "#ABCDEF",
        DateDuCours: dateHeure(debut), DateDuCoursFin: dateHeure(fin),
        ListeContenus: { V: [{ G: 16, L: matiere, N: matiere }, { G: 3, L: "MARTIN C." }, { G: 17, L: "B 204" }] },
        ...extra,
      };
    };
    return {
      avecCoursAnnule: true,
      ListeCours: [0, 1, 2, 3, 4].flatMap(jour => [
        cours(`A${jour}`, jour, 8, 2, "MATHEMATIQUES"),
        cours(`B${jour}`, jour, 10, 1, "FRANCAIS", { estAnnule: true, Statut: "Prof. absent" }),
        cours(`C${jour}`, jour, 13, 1, "HISTOIRE-GEOGRAPHIE", { Statut: "Changement de salle" }),
      ]),
    };
  }

  private devoirs() {
    if (this.devoirsCaches) return { ListeTravauxAFaire: { V: [] } };
    const { aujourdhui: a } = this;
    const devoirs = [
      { matiere: "MATHEMATIQUES", texte: "<div>Exercice 12<br>page 40</div>", dans: 1 },
      { matiere: "FRANCAIS", texte: "<div>Lire <b>Germinal</b><script>alert(1)</script></div>", dans: 1 },
      ...this.ajouts.devoirs,
    ].map((devoir, i) => ({ ...devoir, N: `${this.numeros}T${i + 1}` }));
    return {
      ListeTravauxAFaire: {
        V: devoirs.map(({ N, matiere, texte, dans }) => ({
          N, Matiere: { V: { N: "M", L: matiere } },
          descriptif: { V: texte },
          CouleurFond: "#000000", TAFFait: this.faits.get(N) ?? false, PourLe: date(new Date(a.getFullYear(), a.getMonth(), a.getDate() + dans)),
          ListePieceJointe: { V: [] }, niveauDifficulte: 0, duree: 0, ListeThemes: { V: [] },
        })),
      },
    };
  }

  private notes() {
    const note = (N: string, matiere: string, V: string, coefficient: number, jours: number, commentaire = `Contrôle ${N}`) => ({
      N: `${this.numeros}${N}`, note: { V }, bareme: { V: "20" }, baremeParDefaut: { V: "20" }, coefficient, commentaire,
      date: date(new Date(this.lundi().getTime() - jours * 86_400_000)),
      service: { V: { N: matiere, L: matiere } }, moyenne: { V: "11,5" }, noteMax: { V: "19" }, noteMin: { V: "4" },
    });
    return {
      moyGenerale: { V: "13,25" }, moyGeneraleClasse: { V: "12,1" },
      listeServices: { V: [
        { N: "MATHEMATIQUES", L: "MATHEMATIQUES", moyEleve: { V: "14" }, baremeMoyEleve: { V: "20" }, moyClasse: { V: "11,5" }, couleur: "#000" },
        { N: "FRANCAIS", L: "FRANCAIS", moyEleve: { V: "12,5" }, baremeMoyEleve: { V: "20" }, moyClasse: { V: "12,7" }, couleur: "#000" },
      ] },
      listeDevoirs: { V: [
        note("N1", "MATHEMATIQUES", "12", 1, 30), note("N2", "MATHEMATIQUES", "15", 2, 9),
        note("N3", "FRANCAIS", "12,5", 1, 16), note("N4", "FRANCAIS", "|1", 1, 2),
        ...this.ajouts.notes.map(({ matiere, valeur, sujet }, i) => note(`N${i + 5}`, matiere, valeur, 1, 0, sujet)),
      ] },
    };
  }
}
