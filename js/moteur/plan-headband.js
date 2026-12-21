// Plan d'un headband en bande cousue (E4-34, 0.27.0, décisions du 26/11 et du 21/12) :
// une bande tricotée à plat dans la longueur (on monte la largeur, comme l'écharpe), sans lisière,
// sans bandes latérales ni bordures, puis les deux bouts sont cousus derrière la tête.
// Fonctions pures, testées.

import { planEcharpe } from "./plan.js";

/** Fil à garder au rabattage pour coudre les bouts : environ 3 fois la largeur, au moins 30 cm, arrondi aux 10 cm. */
export const filCoutureHeadband = (largeurCm) => Math.max(30, Math.ceil((3 * largeurCm) / 10) * 10);

/**
 * entree = { largeurCm, longueurCm, blocs, densites }
 * Les blocs : le corps (ou ses sections) et les bandes ajoutées ; pas de bordures ni de bandes latérales.
 */
export function planHeadband({ largeurCm, longueurCm, blocs, densites }) {
  const horizontaux = blocs.filter((b) => b.zone === "corps" || b.zone === "bande");
  const r = planEcharpe({ largeurCm, longueurCm, blocs: horizontaux, densites, lisieres: "aucune" });
  if (!r.ok) return r;
  const plan = r.plan;
  plan.type = "headband";
  plan.forme = "cousue";
  plan.couture = { filCm: filCoutureHeadband(plan.largeur.reelleCm), bouts: true };
  return r;
}
