/*
 * Vient de Papillon 8.6.2 (https://github.com/PapillonApp/Papillon), GPL-3.0.
 * Modifié pour Sèchepas le 31/12/2026.
 */
import { type SessionHandle, SessionExpiredError, TabLocation } from "@blockshub/pawnote-lts";

import { fetchPronoteGradePeriods, fetchPronoteGrades } from "@/services/pronote/grades";
import { fetchPronoteHomeworks, setPronoteHomeworkAsDone } from "@/services/pronote/homework";
import { type Coffre, connecterAvecQr, type DemanderPin, rouvrirSession } from "@/services/pronote/refresh";
import { fetchPronoteWeekTimetable } from "@/services/pronote/timetable";
import type { Period } from "@/services/shared/grade";
import type { CodeQr } from "@/utils/pronote/qrcode";

// PRONOTE ferme une session inactive au bout de quelques minutes.
const SESSION_TTL_MS = 5 * 60 * 1000;

export class Pronote {
  private session: SessionHandle | null = null;
  private utiliseeLe = 0;
  private refreshInFlight: Promise<SessionHandle> | null = null;

  constructor(private readonly coffre: Coffre, private readonly demanderPin: DemanderPin) {}

  async connecter(qr: CodeQr, pin: string) {
    this.session = await connecterAvecQr(qr, pin, this.coffre, this.demanderPin);
    this.utiliseeLe = Date.now();
    const { name, resources: [eleve] } = this.session.user;
    return { nom: name, classe: eleve.className, etablissement: eleve.establishmentName };
  }

  private ouvrir(): Promise<SessionHandle> {
    if (this.session && Date.now() - this.utiliseeLe < SESSION_TTL_MS) return Promise.resolve(this.session);
    this.refreshInFlight ??= rouvrirSession(this.coffre, this.demanderPin)
      .then(session => {
        this.utiliseeLe = Date.now();
        return (this.session = session);
      })
      .finally(() => { this.refreshInFlight = null; });
    return this.refreshInFlight;
  }

  /** Fait l'appel, et le refait une fois si PRONOTE a fermé la session entre-temps. */
  private async avecSession<T>(appel: (session: SessionHandle) => Promise<T>): Promise<T> {
    const session = await this.ouvrir();
    try {
      const resultat = await appel(session);
      this.utiliseeLe = Date.now();
      return resultat;
    } catch (erreur) {
      if (!(erreur instanceof SessionExpiredError)) throw erreur;
      if (this.session === session) this.session = null;
      return appel(await this.ouvrir());
    }
  }

  /** Un établissement peut masquer un onglet : on ne le demande alors pas. */
  private siOnglet<T>(onglet: TabLocation, vide: T, appel: (session: SessionHandle) => Promise<T>): Promise<T> {
    return this.avecSession(session =>
      session.user.authorizations.tabs.includes(onglet) ? appel(session) : Promise.resolve(vide));
  }

  /** Les vacances et jours fériés, et le dernier jour de l'année scolaire. Donnés à l'ouverture de la session. */
  calendrier() {
    return this.avecSession(({ instance: { holidays, lastDate } }) =>
      Promise.resolve({ vacances: holidays.map(({ startDate, endDate }) => ({ debut: startDate, fin: endDate })), fin: lastDate }));
  }

  cours(lundi: Date) {
    return this.siOnglet(TabLocation.Timetable, [], session => fetchPronoteWeekTimetable(session, lundi));
  }

  devoirs(debut: Date, fin: Date) {
    return this.siOnglet(TabLocation.Assignments, [], session => fetchPronoteHomeworks(session, debut, fin));
  }

  marquerDevoir(id: string, fait: boolean) {
    return this.avecSession(session => setPronoteHomeworkAsDone(session, id, fait));
  }

  periodes() {
    return this.siOnglet(TabLocation.Grades, [], fetchPronoteGradePeriods);
  }

  notes(periode: Period) {
    return this.avecSession(session => fetchPronoteGrades(session, periode));
  }
}
