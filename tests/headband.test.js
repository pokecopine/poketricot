// Tests du headband en bande cousue (E4-33 à E4-35, 0.27.0) : taille, avis des points, plan, patron, suivi, 3D.
import { test } from "node:test";
import assert from "node:assert/strict";
import { POINTS, avisPour } from "../js/catalogue/points.js";
import { avisHeadband } from "../js/catalogue/headband.js";
import { planHeadband, filCoutureHeadband } from "../js/moteur/plan-headband.js";
import { verifierPlan } from "../js/moteur/plan.js";
import { genererPatron, pasDuSuivi } from "../js/moteur/patron.js";
import { aiguilleDansLaFourchette } from "../js/moteur/aiguille.js";
import {
  nouveauProjet, calculerProjet, avecPointPrincipal, nomPropose, texteSuivi, largeurDuBlocCm, enRond,
  TAILLES_HEADBAND, ligneHeadband, longueurHeadband, avecTailleHeadband, teteDuHeadband, fourchetteLargeur,
} from "../js/donnees/projets.js";

const d = (mailles, rangs) => ({ mailles, rangs, statut: "mesuree" });
const laine = {
  id: "L1", nom: "Sauge", epaisseur: "aran", couleur: "#9DB7A2",
  quantite: { mode: "etiquette", metresParPelote: 100, grammesParPelote: 50, pelotes: 2 },
  echantillonEtiquette: { mailles: 18, aiguilleMm: 4.5 },
};
const aiguilles = { id: "A1", tailleMm: 4.5, cableCm: 80 };
const ech = { id: "E1", laineId: "L1", tailleAiguille: 4.5, pointId: "riz", mode: "plat", maillesPour10cm: 17, rangsPour10cm: 26, date: "2026-12-21" };
const projetRiz = () => avecPointPrincipal({ ...nouveauProjet({ type: "headband" }), id: "H1", laineId: "L1", aiguillesId: "A1" }, "riz");
const calcul = (p) => calculerProjet({ projet: p, laine, aiguilles, echantillons: [ech] });

test("un nouveau headband : bande cousue, adulte 48 × 10 cm, tout dans le point principal, à plat sans lisière", () => {
  const p = nouveauProjet({ type: "headband" });
  assert.deepEqual([p.type, p.mode, p.lisieres, p.nom, enRond(p)], ["headband", "plat", "aucune", "Headband", false]);
  assert.deepEqual(p.taille, { forme: "cousue", preset: "adulte", teteCm: null, longueurCm: 48, largeurCm: 10 });
  assert.deepEqual(p.blocs.map((b) => [b.id, b.zone]), [["corps", "corps"]]);
  assert.equal(nomPropose("headband", laine), "Headband sauge");
  assert.equal(largeurDuBlocCm(p, p.blocs[0]), 10);
});

test("les tailles du tableau de Deborah : longueur au milieu, largeur au milieu de la fourchette", () => {
  assert.deepEqual(TAILLES_HEADBAND.map((t) => [t.preset, t.longueurCm, t.largeur]), [["1-3", 40.5, [7, 8]], ["3-12", 44.5, [8, 9]], ["adulte", 48, [9, 11]]]);
  const p = nouveauProjet({ type: "headband" });
  const q = avecTailleHeadband(p, { preset: "1-3" });
  assert.deepEqual([q.taille.longueurCm, q.taille.largeurCm, teteDuHeadband(q.taille)], [40.5, 7.5, 47.5]);
  const r = avecTailleHeadband(p, { preset: "3-12" });
  assert.deepEqual([r.taille.longueurCm, r.taille.largeurCm], [44.5, 8.5]);
});

test("un tour mesuré : 84 % du tour, ligne du tableau qui le contient, bornes de 40 à 66 cm", () => {
  assert.equal(ligneHeadband(40).preset, "1-3");
  assert.equal(ligneHeadband(50).preset, "1-3");
  assert.equal(ligneHeadband(50.5).preset, "3-12");
  assert.equal(ligneHeadband(55).preset, "3-12");
  assert.equal(ligneHeadband(56).preset, "adulte");
  assert.equal(ligneHeadband(66).preset, "adulte");
  const p = avecTailleHeadband(nouveauProjet({ type: "headband" }), { teteCm: 57 });
  assert.deepEqual([p.taille.preset, p.taille.teteCm, p.taille.longueurCm, p.taille.largeurCm], ["mesure", 57, 48, 10]);
  assert.equal(longueurHeadband({ preset: "mesure", teteCm: 52 }), 43.5);
  assert.equal(avecTailleHeadband(p, { teteCm: 30 }).taille.teteCm, 40);
  assert.equal(avecTailleHeadband(p, { teteCm: 80 }).taille.teteCm, 66);
  // Passer à un tour d'une autre ligne remet la largeur au milieu de sa fourchette.
  const enfant = avecTailleHeadband(p, { teteCm: 48 });
  assert.deepEqual([enfant.taille.largeurCm, fourchetteLargeur(enfant.taille)], [7.5, [7, 8]]);
});

