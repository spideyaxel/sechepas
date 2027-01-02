/*
 * Vient de Papillon 8.6.2 (https://github.com/PapillonApp/Papillon), GPL-3.0.
 * Modifié pour Sèchepas le 31/12/2026.
 */
import {
  AccountKind,
  BusyPageError,
  createSessionHandle,
  DoubleAuthMode,
  finishLoginManually,
  loginQrCode,
  loginToken,
  PageUnavailableError,
  type RefreshInformation,
  securityCheckPIN,
  SecurityError,
  securitySave,
  securitySource,
  type SessionHandle,
  SuspendedIPError,
} from "@blockshub/pawnote-lts";

import { creerSession } from "@/services/pronote/jeton";
import { customFetcher } from "@/utils/pronote/fetcher";
import type { CodeQr } from "@/utils/pronote/qrcode";

/** De quoi rouvrir une session. Aussi sensible qu'un mot de passe. */
export interface Identifiants {
  url: string;
  username: string;
  token: string;
  deviceUUID: string;
  navigatorIdentifier?: string;
}

/** Là où vivent les identifiants : l'appareil de l'élève. */
export interface Coffre {
  lire: () => Promise<Identifiants | null>;
  ecrire: (identifiants: Identifiants) => Promise<void>;
  /** Appelé juste avant la demande qui use le jeton. Peut l'empêcher en lançant une erreur. */
  engager?: () => void;
}

/** Demande à l'élève le code PIN de sécurité de son compte (double authentification). */
export type DemanderPin = (dejaRefuse: boolean) => Promise<string>;

export class IdentifiantsPerdus extends Error {
  override name = "IdentifiantsPerdus";
}
/** Le compte impose un réglage (mot de passe, double authentification) à faire dans PRONOTE. */
export class ReglageRequis extends Error {
  override name = "ReglageRequis";
}

const MAX_ATTEMPTS = 2;
const RETRY_DELAY_MS = 2000;
const SUSPENSION_COOLDOWN_MS = 30 * 60 * 1000;
const NOM_APPAREIL = "Sèchepas";

let suspendedUntil = 0;

const isSafeToRetry = (e: unknown): boolean => e instanceof BusyPageError || e instanceof PageUnavailableError;

const versIdentifiants = (refresh: RefreshInformation, deviceUUID: string): Identifiants => ({
  url: refresh.url,
  username: refresh.username,
  token: refresh.token,
  navigatorIdentifier: refresh.navigatorIdentifier,
  deviceUUID,
});

async function passerSecurite(session: SessionHandle, erreur: SecurityError, demanderPin: DemanderPin) {
  const { handle } = erreur;
  if (handle.shouldCustomPassword || handle.shouldCustomDoubleAuth) throw new ReglageRequis();

  await securitySource(session, NOM_APPAREIL);
  if (handle.shouldEnterPIN) {
    let pin = await demanderPin(false);
    while (!(await securityCheckPIN(session, pin))) pin = await demanderPin(true);
    await securitySave(session, handle, { pin, deviceName: NOM_APPAREIL });
  } else {
    await securitySave(session, handle, {
      mode: DoubleAuthMode.MGDA_NotificationSeulement,
      deviceName: NOM_APPAREIL,
    });
  }

  const { authentication, identity, initialUsername } = handle.context;
  return finishLoginManually(session, authentication, identity, initialUsername);
}

function verifierSuspension() {
  if (Date.now() < suspendedUntil) throw new SuspendedIPError();
}

function noterSuspension(erreur: unknown) {
  if (erreur instanceof SuspendedIPError) suspendedUntil = Date.now() + SUSPENSION_COOLDOWN_MS;
}

/** Première connexion, avec le QR code et le code PIN choisi en le créant. */
export async function connecterAvecQr(qr: CodeQr, pin: string, coffre: Coffre, demanderPin: DemanderPin): Promise<SessionHandle> {
  verifierSuspension();
  const session = createSessionHandle(customFetcher);
  const deviceUUID = crypto.randomUUID();
  let refresh: RefreshInformation;
  try {
    refresh = await loginQrCode(session, { qr, pin, deviceUUID });
  } catch (erreur) {
    noterSuspension(erreur);
    if (!(erreur instanceof SecurityError)) throw erreur;
    refresh = await passerSecurite(session, erreur, demanderPin);
  }
  await coffre.ecrire(versIdentifiants(refresh, deviceUUID));
  return session;
}

// Un jeton PRONOTE ne sert qu'une fois : deux connexions avec le même jeton font
// échouer la seconde et ressemblent à une déconnexion. Papillon partage la
// connexion en cours ; sur le web, il faut aussi se mettre d'accord entre onglets.
const chacunSonTour = <T>(tache: () => Promise<T>): Promise<T> =>
  "locks" in navigator ? navigator.locks.request("sechepas-connexion", tache) as Promise<T> : tache();

export function rouvrirSession(coffre: Coffre, demanderPin: DemanderPin): Promise<SessionHandle> {
  return chacunSonTour(async () => {
    verifierSuspension();
    let lastError: unknown;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      if (attempt > 0) await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
      // Relu à chaque essai : un autre onglet a pu renouveler le jeton.
      const stored = await coffre.lire();
      if (!stored) throw new IdentifiantsPerdus();
      const session = creerSession(token => coffre.ecrire({ ...stored, token }), coffre.engager);

      try {
        let refresh: RefreshInformation;
        try {
          refresh = await loginToken(session, { ...stored, kind: AccountKind.STUDENT });
        } catch (erreur) {
          if (!(erreur instanceof SecurityError)) throw erreur;
          refresh = await passerSecurite(session, erreur, demanderPin);
        }
        await coffre.ecrire(versIdentifiants(refresh, stored.deviceUUID));
        return session;
      } catch (erreur) {
        noterSuspension(erreur);
        lastError = erreur;
        if (!isSafeToRetry(erreur)) throw erreur;
      }
    }
    throw lastError;
  });
}
