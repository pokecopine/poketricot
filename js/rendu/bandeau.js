// Le headband fini en 3D (E4-35, 0.27.0) : une bande rigide moulée sur la tête de mannequin du bonnet,
// portée en biais (plus haut sur le front, plus bas derrière), sans physique de tissu.
// Fonctions pures (sans Three.js), testées : elles renvoient des tableaux de sommets, de normales,
// de coordonnées de texture et d'indices, que l'écran met dans des BufferGeometry.
//
// Repères : ceux de la tête (tete.js) ; l'angle 0 est le front (z > 0), π l'arrière de la tête.
// La bande est tricotée dans la longueur : ses rangs font le tour de la tête, ses mailles vont d'un bord à l'autre.
// La couture des deux bouts est à l'arrière (angle π) : le tricot part de là (t = 0) et y revient (t = 1).

import { surArc, APLATISSEMENT } from "./tete.js";

/** Écart (cm) entre la tête et la bande. */
export const ECART_HEADBAND = 0.4;
/** Milieu de la bande, en part de l'arc du sommet jusqu'au plus large de la tête : devant et derrière. */
export const BIAIS = { avant: 0.62, arriere: 0.96 };

/** Longueur d'arc (depuis le sommet) du plus large de la tête. */
export function arcDuPlusLarge(profil) {
  let m = profil.points[0];
  for (const p of profil.points) if (p.r > m.r) m = p;
  return m.s;
}

/** Où passe la bande : { avant, arriere, largeur } (arcs du milieu de la bande depuis le sommet, cm). */
export function placeDuHeadband(profil, largeurCm) {
  const e = arcDuPlusLarge(profil);
  // Le bord du haut reste à au moins 2 cm du sommet, même pour une bande large sur une petite tête.
  const avant = Math.max(BIAIS.avant * e, largeurCm / 2 + 2);
  return { avant, arriere: Math.max(avant, BIAIS.arriere * e), largeur: largeurCm };
}

/** Arc du milieu de la bande à l'angle ang (0 devant, π derrière). */
export const milieuDeLaBande = (place, ang) => place.avant + ((place.arriere - place.avant) * (1 - Math.cos(ang))) / 2;

/** Angle d'un point de la bande : t = 0 à la couture (derrière), puis tout le tour. */
export const angleDeLaBande = (t) => Math.PI + 2 * Math.PI * t;

/**
 * Position (x, y, z) d'un point de la bande : w en cm depuis le milieu de la bande (vers le haut de la tête si w > 0),
 * t de 0 à 1 le long de la bande depuis la couture, à `decalage` cm au-dessus de la tête.
 */
export function pointDuHeadband(profil, place, w, t, decalage = ECART_HEADBAND) {
  const ang = angleDeLaBande(t);
  const p = surArc(profil, milieuDeLaBande(place, ang) - w);
  const r = p.r + p.nr * decalage;
  return [r * Math.sin(ang) * APLATISSEMENT.x, p.y + p.ny * decalage, r * Math.cos(ang) * APLATISSEMENT.z];
}

/**
 * Un morceau de la bande : de w0 à w1 (cm en travers, depuis le bas de la bande : 0 = bord du bas, largeur = bord du haut)
 * et de t0 à t1 (le long de la bande, depuis la couture). longueurCm : la longueur tricotée (pour l'échelle des rangs) ;
 * tuile : { l, h } taille (cm) d'une répétition du motif. Coordonnées de texture : u = mailles (en travers),
 * v = rangs (le long de la bande). Renvoie { positions, normales, uv, index }, faces tournées vers l'extérieur.
 */
export function nappeDuHeadband({ profil, place, w0 = 0, w1 = place.largeur, t0 = 0, t1 = 1, longueurCm, tuile = { l: 1, h: 1 }, decalage = ECART_HEADBAND, pasW = 0.5, tours = 160 }) {
  const nw = Math.max(2, Math.ceil(Math.abs(w1 - w0) / pasW));
  const nt = Math.max(4, Math.ceil(tours * Math.abs(t1 - t0)));
  const positions = [];
  const normales = [];
  const uv = [];
  for (let j = 0; j <= nt; j++) {
    const t = t0 + ((t1 - t0) * j) / nt;
    const ang = angleDeLaBande(t);
    const sx = Math.sin(ang);
    const cz = Math.cos(ang);
    const milieu = milieuDeLaBande(place, ang);
    for (let i = 0; i <= nw; i++) {
      const w = w0 + ((w1 - w0) * i) / nw;
      const p = surArc(profil, milieu - (w - place.largeur / 2));
      const r = p.r + p.nr * decalage;
      positions.push(r * sx * APLATISSEMENT.x, p.y + p.ny * decalage, r * cz * APLATISSEMENT.z);
      const nx = (p.nr * sx) / APLATISSEMENT.x;
      const nz = (p.nr * cz) / APLATISSEMENT.z;
      const l = Math.hypot(nx, p.ny, nz) || 1;
      normales.push(nx / l, p.ny / l, nz / l);
      uv.push(w / tuile.l, (t * longueurCm) / tuile.h);
    }
  }
  const index = [];
  for (let j = 0; j < nt; j++) {
    for (let i = 0; i < nw; i++) {
      const a = j * (nw + 1) + i;
      const b = a + nw + 1;
      // w monte vers le sommet, t tourne de l'arrière vers la gauche de la tête : faces vers l'extérieur.
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return { positions, normales, uv, index };
}

/**
 * Les morceaux de la bande : un par bloc (sections et bandes le long de la longueur, dans l'ordre du tricot)
 * et par colonne (en travers). blocs : ceux du plan (hauteurCm le long de la bande ; colonnes avec largeurCm).
 * Renvoie [{ blocId, colonne, t0, t1, w0, w1 }].
 */
export function morceauxDuHeadband(blocs, largeurCm) {
  const total = blocs.reduce((s, b) => s + (b.hauteurCm || 0), 0) || 1;
  const morceaux = [];
  let v = 0;
  for (const b of blocs) {
    const t0 = v / total;
    v += b.hauteurCm || 0;
    const t1 = v / total;
    if (b.colonnes?.length) {
      const somme = b.colonnes.reduce((s, c) => s + (c.largeurCm || 1), 0);
      let w = 0;
      b.colonnes.forEach((c, j) => {
        const dw = (largeurCm * (c.largeurCm || 1)) / somme;
        morceaux.push({ blocId: b.id, colonne: j, t0, t1, w0: w, w1: w + dw });
        w += dw;
      });
    } else morceaux.push({ blocId: b.id, colonne: null, t0, t1, w0: 0, w1: largeurCm });
  }
  return morceaux;
}
