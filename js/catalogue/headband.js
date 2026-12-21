// Avis d'un point pour un headband (0.27.0, choix 6 de `29`). Le catalogue n'a pas de colonne « headband » :
// l'avis est déduit, comme pour les jambières. La bande cousue n'a rien sur les côtés (décision du 21/12) :
// un point qui roule l'enroulerait sur elle-même. Corrigeable point par point dans AVIS_HEADBAND. Pur, testé.

/** Corrections point par point : { [pointId]: { avis, raison? } } (vide en 0.27.0). */
export const AVIS_HEADBAND = {};

export function avisHeadband(point) {
  if (AVIS_HEADBAND[point.id]) return AVIS_HEADBAND[point.id];
  if (point.proprietes?.roule) return { avis: "deconseille", raison: "Il roule : sans rien sur les côtés, la bande s'enroulerait sur elle-même." };
  if (point.famille === "ajoures") return { avis: "possible", raison: "Ajouré : un headband léger, pour la mi-saison." };
  const bonnet = point.ouvrages?.bonnet;
  if (!bonnet || bonnet.avis === "conseille") return { avis: "conseille" };
  return { avis: "possible", raison: "Peu élastique : le headband tiendra un peu moins bien sur la tête." };
}
