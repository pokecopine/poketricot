// Le chemin du fil dans un échantillon, en 3D (sans dessin : des points). Fonctions pures, testées sans navigateur.
//
// Modèle (d'après le modèle de maille de Kaldor et al., « Simulating knitted cloth at the yarn level ») :
// chaque rang est un fil qui serpente de maille en maille. Pour la maille centrée en u = k + ½ (u en largeurs
// de maille), avec φ = 2π(u − ½) :
//   x = u + A·sin(2φ)       la tête de la boucle s'élargit, les jambes se resserrent
//   y = y_rang + H·cos(φ)   la tête en haut (elle remonte dans le rang suivant), les « ponts » entre mailles en bas
//   z = −s·D·cos(2φ)        s = +1 pour une maille endroit vue de face : les jambes passent devant,
//                           la tête et les ponts derrière ; s = −1 pour une maille envers (l'inverse)
// La tête d'une maille passe derrière les jambes de la maille du rang suivant : les boucles s'enchaînent.
// Entre une maille endroit et une maille envers, s change en douceur pour que le fil reste continu.
//
// Repère : x vers la droite (vu de l'endroit), y vers le haut, z vers celui qui regarde l'endroit.
// Dans la grille du simulateur, l'indice 0 d'un rang est la maille la plus à droite, vue de l'endroit.

/** Proportions du modèle, en largeurs de maille. */
export const MODELE = {
  pas: 0.78, // hauteur d'un rang
  H: 0.56, // demi-hauteur d'une boucle (les boucles de deux rangs se chevauchent)
  A: 0.2, // la jambe visible descend en biais vers le milieu de la maille : c'est ce qui dessine le V
  D: 0.2, // profondeur : de combien les jambes passent devant (ou derrière)
  rayon: 0.24, // rayon du fil
  points: 24, // points par maille le long du fil
};

/** Aspects que le modèle dessine fidèlement ; les autres sont approchés par une maille endroit ou envers. */
export const ASPECTS_FIDELES = new Set(["V", "grain", "Vtorse"]);

/** Sens de la boucle pour un aspect : +1 endroit (on voit le V), −1 envers (on voit la bosse). */
export function sensDeLaMaille(aspect) {
  if (aspect === "grain" || aspect === "boule") return -1;
  return 1;
}

/** Le dessin 3D d'une grille est-il fidèle, ou approché (jetés, torsades, mailles glissées…) ? */
export function rendu3dFidele(grille) {
  return grille.every((rang) => rang.every((a) => ASPECTS_FIDELES.has(a)));
}

const lisse = (x) => x * x * (3 - 2 * x);

/**
 * Répète la grille d'un motif pour faire un échantillon d'au moins `mailles` × `rangs`
 * (sans dépasser `max` mailles en tout) : un nombre entier de motifs dans chaque sens.
 */
export function grilleEchantillon(motif, { mailles = 16, rangs = 20, max = 900 } = {}) {
  const largeur = motif[0].length;
  const hauteur = motif.length;
  let nx = Math.max(1, Math.ceil(mailles / largeur));
  let ny = Math.max(1, Math.ceil(rangs / hauteur));
  while (nx * largeur * ny * hauteur > max && (nx > 1 || ny > 1)) {
    if (nx * largeur >= ny * hauteur && nx > 1) nx--;
    else if (ny > 1) ny--;
    else nx--;
  }
  const grille = [];
  for (let r = 0; r < ny * hauteur; r++) {
    const ligne = motif[r % hauteur];
    grille.push(Array.from({ length: nx * largeur }, (_, c) => ligne[c % largeur]));
  }
  return grille;
}

/**
 * Le chemin du fil pour une grille (grille[0] = rang du bas).
 * Les rangs se suivent comme à plat : un rang de gauche à droite, le suivant de droite à gauche,
 * reliés au bord par un petit arrondi (la lisière).
 * Renvoie { points: [[x, y, z], …], largeur, hauteur } centré en (0, 0).
 */
export function cheminDuFil(grille, modele = MODELE) {
  const { pas, H, A, D, points: N } = modele;
  const nR = grille.length;
  const nC = grille[0].length;
  const largeur = nC;
  const hauteur = (nR - 1) * pas + 2 * H;
  const x0 = -nC / 2;
  const y0 = -((nR - 1) * pas) / 2;
  const chemin = [];

  for (let r = 0; r < nR; r++) {
    const rang = grille[r];
    // Sens de chaque maille, de gauche à droite (la grille va de droite à gauche).
    const sens = Array.from({ length: nC }, (_, k) => sensDeLaMaille(rang[nC - 1 - k]));
    const s = (u) => {
      const k = Math.min(nC - 1, Math.max(0, Math.floor(u)));
      const f = u - k;
      // Près du bord de la maille, on passe en douceur au sens de la voisine.
      if (f < 0.22 && k > 0 && sens[k - 1] !== sens[k]) return sens[k] * lisse(0.5 + f / 0.44) + sens[k - 1] * (1 - lisse(0.5 + f / 0.44));
      if (f > 0.78 && k < nC - 1 && sens[k + 1] !== sens[k]) {
        const g = lisse(0.5 + (1 - f) / 0.44);
        return sens[k] * g + sens[k + 1] * (1 - g);
      }
      return sens[k];
    };
    const yr = y0 + r * pas;
    const ligne = [];
    for (let i = 0; i <= nC * N; i++) {
      const u = i / N;
      const phi = 2 * Math.PI * (u - 0.5);
      ligne.push([x0 + u + A * Math.sin(2 * phi), yr + H * Math.cos(phi), -s(u) * D * Math.cos(2 * phi)]);
    }
    if (r % 2 === 1) ligne.reverse();
    // Lisière : le fil remonte au rang suivant par un demi-tour, côté où il se trouve.
    if (chemin.length) {
      const [xa, ya, za] = chemin[chemin.length - 1];
      const [xb, yb, zb] = ligne[0];
      const cote = xa > 0 ? 1 : -1;
      for (let j = 1; j < 10; j++) {
        const t = j / 10;
        chemin.push([
          xa + (xb - xa) * t + cote * 0.32 * Math.sin(Math.PI * t),
          ya + (yb - ya) * t,
          za + (zb - za) * t,
        ]);
      }
    }
    chemin.push(...ligne);
  }
  return { points: chemin, largeur, hauteur };
}

