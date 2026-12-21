// Vignette 3D d'un point dans le catalogue : une « photo » de l'échantillon, pas une vue 3D en direct.
// Un seul moteur de rendu, caché, pour tout le catalogue : il tricote un petit échantillon, le photographie,
// puis passe au suivant (un point à la fois, seulement les cartes visibles à l'écran).
// Les photos restent en mémoire pendant la visite : rouvrir une famille ne refait pas le calcul.
// (0.25.0) Elles sont aussi gardées sur le téléphone (js/donnees/vignettes.js) : une vignette déjà faite
// s'affiche tout de suite, même après avoir fermé l'appli. Elles sont refaites quand le dessin change.

import { useEffect, useRef, useState } from "preact/hooks";
import { html } from "../html.js";
import { chargerThree, preparerEchantillon, monterScene, cadrer } from "./echantillon3d.js";
import { pointParId } from "../catalogue/points.js";
import { ouvrirVignettes, empreinteDessin, cleVignette } from "../donnees/vignettes.js";

/**
 * Version du dessin 3D des vignettes. À augmenter à chaque changement du rendu 3D d'un point
 * (un lot de la 3D fidèle, la lumière, le cadrage…) : toutes les vignettes gardées seront refaites.
 * 1 = 0.25.0 (lots 1 et 2 de la 3D fidèle) ; 2 = 0.26.0 (lot 3 : torsades).
 */
export const VERSION_DESSIN = 2;

const TAILLE_ECHANTILLON = { mailles: 12, rangs: 14, max: 360 };
const COTE_PX = 384; // côté de la photo (pixels réels)

const photos = new Map(); // clé → URL de l'image
const enAttente = new Map(); // clé → promesse
const file = [];
let moteur = null;
let occupe = false;

const cleDe = (point, couleur) => cleVignette(point.id, couleur);

// --- Vignettes gardées sur le téléphone -------------------------------------------------
const empreintes = new Map(); // pointId → empreinte du dessin
function dessinDe(point) {
  if (!empreintes.has(point.id)) empreintes.set(point.id, empreinteDessin(point, VERSION_DESSIN));
  return empreintes.get(point.id);
}
function dessinAttendu(pointId) {
  const point = pointParId(pointId);
  return point ? dessinDe(point) : null;
}

let base = null; // promesse de la base (ou de null), ouverte une fois par visite
function baseVignettes() {
  if (!base) {
    base = ouvrirVignettes()
      .then(async (b) => {
        // Une fois par visite : les vignettes d'un ancien dessin ou d'un point disparu s'en vont.
        if (b) await b.faireLeMenage(dessinAttendu).catch(() => 0);
        return b;
      })
      .catch(() => null);
  }
  return base;
}

/** L'image gardée de ce point dans cette couleur, si son dessin est encore le bon. */
async function lireGardee(point, couleur) {
  try {
    const b = await baseVignettes();
    const v = b && (await b.lire(cleDe(point, couleur)));
    return v && v.dessin === dessinDe(point) && v.image ? v.image : null;
  } catch {
    return null;
  }
}

function garder(point, couleur, image) {
  baseVignettes()
    .then((b) => b && b.ecrire({ pointId: point.id, couleur, dessin: dessinDe(point), image }))
    .catch(() => {});
}

/** Place prise par les vignettes gardées : { nombre, octets } (zéro si la base n'est pas là). */
export async function placeDesVignettes() {
  try {
    const b = await baseVignettes();
    return b ? await b.compter() : { nombre: 0, octets: 0 };
  } catch {
    return { nombre: 0, octets: 0 };
  }
}

/** Efface les vignettes gardées et celles de la visite : elles se referont. */
export async function effacerLesVignettes() {
  for (const url of photos.values()) URL.revokeObjectURL(url);
  photos.clear();
  const b = await baseVignettes();
  if (b) await b.effacerTout();
}

function obtenirMoteur(THREE) {
  if (moteur) return moteur;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(COTE_PX, COTE_PX, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400);
  return (moteur = { renderer, camera });
}

/** Photographie un point (appelé par la file, un à la fois). */
async function photographier(point, couleur) {
  const outils = await chargerThree();
  const { THREE } = outils;
  const prep = preparerEchantillon(point, TAILLE_ECHANTILLON);
  if (!prep) return null;
  const { renderer, camera } = obtenirMoteur(THREE);
  const { scene, table, liberer } = monterScene(outils, renderer, prep, couleur, { ombres: 1024 });
  // Cadré serré : la vignette montre la texture, pas les bords de l'échantillon.
  cadrer(camera, prep, "endroit", table, 1.25);
  renderer.render(scene, camera);
  const blob = await new Promise((ok) => renderer.domElement.toBlob(ok, "image/webp", 0.85));
  liberer();
  return blob || null;
}

function suivant() {
  if (occupe || file.length === 0) return;
  occupe = true;
  const { cle, point, couleur, ok } = file.shift();
  // Laisser le téléphone respirer entre deux photos (défilement fluide).
  const lancer = globalThis.requestIdleCallback || ((f) => setTimeout(f, 16));
  lancer(() =>
    photographier(point, couleur)
      .catch(() => null)
      .then((image) => {
        const url = image ? URL.createObjectURL(image) : null;
        if (url) {
          photos.set(cle, url);
          garder(point, couleur, image);
        }
        enAttente.delete(cle);
        ok(url);
        occupe = false;
        suivant();
      })
  );
}

/** Demande la photo d'un point (en mémoire, gardée sur le téléphone, en cours, ou ajoutée à la file). */
export function demanderPhoto(point, couleur) {
  const cle = cleDe(point, couleur);
  if (photos.has(cle)) return Promise.resolve(photos.get(cle));
  if (enAttente.has(cle)) return enAttente.get(cle);
  const promesse = lireGardee(point, couleur).then((image) => {
    if (image) {
      const url = URL.createObjectURL(image);
      photos.set(cle, url);
      enAttente.delete(cle);
      return url;
    }
    return new Promise((ok) => {
      file.push({ cle, point, couleur, ok });
      suivant();
    });
  });
  enAttente.set(cle, promesse);
  return promesse;
}

/** Vignette carrée : dessinée seulement quand la carte arrive à l'écran. */
export function Vignette3D({ point, couleur, largeur = "64px", hauteur = 64, rayon = 0 }) {
  const cle = cleDe(point, couleur);
  const [url, setUrl] = useState(photos.get(cle) || null);
  const boite = useRef(null);
  useEffect(() => {
    if (photos.has(cle)) return setUrl(photos.get(cle));
    setUrl(null);
    let vivant = true;
    const observer = new IntersectionObserver(
      (entrees) => {
        if (!entrees.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        demanderPhoto(point, couleur).then((u) => vivant && setUrl(u));
      },
      { rootMargin: "200px" }
    );
    if (boite.current) observer.observe(boite.current);
    return () => {
      vivant = false;
      observer.disconnect();
    };
  }, [cle]);
  return html`<span class="vignette-3d" ref=${boite} aria-hidden="true"
    style=${`width:${largeur};height:${hauteur}px;border-radius:${rayon}px`}>
    ${url ? html`<img src=${url} alt="" />` : html`<span class="vignette-3d-attente"></span>`}
  </span>`;
}
