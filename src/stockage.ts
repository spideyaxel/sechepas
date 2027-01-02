/**
 * Tout ce que Sèchepas retient vit ici, dans IndexedDB, sur l'appareil.
 * IndexedDB garde les dates telles quelles et n'est pas limité à 5 Mo.
 */
const NOM = "sechepas";
const TABLE = "donnees";

let ouverture: Promise<IDBDatabase> | null = null;

function ouvrir(): Promise<IDBDatabase> {
  return (ouverture ??= new Promise((resolve, reject) => {
    const demande = indexedDB.open(NOM, 1);
    demande.onupgradeneeded = () => demande.result.createObjectStore(TABLE);
    demande.onsuccess = () => {
      const base = demande.result;
      // Un autre onglet efface tout : on lâche la base pour ne pas le bloquer.
      base.onversionchange = () => {
        base.close();
        ouverture = null;
      };
      resolve(base);
    };
    demande.onerror = () => reject(demande.error);
  }));
}

async function executer<T>(mode: IDBTransactionMode, action: (table: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const base = await ouvrir();
  return new Promise((resolve, reject) => {
    const transaction = base.transaction(TABLE, mode);
    const demande = action(transaction.objectStore(TABLE));
    // Sans attendre : l'appli peut être fermée ou mise en pause juste après.
    transaction.commit();
    transaction.oncomplete = () => resolve(demande.result);
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
  });
}

export const lire = <T>(cle: string): Promise<T | undefined> => executer<T | undefined>("readonly", table => table.get(cle));
export const ecrire = (cle: string, valeur: unknown): Promise<unknown> => executer("readwrite", table => table.put(valeur, cle));

/** Écrit d'un bloc (ou efface, avec `undefined`), seulement si l'élève est encore connecté : un service worker peut finir son travail après une déconnexion. */
export async function ecrireSiConnecte(valeurs: Record<string, unknown>): Promise<boolean> {
  const base = await ouvrir();
  return new Promise((resolve, reject) => {
    const transaction = base.transaction(TABLE, "readwrite");
    const table = transaction.objectStore(TABLE);
    const profil = table.get("profil");
    profil.onsuccess = () => {
      if (profil.result) for (const [cle, valeur] of Object.entries(valeurs)) valeur === undefined ? table.delete(cle) : table.put(valeur, cle);
      transaction.commit();
    };
    transaction.oncomplete = () => resolve(Boolean(profil.result));
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
  });
}

export async function toutEffacer(): Promise<void> {
  // Vider d'abord : même si un onglet retarde la suppression, plus rien n'est lisible.
  await executer("readwrite", table => table.clear());
  (await ouvrir()).close();
  ouverture = null;
  indexedDB.deleteDatabase(NOM);
  if ("caches" in globalThis) await caches.delete("partage");
  localStorage.clear();
  sessionStorage.clear();
}