/**
 * Brins d'un fil retors : `nb` brins enroulés autour du chemin, `tours` tours par largeur de maille.
 * Les repères suivent le fil sans vriller (transport parallèle). Renvoie une liste de chemins.
 */
export function brinsDuFil(points, { nb = 3, rayon = MODELE.rayon * 0.48, tours = 2.2 } = {}) {
  const n = points.length;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const norme = (v) => Math.hypot(v[0], v[1], v[2]) || 1;
  const unit = (v) => {
    const l = norme(v);
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const tangentes = points.map((p, i) => unit(sub(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)])));
  // Premier repère : une normale quelconque perpendiculaire à la tangente.
  let normale = unit(croix(tangentes[0], Math.abs(tangentes[0][2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  const brins = Array.from({ length: nb }, () => []);
  let longueur = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      longueur += norme(sub(points[i], points[i - 1]));
      // Transport parallèle : on retire de la normale sa part le long de la nouvelle tangente.
      const t = tangentes[i];
      normale = unit(sub(normale, t.map((x) => x * dot(normale, t))));
    }
    const b = croix(tangentes[i], normale);
    const angle0 = 2 * Math.PI * tours * longueur;
    for (let k = 0; k < nb; k++) {
      const a = angle0 + (2 * Math.PI * k) / nb;
      const c = Math.cos(a) * rayon;
      const s = Math.sin(a) * rayon;
      const p = points[i];
      brins[k].push([p[0] + normale[0] * c + b[0] * s, p[1] + normale[1] * c + b[1] * s, p[2] + normale[2] * c + b[2] * s]);
    }
  }
  return brins;
}

// ---------- 3D fidèle des jetés, diminutions et augmentations (placement par les liens) ----------
//
// La grille vient de simulerLiens : chaque maille connaît les mailles du rang du dessous qu'elle traverse.
//   - La place d'une maille (ses « pieds ») est au milieu de ses mailles du dessous ; un jeté se glisse entre ses
//     voisines ; les mailles d'une augmentation s'écartent autour de leur maille commune ; puis on écarte un peu
//     les mailles trop serrées.
//   - La tête d'une maille va là où passe la maille du rang suivant qui la traverse : dans une diminution, les têtes
//     se rassemblent sous la nouvelle maille, celle du dessus penche (à droite pour 2 ensemble, à gauche pour le
//     surjet) et celles du dessous passent derrière.
//   - Un jeté ne traverse rien : sa boucle reste haute et plate, et les mailles du dessous s'écartent : un trou.

import { simulerLiens, largeurMotif, maillesLesPlusProches } from "../moteur/simulateur.js";
import { liensDuGeste } from "../catalogue/gestes.js";

const ECART_MIN = 0.74; // deux mailles d'un même rang ne se rapprochent pas plus (en largeurs de maille)
const RETRAIT_DESSOUS = 0.16;
const ANCRAGE = 0.6; // part de l'espacement régulier dans la place d'une maille
const PORTEE_TROU = 1.1; // les têtes à moins de cette distance d'un jeté s'en écartent…
const ECART_TROU = 0.55; // … d'au plus cette distance
const ECART_PIEDS = 0.12; // de combien les voisines d'un jeté s'en écartent dans son rang
const TETE_MAX_RASSEMBLE = 0.85; // décalage permis quand 3 mailles ou plus sont rassemblées
const GONFLE = 0.42; // relief d'une noisette vers l'endroit
const TIRAGE_TETE = 0.7; // part du chemin vers la maille du rang suivant que fait la tête
const TETE_MAX = 0.45; // une tête ne se décale pas de plus (en largeurs de maille) // de combien la tête d'une maille cachée dans une diminution passe derrière

// Lot 2 : mailles glissées, doubles, passées par-dessus, cluster, jeté lâché.
const ECART_BARRETTE = 0.4; // une barrette (fil devant une maille glissée) passe à cette distance devant le tissu
export const GONFLE_DOUBLE = 0.34; // relief des côtes de mailles doubles et brioche vers leur côté (bien marqué)
const CHEVAL = 0.3; // une maille à cheval se pose à cette distance devant la maille qu'elle couvre
const SERRE_CLUSTER = 0.28; // part du chemin vers le milieu que font les mailles d'un cluster

// Lot 3 : torsades.
export const BOMBE_TORSADE = 0.3; // relief des colonnes de torsade vers l'endroit (bien marqué)
const PASSE_DEVANT = 0.45; // au croisement, le brin du dessus passe devant d'autant…
const PASSE_DERRIERE = 0.25; // … et celui du dessous derrière, moins loin (sinon il fait une barre sur l'envers)
const ELARGIT = 0.3; // au croisement, les mailles du dessus s'élargissent d'autant (étirées en biais)
// Au milieu du croisement, les colonnes qui échangent leur place se retrouvent au milieu de la torsade : elles
// s'étalent de nouveau, un peu moins que leur largeur d'origine (SERRE_TORSADE : le croisement resserre).
const SERRE_TORSADE = 0.1;
// Le saut d'une colonne est étalé sur ETALEMENT[0] + ETALEMENT[1] × N rangs de part et d'autre (torsade de 2N mailles).
const ETALEMENT = [0.8, 0.75];
// Part du glissement faite à vitesse constante (le reste en douceur) : les grosses torsades penchent moins à plat.
const REGULIER = 0.5;
const ECART_MAX = 0.9; // l'étalement d'un croisement prend au plus 0,9 fois l'écart avec le croisement voisin
const VOISINES = [0.28, 0.12]; // de combien les 2 colonnes voisines de chaque côté se rapprochent de la torsade
export const ECARTE_COLLE = 0.2; // torsades collées (XOXO, fuchsia) : leurs mailles s'écartent du milieu au croisement…
export const ELARGIT_COLLE = 0.25; // … et s'élargissent un peu plus, pour ne pas laisser de jour entre elles

/** Gestes du lot 3 : les torsades. */
export const GESTES_LOT3 = "T3/3G T3/3D T2/2G_d T2/2D_d T6/6G_d T3/3Venv_d T4/4G_d T1/1G_d T1/1D_d".split(" ");

/** Gestes du lot 2 : mailles glissées, doubles et brioche, passées par-dessus, cluster, jeté glissé. */
export const GESTES_LOT2 = "gl glAv gljete_b md mdEnv brEnd_b brEnv_b 2envJ_a 3p1_a gl2pp_b glPar2_f cluster3_b jeteLache_c jeteGlisse_c".split(" ");
const LOT2 = new Set(GESTES_LOT2);

/** Le point utilise-t-il un geste du lot 2 (il passe alors par les liens, même si ses mailles ont l'air simples) ? */
export function besoinDesLiens(point) {
  return [...(point.miseEnPlace || []), ...point.rangs].some((r) => [...(r.debut || []), ...r.motif, ...(r.fin || [])].some((c) => LOT2.has(c)));
}

/**
 * Gestes dessinés fil par fil grâce aux liens (lot 1 : jetés, diminutions, augmentations ; lot 2 : mailles glissées,
 * doubles, passées par-dessus, cluster, jeté glissé ; lot 3 : torsades). Depuis 0.26.0, tous les points du catalogue.
 */
export const GESTES_LIES = new Set(
  [
    ..."end env endT envT jete 2ens 2ensEnv ssk ssp 3ens 3ensEnv 3ensT 3ensBA_c sd 5ens 5ensEnv aug augEnv endEnv_f 1en3 1en3Env_e 1en3j 1en3jEnv etoileEnd etoileEnv croise_b croise_e augID_f".split(" "),
    // Lot 2 (0.24.0)
    ...GESTES_LOT2,
    // Lot 3 (0.26.0)
    ...GESTES_LOT3,
  ]
);

/** Le point se dessine-t-il fil par fil avec les liens (tous ses gestes sont dans GESTES_LIES) ? */
export function pointLie(point) {
  return [...(point.miseEnPlace || []), ...point.rangs].every((r) => [...(r.debut || []), ...r.motif, ...(r.fin || [])].every((c) => GESTES_LIES.has(c)));
}

/** Places des mailles de chaque rang, de gauche à droite (vu de l'endroit), et décalage des têtes. */
export function placerLesMailles(grille, montage) {
  const rangs = [];
  let precedent = Array.from({ length: montage }, (_, j) => j + 0.5);
  let enfantsDuPrecedent = null;
  for (let r = 0; r < grille.length; r++) {
    const brut = grille[r];
    const n = brut.length;
    const nP = precedent.length;
    // De gauche à droite ; les parents aussi.
    const cellules = Array.from({ length: n }, (_, j) => {
      const c = brut[n - 1 - j];
      return { ...c, parents: c.parents.map((p) => nP - 1 - p).sort((a, b) => a - b) };
    });
    const X = cellules.map((c) => (c.parents.length ? c.parents.reduce((t, p) => t + precedent[p], 0) / c.parents.length : NaN));
    // Torsade : les mailles changent de colonne, mais restent dans l'ordre sur l'aiguille (le croisement se dessine après).
    for (const g of groupesDeTorsades(cellules)) {
      const xs = g.map((j) => X[j]).sort((a, b) => a - b);
      g.forEach((j, q) => (X[j] = xs[q]));
    }
    // Augmentations : les mailles qui partagent les mêmes parents s'écartent autour d'eux.
    for (let j = 0; j < n; ) {
      const cle = cellules[j].parents.join(",");
      let k = j + 1;
      while (k < n && cle && (cellules[k].parents.join(",") === cle || (cellules[k].jete && k + 1 < n && cellules[k + 1].parents.join(",") === cle))) k++;
      const groupe = [];
      for (let i = j; i < k; i++) groupe.push(i);
      if (groupe.length > 1) groupe.forEach((i, q) => (X[i] = X[j] + (q - (groupe.length - 1) / 2) * 0.62));
      j = k;
    }
    // Jetés et augmentations levées : entre leurs voisines.
    for (let j = 0; j < n; j++) {
      if (!Number.isNaN(X[j])) continue;
      let g = j - 1;
      while (g >= 0 && Number.isNaN(X[g])) g--;
      let d = j + 1;
      while (d < n && Number.isNaN(X[d])) d++;
      const xg = g >= 0 ? X[g] : null;
      const xd = d < n ? X[d] : null;
      if (xg !== null && xd !== null) X[j] = xg + ((xd - xg) * (j - g)) / (d - g);
      else if (xg !== null) X[j] = xg + (j - g) * 0.9;
      else if (xd !== null) X[j] = xd - (d - j) * 0.9;
      else X[j] = j + 0.5;
    }
    // Un tricot garde ses colonnes : chaque rang est ramené vers un espacement régulier, centré sur le montage
    // (sinon les petits écarts s'ajoutent de rang en rang et le tricot penche).
    for (let j = 0; j < n; j++) X[j] = (1 - ANCRAGE) * X[j] + ANCRAGE * (montage / 2 + j - (n - 1) / 2);
    // On écarte les mailles trop serrées, sans changer leur ordre.
    for (let it = 0; it < 30; it++) {
      let bouge = false;
      for (let j = 0; j + 1 < n; j++) {
        const e = X[j + 1] - X[j];
        if (e < ECART_MIN) {
          const d = (ECART_MIN - e) / 2;
          X[j] -= d;
          X[j + 1] += d;
          bouge = true;
        }
      }
      if (!bouge) break;
    }
    // Cluster : les mailles entourées se rapprochent du milieu (le fil enroulé les serre).
    cellules.forEach((c, j) => {
      if (!c.cluster) return;
      const groupe = c.cluster.cote > 0 ? [j - c.cluster.sur + 1, j] : [j, j + c.cluster.sur - 1];
      if (groupe[0] < 0 || groupe[1] >= n) return;
      let m = 0;
      for (let k = groupe[0]; k <= groupe[1]; k++) m += X[k];
      m /= c.cluster.sur;
      for (let k = groupe[0]; k <= groupe[1]; k++) X[k] += (m - X[k]) * SERRE_CLUSTER;
    });
    // Têtes du rang du dessous : là où passe la maille qui les traverse ; dans une diminution, les cachées reculent.
    const enfants = Array.from({ length: nP }, () => []);
    const retrait = new Array(nP).fill(0);
    cellules.forEach((c, j) => {
      for (const p of c.parents) enfants[p].push(j);
      if (c.parents.length > 1) {
        const ps = c.parents;
        const dessus = c.aspect === "Vdroite" ? ps[0] : c.aspect === "Vgauche" ? ps[ps.length - 1] : ps[Math.floor(ps.length / 2)];
        for (const p of ps) if (p !== dessus) retrait[p] = Math.max(retrait[p], RETRAIT_DESSOUS * (1 + 0.3 * Math.abs(p - dessus)));
      }
    });
    if (r > 0) {
      const rp = rangs[r - 1];
      // Le décalage est un peu retenu : la maille du dessous se penche sans s'étirer.
      rp.tete = rp.X.map((x, p) => {
        if (!enfants[p].length) return 0;
        // Sous une torsade, la maille ne se penche pas : c'est toute la colonne qui se déplace (suivreLesColonnes).
        if (enfants[p].some((j) => cellules[j].torsade)) return 0;
        // Une maille rassemblée avec 2 autres ou plus (étoile, 3 ensemble) va plus loin : c'est le fronce.
        const rassemble = enfants[p].some((j) => cellules[j].parents.length >= 3);
        const max = rassemble ? TETE_MAX_RASSEMBLE : TETE_MAX;
        // Dans une diminution, les têtes se rassemblent au milieu de leurs mailles (là où la nouvelle maille les prend).
        const cible = (j) => {
          const ps = cellules[j].parents;
          return ps.length > 1 ? (X[j] + ps.reduce((t, q) => t + rp.X[q], 0) / ps.length) / 2 : X[j];
        };
        const d = (enfants[p].reduce((t, j) => t + cible(j), 0) / enfants[p].length - x) * (rassemble ? 0.9 : TIRAGE_TETE);
        return Math.max(-max, Math.min(max, d));
      });
      // Noisette : mailles nées d'une augmentation et reprises ensemble au rang suivant ; elles gonflent vers l'endroit.
      rp.gonfle = rp.cellules.map((c, p) => {
        const freres = c.parents.length === 1 && rp.cellules.filter((d) => d.parents.length === 1 && d.parents[0] === c.parents[0]).length >= 3;
        const repris = enfants[p].length === 1 && cellules[enfants[p][0]].parents.length >= 3;
        return freres && repris ? GONFLE : 0;
      });
      // Sous un jeté, les têtes du rang du dessous s'écartent : c'est le trou.
      cellules.forEach((c, j) => {
        if (!c.jete) return;
        rp.X.forEach((x, p) => {
          // Pas pour une maille rassemblée (étoile) : le jeté est au milieu de son fronce.
          if (enfants[p].some((k) => cellules[k].parents.length >= 3)) return;
          const d = x + rp.tete[p] - X[j];
          if (Math.abs(d) < PORTEE_TROU) rp.tete[p] += Math.sign(d || 1) * ECART_TROU * (1 - Math.abs(d) / PORTEE_TROU);
        });
        // Les pieds des voisines du jeté, dans son propre rang, s'écartent un peu aussi.
        for (const k of [j - 1, j + 1]) if (k >= 0 && k < n && !cellules[k].jete) X[k] += Math.sign(k - j) * ECART_PIEDS;
      });
      rp.retrait = retrait;
    }
    rangs.push({ cellules, X, tete: new Array(n).fill(0), retrait: new Array(n).fill(0), gonfle: new Array(n).fill(0), allonge: new Array(n).fill(0), cheval: new Array(n).fill(0), relief: new Array(n).fill(0) });
    precedent = X;
    enfantsDuPrecedent = enfants;
  }
  marquerMaillesLongues(rangs);
  suivreLesColonnes(rangs);
  return rangs;
}

/** Mailles de chaque torsade d'un rang (indices de gauche à droite), dans l'ordre. */
function groupesDeTorsades(cellules) {
  const groupes = new Map();
  cellules.forEach((c, j) => {
    if (!c.torsade) return;
    if (!groupes.has(c.torsade.id)) groupes.set(c.torsade.id, []);
    groupes.get(c.torsade.id).push(j);
  });
  return [...groupes.values()];
}

/**
 * Lot 3 : croisements des torsades.
 *   - Chaque colonne de mailles (une maille, celle du dessus qui la traverse, etc.) qui passe dans une torsade change
 *     de place d'un coup au rang de la torsade ; à l'écran, le saut est étalé sur quelques rangs de part et d'autre
 *     (ETALEMENT : 0,8 + 0,75 × N rangs pour une torsade de 2N mailles, au plus 0,9 fois l'écart avec le croisement voisin de la
 *     même colonne). Chaque maille touchée reçoit ses croisements (rang.croise[j]).
 *   - Les colonnes qui passent dans une torsade bombent vers l'endroit, sur leurs mailles endroit (rang.bombe).
 */
function suivreLesColonnes(rangs) {
  // Colonne de chaque maille : celle de sa (première) maille du dessous ; une maille sans dessous en ouvre une.
  let suivante = rangs[0] ? 1e6 : 0;
  const colonnes = [];
  rangs.forEach((rang, r) => {
    colonnes.push(rang.cellules.map((c) => (c.parents.length ? (r ? colonnes[r - 1][c.parents[0]] : c.parents[0]) : suivante++)));
  });
  // Maille du dessus de chaque maille (la première qui la traverse), pour remonter une colonne.
  const dessus = rangs.map(() => null);
  for (let r = 0; r + 1 < rangs.length; r++) {
    const d = new Array(rangs[r].cellules.length).fill(-1);
    rangs[r + 1].cellules.forEach((c, j) => {
      const p = c.parents[0];
      if (p !== undefined && d[p] < 0) d[p] = j;
    });
    dessus[r] = d;
  }
  const enTorsade = new Set();
  rangs.forEach((rang, r) => {
    rang.croise = rang.cellules.map(() => []);
    rang.cellules.forEach((c, j) => c.torsade && enTorsade.add(colonnes[r][j]));
  });
  rangs.forEach((rang, r) => {
    rang.bombe = rang.cellules.map((c, j) => (enTorsade.has(colonnes[r][j]) && c.sens > 0 ? BOMBE_TORSADE : 0));
  });
  // Torsades collées : deux torsades d'au moins 4 mailles côte à côte dans un rang.
  for (let r = 1; r < rangs.length; r++) {
    const rang = rangs[r];
    const groupes = groupesDeTorsades(rang.cellules);
    const infos = groupes.map((g) => ({ g, n: g.length, milieu: g.reduce((t, j) => t + rang.X[j], 0) / g.length }));
    infos.forEach((inf, q) => {
      const voisin = (o) => o && o.n >= 4 && inf.n >= 4 && (o.g[0] === inf.g[inf.n - 1] + 1 || o.g[o.n - 1] === inf.g[0] - 1);
      inf.colle = voisin(infos[q - 1]) || voisin(infos[q + 1]);
    });
    for (const inf of infos) {
      const N = inf.n / 2;
      const voisines = [];
      for (let k = 1; k <= VOISINES.length; k++) {
        for (const j of [inf.g[0] - k, inf.g[inf.n - 1] + k]) if (j >= 0 && j < rang.cellules.length && !rang.cellules[j].torsade) voisines.push({ j, force: VOISINES[k - 1] });
      }
      const colonnesDuCroisement = inf.g.map((j) => ({ j, p: rang.cellules[j].parents[0], dessus: rang.cellules[j].torsade.dessus, saut: 0 }));
      for (const v of voisines) colonnesDuCroisement.push({ j: v.j, p: rang.cellules[v.j].parents[0], voisine: v.force });
      for (const col of colonnesDuCroisement) {
        if (col.p === undefined) continue;
        const saut = col.voisine ? 0 : rang.X[col.j] - rangs[r - 1].X[col.p];
        // Écart avec le croisement voisin de la même colonne, en dessous et au-dessus.
        let ecart = Infinity;
        for (let k = r - 1, j = col.p; k >= 1 && j >= 0; j = rangs[k].cellules[j].parents[0] ?? -1, k--) {
          if (rangs[k].cellules[j].torsade) {
            ecart = r - k;
            break;
          }
        }
        for (let k = r, j = col.j; k + 1 < rangs.length && j >= 0; ) {
          j = dessus[k][j];
          k++;
          if (j >= 0 && rangs[k].cellules[j].torsade) {
            ecart = Math.min(ecart, k - r);
            break;
          }
        }
        const w = Math.min(ETALEMENT[0] + ETALEMENT[1] * N, ECART_MAX * ecart);
        const croisement = { c: r, saut, w, dessus: col.dessus, voisine: col.voisine || 0, milieu: inf.milieu, colle: inf.colle, torsade: !col.voisine };
        // On pose le croisement sur les mailles de la colonne, de part et d'autre.
        for (let k = r - 1, j = col.p; k >= 0 && j >= 0 && k > r - 0.5 - w - 1; k--) {
          rangs[k].croise[j].push(croisement);
          j = rangs[k].cellules[j].parents[0] ?? -1;
        }
        for (let k = r, j = col.j; k < rangs.length && j >= 0 && k < r - 0.5 + w + 1; ) {
          rangs[k].croise[j].push(croisement);
          j = k + 1 < rangs.length ? dessus[k][j] : -1;
          k++;
        }
      }
    }
  }
}

/**
 * Effet des croisements sur une maille du rang r, à la hauteur t (en rangs, continue) : décalage horizontal,
 * profondeur, élargissement et rapprochement (ou écartement) du milieu de la torsade.
 */
function effetDesCroisements(liste, r, t) {
  let dx = 0;
  let dz = 0;
  let elargit = 0;
  let serre = null;
  for (const k of liste) {
    const u = Math.min(1, Math.max(0, (t - (k.c - 0.5) + k.w) / (2 * k.w)));
    const S = REGULIER * u + (1 - REGULIER) * lisse(u);
    const b = Math.sin(Math.PI * S);
    if (k.torsade) {
      dx += r < k.c ? k.saut * S : -k.saut * (1 - S);
      dz += (k.dessus ? PASSE_DEVANT : -PASSE_DERRIERE) * b;
      if (k.dessus) elargit += (ELARGIT + (k.colle ? ELARGIT_COLLE : 0)) * b;
      // Les colonnes qui glissent laissent un vide de chaque côté (la moitié de la torsade au milieu du croisement) :
      // elles s'étalent juste assez pour le combler, moins le resserrement voulu.
      const m = Math.min(S, 1 - S);
      serre = { milieu: k.milieu, etale: (1 - SERRE_TORSADE * b) / (1 - m) - 1 + (k.colle ? ECARTE_COLLE * b : 0) };
    } else serre = { milieu: k.milieu, voisine: k.voisine * b };
  }
  return { dx, dz, elargit, serre };
}

/**
 * Lot 2 : mailles qui s'allongent et mailles à cheval.
 *   - Une maille glissée est la maille du dessous qui monte d'un rang : cette maille (la « racine ») s'allonge.
 *   - Une maille double (ou brioche) traverse la maille d'encore en dessous, qui s'allonge ; la maille du dessous
 *     ne retient plus rien et se pose à cheval. Les deux gonflent vers le côté où la maille double se voit.
 */
function marquerMaillesLongues(rangs) {
  const racines = rangs.map((r) => new Array(r.cellules.length).fill(null));
  rangs.forEach((rang, r) => {
    rang.cellules.forEach((c, j) => {
      if (r === 0) return;
      const dessous = rangs[r - 1];
      if (c.glissee) {
        const q = c.parents[0];
        const racine = racines[r - 1][q] || { r: r - 1, j: q };
        racines[r][j] = racine;
        rangs[racine.r].allonge[racine.j] += 1;
      }
      if (c.double) {
        const p = c.parents[0];
        const cote = c.sens || 1;
        dessous.cheval[p] = cote;
        dessous.relief[p] = cote;
        const pc = dessous.cellules[p];
        let racine = racines[r - 1][p];
        if (!pc.glissee && r >= 2 && pc.parents.length === 1) {
          racine = { r: r - 2, j: pc.parents[0] };
          rangs[r - 2].allonge[racine.j] += 1;
        }
        if (racine) rangs[racine.r].relief[racine.j] = cote;
      }
    });
  });
}

/**
 * Détour du fil autour d'un groupe de mailles, depuis le point P (un pont) : il monte à la hauteur y, passe du côté
 * où l'on tricote (cote : +1 l'endroit) de xA à xB, fait le tour, revient derrière, et redescend en P.
 * Une ceinture (maille passée par-dessus) fait 1 tour ; un cluster en fait plusieurs, les uns au-dessus des autres.
 */
function tourDeFil(P, { xA, xB, y, cote, tours = 1 }) {
  const out = [];
  const zDevant = cote * (MODELE.D + 0.42);
  const zDerriere = -cote * (MODELE.D + 0.26);
  const dir = Math.sign(xB - xA) || 1;
  const [px, py, pz] = P;
  const segment = (a, b, nb) => {
    for (let i = 1; i <= nb; i++) {
      const t = i / nb;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  };
  let cur = [px, py, pz];
  for (let k = 0; k < tours; k++) {
    const yk = y + k * 0.21;
    const debut = [xA, yk, zDevant];
    segment(cur, debut, k ? 4 : 6);
    // Devant, de xA à xB, un peu tendu (léger creux au milieu).
    for (let i = 1; i <= 16; i++) {
      const t = i / 16;
      out.push([xA + (xB - xA) * t, yk - 0.06 * Math.sin(Math.PI * t), zDevant]);
    }
    // Le tour du bout.
    for (let i = 1; i <= 6; i++) {
      const th = (Math.PI * i) / 6;
      out.push([xB + dir * 0.16 * Math.sin(th), yk + 0.04 * Math.sin(th), (zDevant + zDerriere) / 2 + ((zDevant - zDerriere) / 2) * Math.cos(th)]);
    }
    // Derrière, retour vers xA.
    for (let i = 1; i <= 10; i++) {
      const t = i / 10;
      out.push([xB + (xA - xB) * t, yk + 0.05, zDerriere]);
    }
    cur = out[out.length - 1];
  }
  segment(cur, [px, py, pz], 6);
  return out;
}

/** Ajoute à la ligne le fil qui va de son dernier point jusqu'à B, sans saut. */
function relier(ligne, B) {
  const A = ligne[ligne.length - 1];
  const d = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
  if (d < 0.02) return;
  // Le lien reste au milieu de l'épaisseur du tissu : caché par le brin du dessus vu de l'endroit, et par celui du
  // dessous vu de l'envers (passé derrière, il faisait des barres sur l'envers).
  const nb = Math.max(2, Math.ceil(d / 0.18));
  for (let i = 1; i < nb; i++) {
    const t = i / nb;
    ligne.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
  }
  ligne.push(B);
}

/** Pont lâche (jeté lâché) depuis le point P : une petite boucle de fil qui retombe. */
function pontLache(P, cote) {
  const [px, py, pz] = P;
  const out = [];
  for (let i = 1; i <= 14; i++) {
    const u = i / 14;
    out.push([px + 0.22 * Math.sin(2 * Math.PI * u), py - 0.5 * Math.sin(Math.PI * u), pz - cote * 0.12 * Math.sin(Math.PI * u)]);
  }
  return out;
}

/**
 * Chemin du fil d'une grille liée (simulerLiens). Options : montage (mailles montées), rangs dessinés [de, a),
 * fenêtre horizontale { xMin, xMax } (en largeurs de maille, depuis le bord gauche du montage).
 * Renvoie { points, largeur, hauteur } centré en (0, 0), comme cheminDuFil.
 */
export function cheminDuFilLie(grille, { montage, de = 0, a = grille.length, fenetre = null } = {}, modele = MODELE) {
  const { pas, H, A, D, points: N } = modele;
  const places = placerLesMailles(grille, montage);
  const nR = a - de;
  const y0 = -((nR - 1) * pas) / 2;
  let xmin = Infinity;
  let xmax = -Infinity;
  const lignes = [];
  for (let r = de; r < a; r++) {
    const { cellules, X, tete, retrait, gonfle, allonge, cheval, relief, croise, bombe } = places[r];
    // Relief des torsades aux ponts : la moyenne des deux mailles (le fil reste continu).
    const bombePont = (k) => ((k > 0 ? bombe[k - 1] : bombe[k]) + (k < n ? bombe[k] : bombe[k - 1])) / 2;
    const n = X.length;
    const B = Array.from({ length: n + 1 }, (_, j) => (j === 0 ? X[0] - 0.5 : j === n ? X[n - 1] + 0.5 : (X[j - 1] + X[j]) / 2));
    // Un pont qui touche un jeté reste haut (le jeté n'est retenu par aucune maille).
    const creux = B.map((_, j) => ((j > 0 && cellules[j - 1].jete) || (j < n && cellules[j].jete) ? 0.3 : 1));
    let j0 = 0;
    let j1 = n;
    if (fenetre) {
      while (j0 < n && X[j0] < fenetre.xMin) j0++;
      j1 = j0;
      while (j1 < n && X[j1] < fenetre.xMax) j1++;
    }
    if (j1 <= j0) continue;
    xmin = Math.min(xmin, B[j0]);
    xmax = Math.max(xmax, B[j1]);
    const yr = y0 + (r - de) * pas;
    // Point d'un pont (entre deux mailles) : le même pour les deux mailles qui le partagent.
    const sensPont = (k) => {
      const g = k > 0 ? cellules[k - 1].sens : cellules[k].sens;
      const d = k < n ? cellules[k].sens : cellules[k - 1].sens;
      return (g + d) / 2;
    };
    const pont = (k) => [B[k], yr - H + (1 - creux[k]) * H, -sensPont(k) * D];
    // Détours du fil, rangés par pont : ceintures, tours d'un cluster, pont lâche.
    const detours = new Map();
    const ajouter = (k, f) => {
      if (k < j0 || k > j1) return;
      if (!detours.has(k)) detours.set(k, []);
      detours.get(k).push(f);
    };
    cellules.forEach((c, j) => {
      for (const [cle, hauteur, tours] of [["ceinture", 0.05, 1], ["cluster", -0.62, 0]]) {
        const e = c[cle];
        if (!e) continue;
        const cote = e.cote;
        const g = cote > 0 ? j - e.sur + 1 : j;
        const d = cote > 0 ? j : j + e.sur - 1;
        if (g < 0 || d >= n || g < j0 || d >= j1) continue; // groupe entier dans la fenêtre seulement
        const k = cote > 0 ? d + 1 : g; // l'origine : le côté où l'on a commencé
        // La ceinture s'arrête un peu avant le bout : deux ceintures voisines ne se touchent pas.
        const xBout = cote > 0 ? B[g] + 0.16 : B[d + 1] - 0.16;
        ajouter(k, (P) => tourDeFil(P, { xA: B[k], xB: xBout, y: yr + hauteur * H, cote, tours: tours || e.tours || 1 }));
      }
      if (c.lacheApres) {
        const k = c.lacheApres > 0 ? j : j + 1;
        ajouter(k, (P) => pontLache(P, c.lacheApres));
      }
    });
    const ligne = [];
    const placerDetours = (k) => {
      for (const f of detours.get(k) || []) ligne.push(...f(ligne[ligne.length - 1]));
    };
    for (let j = j0; j < j1; j++) {
      const c = cellules[j];
      const pts = [];
      if (c.glissee && !cheval[j]) {
        // Maille glissée : le fil du rang passe tout droit, devant (barrette) ou derrière la maille qui monte.
        const [xa, ya, za] = pont(j);
        const [xe, ye, ze] = pont(j + 1);
        const zf = (c.fil === "derriere" ? -1 : 1) * (D + ECART_BARRETTE);
        for (let i = 0; i <= N; i++) {
          const t = i / N;
          const b = Math.pow(Math.sin(Math.PI * t), 0.6);
          pts.push([xa + (xe - xa) * t, ya + (ye - ya) * t + 0.4 * H * Math.sin(Math.PI * t), (za + (ze - za) * t) * (1 - b) + zf * b]);
        }
      } else {
        const w = B[j + 1] - B[j];
        const long = allonge[j];
        const Ae = c.jete ? A * 0.2 : A * Math.min(1.3, Math.max(0.6, w)) * (long ? 0.75 : 1) * (cheval[j] ? 0.9 : 1);
        const s0 = c.sens;
        const sg = j > 0 ? cellules[j - 1].sens : s0;
        const sd = j + 1 < n ? cellules[j + 1].sens : s0;
        // Une maille longue a plus de points (sinon ses jambes feraient des sauts).
        const Nc = N * (1 + long + (cheval[j] ? 1 : 0));
        for (let i = 0; i <= Nc; i++) {
          const t = i / Nc;
          const phi = 2 * Math.PI * (t - 0.5);
          const cos = Math.cos(phi);
          const xb = phi < 0 ? B[j] + ((X[j] - B[j]) * (phi + Math.PI)) / Math.PI : X[j] + ((B[j + 1] - X[j]) * phi) / Math.PI;
          const bosse = Math.pow((1 + cos) / 2, 1.5);
          const remonte = cos < 0 ? (1 - (phi < 0 ? creux[j] : creux[j + 1])) * H * -cos : 0;
          let s = s0;
          if (t < 0.22 && sg !== s0) {
            const g = lisse(0.5 + t / 0.44);
            s = s0 * g + sg * (1 - g);
          } else if (t > 0.78 && sd !== s0) {
            const g = lisse(0.5 + (1 - t) / 0.44);
            s = s0 * g + sd * (1 - g);
          }
          const profond = c.jete ? 0.35 : 1;
          const haut = Math.max(0, cos);
          let x = xb + Ae * Math.sin(2 * phi) + tete[j] * bosse;
          // Maille allongée (glissée au-dessus, ou traversée par une maille double) : la boucle monte d'autant de rangs.
          let y = yr + H * cos + remonte + long * pas * haut;
          let z = -s * D * Math.cos(2 * phi) * profond - s0 * retrait[j] * bosse + gonfle[j] * Math.sqrt((1 + cos) / 2);
          // Relief des côtes de mailles doubles et brioche.
          if (relief[j]) z += relief[j] * GONFLE_DOUBLE * Math.sqrt((1 + cos) / 2);
          if (bombe[j] || bombePont(j) || bombePont(j + 1)) {
            const m = Math.sin(Math.PI * t);
            z += bombe[j] * m + (bombePont(j) * (1 - t) + bombePont(j + 1) * t) * (1 - m);
          }
          if (croise[j].length) {
            // Torsade : la colonne glisse vers sa nouvelle place, le brin du dessus passe devant et s'élargit.
            const e = effetDesCroisements(croise[j], r, r + (y - yr) / pas);
            x = X[j] + (x - X[j]) * (1 + e.elargit) + e.dx;
            z += e.dz;
            if (e.serre) {
              if (e.serre.voisine !== undefined) x += Math.sign(e.serre.milieu - X[j]) * e.serre.voisine;
              else x += (X[j] + e.dx - e.serre.milieu) * e.serre.etale; // la colonne s'étale, la maille garde sa forme
            }
          }
          if (cheval[j]) {
            // Maille à cheval : elle ne retient plus rien et se pose devant (du côté où se voit la maille double).
            // Le haut bascule vers l'arrière : la maille passe par-dessus la maille allongée, comme un jeté.
            // Seule la tête passe devant (en arche sur le haut de la maille allongée) ; les jambes restent dans le tissu.
            const m = Math.pow((1 + cos) / 2, 2);
            z = z * (1 - m) + m * cheval[j] * (D + CHEVAL + GONFLE_DOUBLE);
            y += 0.18 * pas * haut;
          }
          pts.push([x, y, z]);
        }
      }
      if (j === j0) {
        ligne.push(pts[0]);
        placerDetours(j);
      } else {
        placerDetours(j);
        // Deux mailles voisines décalées (torsade) : le fil qui les relie passe derrière la plus en arrière des deux.
        if (croise[j].length || croise[j - 1].length) relier(ligne, pts[0]);
      }
      for (let i = 1; i < pts.length; i++) ligne.push(pts[i]);
    }
    placerDetours(j1);
    lignes.push(ligne);
  }
  // Centrage et lisières, comme cheminDuFil.
  const cx = (xmin + xmax) / 2;
  const chemin = [];
  lignes.forEach((l, r) => {
    const ligne = l.map(([x, y, z]) => [x - cx, y, z]);
    if (r % 2 === 1) ligne.reverse();
    if (chemin.length) {
      const [xa, ya, za] = chemin[chemin.length - 1];
      const [xb, yb, zb] = ligne[0];
      const cote = xa > 0 ? 1 : -1;
      for (let k = 1; k < 10; k++) {
        const t = k / 10;
        chemin.push([xa + (xb - xa) * t + cote * 0.32 * Math.sin(Math.PI * t), ya + (yb - ya) * t, za + (zb - za) * t]);
      }
    }
    chemin.push(...ligne);
  });
  return { points: chemin, largeur: fenetre ? fenetre.xMax - fenetre.xMin : xmax - xmin, hauteur: (nR - 1) * pas + 2 * H };
}

/**
 * Cadrage d'un point à torsades : décale la fenêtre [xMin, xMin + largeur) d'au plus un motif (L mailles) pour que
 * ses bords ne coupent pas une torsade (sinon la moitié des mailles croisées manquerait). Sans torsade, xMin.
 */
export function fenetreSansCroisement(grille, montage, xMin, largeur, L) {
  if (!grille.some((rang) => rang.some((c) => c.torsade))) return xMin;
  const places = placerLesMailles(grille, montage);
  const coupe = (x0) => {
    let n = 0;
    for (const rang of places) {
      for (const g of groupesDeTorsades(rang.cellules)) {
        const lo = rang.X[g[0]] - 0.5;
        const hi = rang.X[g[g.length - 1]] + 0.5;
        for (const bord of [x0, x0 + largeur]) if (bord > lo + 0.25 && bord < hi - 0.25) n++;
      }
    }
    return n;
  };
  let meilleur = xMin;
  let min = Infinity;
  for (let d = 0; d < L; d++) {
    for (const x0 of d ? [xMin + d, xMin - d] : [xMin]) {
      const n = coupe(x0);
      if (n < min) [meilleur, min] = [x0, n];
      if (!n) return x0;
    }
  }
  return meilleur;
}

/** Nombre de mailles d'un tricot à plat d'au moins `motifs` répétitions, qui tombe juste à chaque rang. */
const largeurDuTricot = (point, motifs) => maillesLesPlusProches({ ...point, miseEnPlace: [] }, motifs * largeurMotif(point), "plat");

/**
 * Échantillon fil par fil d'un point lié : un nombre entier de motifs (au moins `mailles` × `rangs` quand c'est
 * possible, sans dépasser `max` mailles), pris au milieu d'un tricot plus large. Renvoie le chemin et la taille, ou null.
 */
export function echantillonLie(point, { mailles = 16, rangs = 20, max = 900 } = {}) {
  if (!pointLie(point)) return null;
  const L = largeurMotif(point);
  const Hm = point.rangs.length;
  let nx = Math.max(1, Math.ceil(mailles / L));
  let ny = Math.max(1, Math.ceil(rangs / Hm));
  while (nx * L * ny * Hm > max && (nx > 1 || ny > 1)) {
    if (nx * L >= ny * Hm && nx > 1) nx--;
    else if (ny > 1) ny--;
    else nx--;
  }
  const total = largeurDuTricot(point, nx + 4);
  const sim = total && simulerLiens(point, { mailles: total, rangs: ny * Hm });
  if (!sim?.ok) return null;
  const xMin = fenetreSansCroisement(sim.grille, total, Math.round(total / 2 - (nx * L) / 2), nx * L, L);
  const fenetre = { xMin, xMax: xMin + nx * L };
  const fil = cheminDuFilLie(sim.grille, { montage: total, fenetre });
  return { ...fil, mailles: nx * L, rangs: ny * Hm };
}

/**
 * Une répétition du motif d'un point lié, avec une maille et un rang de voisinage tout autour (pour les textures
 * cuites, qui se répètent sans couture). Renvoie { points, mailles, rangs } ou null.
 */
export function tuileLiee(point) {
  if (!pointLie(point)) return null;
  const L = largeurMotif(point);
  const Hm = point.rangs.length;
  const total = largeurDuTricot(point, 5);
  const sim = total && simulerLiens(point, { mailles: total, rangs: 3 * Hm });
  if (!sim?.ok) return null;
  const xMin = fenetreSansCroisement(sim.grille, total, Math.round(total / 2 - L / 2), L, L);
  const fenetre = { xMin: xMin - 1, xMax: xMin + L + 1 };
  const fil = cheminDuFilLie(sim.grille, { montage: total, de: Hm - 1, a: 2 * Hm + 1, fenetre });
  return { points: fil.points, mailles: L, rangs: Hm };
}