test("la largeur se règle par 0,5 cm, dans la fourchette seulement", () => {
  const p = nouveauProjet({ type: "headband" });
  assert.equal(avecTailleHeadband(p, { largeurCm: 10.5 }).taille.largeurCm, 10.5);
  assert.equal(avecTailleHeadband(p, { largeurCm: 12 }).taille.largeurCm, 11);
  assert.equal(avecTailleHeadband(p, { largeurCm: 8 }).taille.largeurCm, 9);
  // Une largeur choisie reste tant que la ligne ne change pas.
  const q = avecTailleHeadband(avecTailleHeadband(p, { largeurCm: 9.5 }), { teteCm: 58 });
  assert.equal(q.taille.largeurCm, 9.5);
});

test("avis des points : un point qui roule est peu adapté, les ajourés possibles", () => {
  const jersey = POINTS.find((p) => p.id === "jersey");
  assert.equal(avisHeadband(jersey).avis, "deconseille");
  assert.match(avisHeadband(jersey).raison, /enroulerait/);
  assert.equal(avisPour(POINTS.find((p) => p.id === "cotes-1-1"), "headband").avis, "conseille");
  for (const p of POINTS.filter((x) => x.famille === "ajoures" && !x.proprietes.roule)) assert.equal(avisHeadband(p).avis, "possible");
  for (const p of POINTS) assert.ok(["conseille", "possible", "deconseille"].includes(avisHeadband(p).avis));
});

test("l'aiguille : le bas de la fourchette, pour qu'il tienne bien", () => {
  const c = aiguilleDansLaFourchette({ piece: "headband", point: POINTS.find((p) => p.id === "riz"), fourchette: { min: 4, max: 5 } });
  assert.equal(c.position, "bas");
});

test("le plan : une bande sans lisière ni bordure, et le fil pour coudre les bouts", () => {
  const r = planHeadband({ largeurCm: 10, longueurCm: 48, blocs: [{ id: "corps", zone: "corps", pointId: "riz" }], densites: { riz: d(17, 26) } });
  assert.ok(r.ok);
  assert.deepEqual(r.plan.montage.repartition, { bordD: 0, bandeD: 0, corps: 17, bandeG: 0, bordG: 0 });
  assert.equal(r.plan.type, "headband");
  assert.equal(r.plan.bandesLaterales, null);
  assert.ok(Math.abs(r.plan.longueur.reelleCm - 48) < 1);
  assert.deepEqual(r.plan.couture, { filCm: 30, bouts: true });
  assert.equal(filCoutureHeadband(7.5), 30);
  assert.equal(filCoutureHeadband(11), 40);
  assert.ok(verifierPlan(r.plan).ok);
});

test("chaque point du catalogue donne un headband vérifié", () => {
  for (const p of POINTS) {
    const r = planHeadband({ largeurCm: 10, longueurCm: 48, blocs: [{ id: "corps", zone: "corps", pointId: p.id }], densites: { [p.id]: d(18, 26) } });
    assert.ok(r.ok, `${p.id} : ${r.erreur}`);
    assert.ok(verifierPlan(r.plan).ok, p.id);
  }
});

test("le patron : montage, rangs, rabattage avec le fil gardé, assemblage des bouts, finitions", () => {
  const p = projetRiz();
  const c = calcul(p);
  assert.ok(c.ok, c.erreur);
  const patron = genererPatron({ projet: p, plan: c.plan, laine, aiguilles, echantillon: ech, densites: c.densites, metrage: c.metrage, laineSuffit: c.laineSuffit, laines: [laine], parLaine: c.parLaine });
  assert.deepEqual(patron.etapes.map((e) => e.cle), ["materiel", "montage", "bloc", "rabattage", "assemblage", "finitions"]);
  assert.match(patron.etapes.find((e) => e.cle === "rabattage").texte, /gardant 30 cm : il servira à coudre les deux bouts/);
  assert.match(patron.etapes.find((e) => e.cle === "assemblage").texte, /bord monté contre bord rabattu/);
  assert.ok(patron.techniques.coutureBouts);
  assert.ok(!patron.techniques.matelas);
  assert.ok(!patron.techniques.lisiere, "pas de lisière chaînette");
  assert.match(patron.techniques.blocage.explication, /le headband/);
  assert.match(patron.resume, /bande cousue derrière la tête/);
  assert.equal(pasDuSuivi(patron), patron.rangs.length);
  assert.ok(c.metrage.parLaine.length >= 1 && c.metrage.parBloc.some((b) => b.blocId === "couture"), "fil de couture compté");
  const projet = { ...p, statut: "patron", patron: { nbRangs: patron.rangs.length } };
  assert.equal(texteSuivi(projet, { rangsFaits: 12 }), `Rang 13 sur ${patron.rangs.length} · ${Math.floor((12 / patron.rangs.length) * 100)} %`);
});
