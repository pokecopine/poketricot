import "fake-indexeddb/auto";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ouvrirVignettes, empreinteDessin, empreinte, cleVignette, NOM_BASE_VIGNETTES, COLLECTION_VIGNETTES,
} from "../js/donnees/vignettes.js";
import { ouvrirBase, COLLECTIONS } from "../js/donnees/db.js";
import { construireSauvegarde } from "../js/donnees/sauvegarde.js";
import { POINTS } from "../js/catalogue/points.js";

let compteur = 0;
const nomUnique = () => `vignettes-${Date.now()}-${compteur++}`;
const image = (n) => new Blob([new Uint8Array(n)], { type: "image/webp" });

test("une vignette gardée se relit, avec son image et son empreinte", async () => {
  const b = await ouvrirVignettes({ nom: nomUnique() });
  await b.ecrire({ pointId: "riz", couleur: "#D07E5B", dessin: "1-abc", image: image(1200) });
  const v = await b.lire(cleVignette("riz", "#D07E5B"));
  assert.equal(v.dessin, "1-abc");
  assert.equal(v.octets, 1200);
  assert.equal(v.image.size, 1200);
  assert.equal(await b.lire(cleVignette("riz", "#000000")), null, "une autre couleur est une autre vignette");
  b.fermer();
});

test("compter, puis tout effacer", async () => {
  const b = await ouvrirVignettes({ nom: nomUnique() });
  assert.deepEqual(await b.compter(), { nombre: 0, octets: 0 });
  await b.ecrire({ pointId: "riz", couleur: "#111111", dessin: "1-a", image: image(1000) });
  await b.ecrire({ pointId: "mousse", couleur: "#111111", dessin: "1-b", image: image(500) });
  await b.ecrire({ pointId: "riz", couleur: "#111111", dessin: "1-a", image: image(800) }); // remplace
  assert.deepEqual(await b.compter(), { nombre: 2, octets: 1300 });
  await b.effacerTout();
  assert.deepEqual(await b.compter(), { nombre: 0, octets: 0 });
  b.fermer();
});

test("le ménage efface les vignettes d'un ancien dessin ou d'un point disparu", async () => {
  const b = await ouvrirVignettes({ nom: nomUnique() });
  await b.ecrire({ pointId: "riz", couleur: "#111111", dessin: "2-a", image: image(10) });
  await b.ecrire({ pointId: "mousse", couleur: "#111111", dessin: "1-b", image: image(10) });
  await b.ecrire({ pointId: "disparu", couleur: "#111111", dessin: "2-c", image: image(10) });
  const attendus = { riz: "2-a", mousse: "2-b" };
  assert.equal(await b.faireLeMenage((id) => attendus[id] ?? null), 2);
  assert.ok(await b.lire(cleVignette("riz", "#111111")));
  assert.equal(await b.lire(cleVignette("mousse", "#111111")), null);
  assert.equal(await b.lire(cleVignette("disparu", "#111111")), null);
  b.fermer();
});

test("l'empreinte du dessin change avec la version du rendu et avec la recette du point", () => {
  const riz = POINTS.find((p) => p.id === "riz");
  const e1 = empreinteDessin(riz, 1);
  assert.equal(empreinteDessin(riz, 1), e1, "stable");
  assert.notEqual(empreinteDessin(riz, 2), e1, "nouvelle version du rendu");
  const autre = { ...riz, rangs: [...riz.rangs, riz.rangs[0]] };
  assert.notEqual(empreinteDessin(autre, 1), e1, "recette changée");
  assert.match(empreinte("abc"), /^[0-9a-f]{8}$/);
  const toutes = new Set(POINTS.map((p) => empreinteDessin(p, 1)));
  assert.equal(toutes.size, POINTS.length, "une empreinte par point");
});

test("les vignettes ne sont ni dans la base principale ni dans la sauvegarde", async () => {
  assert.notEqual(NOM_BASE_VIGNETTES, "createur-patrons");
  assert.ok(!COLLECTIONS.includes(COLLECTION_VIGNETTES));
  const base = await ouvrirBase({ nom: nomUnique() });
  assert.ok(!Array.from(base.db.objectStoreNames).includes(COLLECTION_VIGNETTES));
  const s = construireSauvegarde(await base.toutLire());
  assert.ok(!(COLLECTION_VIGNETTES in s.donnees));
  base.fermer();
});
