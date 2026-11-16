// Vignettes 3D gardées sur le téléphone (0.25.0).
// Une base IndexedDB à part, « createur-patrons-vignettes » : la sauvegarde (export et import)
// ne la voit pas, et l'effacer ne touche à rien d'autre. Ce sont des images recalculables.
// Chaque vignette porte l'empreinte du dessin (version du rendu + recette du point) :
// si elle ne correspond plus, la vignette est refaite.

export const NOM_BASE_VIGNETTES = "createur-patrons-vignettes";
export const COLLECTION_VIGNETTES = "vignettes";

/** Empreinte courte d'un texte (FNV-1a, 32 bits, en hexadécimal). */
export function empreinte(texte) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** Empreinte du dessin d'un point : change avec la version du rendu ou la recette du point. */
export function empreinteDessin(point, versionDessin) {
  return `${versionDessin}-${empreinte(JSON.stringify(point))}`;
}

export const cleVignette = (pointId, couleur) => `${pointId}|${couleur}`;

function promesse(requete) {
  return new Promise((ok, ko) => {
    requete.onsuccess = () => ok(requete.result);
    requete.onerror = () => ko(requete.error);
  });
}

function fin(tx) {
  return new Promise((ok, ko) => {
    tx.oncomplete = () => ok();
    tx.onerror = () => ko(tx.error);
    tx.onabort = () => ko(tx.error || new Error("Transaction annulée"));
  });
}

/** Ouvre la base des vignettes ; null si IndexedDB n'est pas disponible ou refuse. */
export async function ouvrirVignettes({ nom = NOM_BASE_VIGNETTES } = {}) {
  if (!globalThis.indexedDB) return null;
  try {
    const requete = indexedDB.open(nom, 1);
    requete.onupgradeneeded = () => {
      const db = requete.result;
      if (!db.objectStoreNames.contains(COLLECTION_VIGNETTES)) {
        db.createObjectStore(COLLECTION_VIGNETTES, { keyPath: "cle" });
      }
    };
    return new Vignettes(await promesse(requete));
  } catch {
    return null;
  }
}

export class Vignettes {
  constructor(db) {
    this.db = db;
  }

  fermer() {
    this.db.close();
  }

  _store(mode) {
    const tx = this.db.transaction(COLLECTION_VIGNETTES, mode);
    return { tx, store: tx.objectStore(COLLECTION_VIGNETTES) };
  }

  /** La vignette enregistrée sous cette clé, ou null. */
  async lire(cle) {
    const { store } = this._store("readonly");
    return (await promesse(store.get(cle))) ?? null;
  }

  /** Enregistre (ou remplace) une vignette : { pointId, couleur, dessin, image (Blob) }. */
  async ecrire({ pointId, couleur, dessin, image }) {
    const { tx, store } = this._store("readwrite");
    store.put({
      cle: cleVignette(pointId, couleur),
      pointId,
      couleur,
      dessin,
      image,
      octets: image?.size ?? 0,
      faiteLe: new Date().toISOString(),
    });
    await fin(tx);
  }

  /** Nombre de vignettes et place prise (octets). */
  async compter() {
    const { store } = this._store("readonly");
    const toutes = await promesse(store.getAll());
    return { nombre: toutes.length, octets: toutes.reduce((s, v) => s + (v.octets || 0), 0) };
  }

  async effacerTout() {
    const { tx, store } = this._store("readwrite");
    store.clear();
    await fin(tx);
  }

  /**
   * Efface les vignettes d'un ancien dessin ou d'un point qui n'existe plus.
   * `dessinAttendu(pointId)` donne l'empreinte actuelle du point, ou null s'il n'existe plus.
   * Renvoie le nombre de vignettes effacées.
   */
  async faireLeMenage(dessinAttendu) {
    const { tx, store } = this._store("readwrite");
    const toutes = await promesse(store.getAll());
    let effacees = 0;
    for (const v of toutes) {
      if (v.dessin !== dessinAttendu(v.pointId)) {
        store.delete(v.cle);
        effacees++;
      }
    }
    await fin(tx);
    return effacees;
  }
}
