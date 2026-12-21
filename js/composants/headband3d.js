// Le headband fini en 3D (E4-35, 0.27.0, décision du 26/11) : sur la tête de mannequin du bonnet, la bande rigide
// moulée dessus, en biais (plus haut sur le front, plus bas derrière), sans physique de tissu.
// Textures cuites de chaque zone (corps ou sections, bandes, colonnes), dans la couleur de chaque laine ;
// les rangs font le tour de la tête, les mailles vont d'un bord à l'autre ; la couture des bouts est derrière.
// Un doigt tourne autour, deux doigts zooment ; « Recentrer la vue ».

import { useEffect, useRef, useState } from "preact/hooks";
import { html } from "../html.js";
import { pointParId } from "../catalogue/points.js";
import { couleurDeLaine } from "./piece.js";
import { fabriqueDeMatieres, tuileDuRect } from "./piece3d.js";
import { nuancesLaine } from "../donnees/couleur.js";
import { liberer } from "../rendu/cuisson.js";
import { environnement, libererEnvironnement } from "../rendu/lumiere.js";
import { pixelsPour10cm, echelleAffichee } from "../rendu/tube.js";
import { profilDeTete, APLATISSEMENT } from "../rendu/tete.js";
import { placeDuHeadband, pointDuHeadband, nappeDuHeadband, morceauxDuHeadband, ECART_HEADBAND } from "../rendu/bandeau.js";
import { teteDuHeadband } from "../donnees/projets.js";
import { chargerThree } from "./echantillon3d.js";
import { IconeRecentrer } from "./icones.js";

const FOV = 34;
const minuscule = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const cm = (x) => String(Math.round(x * 2) / 2).replace(".", ",");

function geometrie(THREE, { positions, normales, uv, index }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normales, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/** Le texte qui décrit la vue (lecteurs d'écran). */
export function descriptionDuHeadband(projet, plan, laines = []) {
  const tete = teteDuHeadband(projet.taille);
  const morceaux = [`Headband en 3D sur une tête de mannequin de ${Math.round(tete)} cm de tour : une bande de ${cm(plan.longueur.reelleCm)} cm de long et ${cm(plan.largeur.reelleCm)} cm de large, cousue derrière la tête`];
  const parties = plan.blocs;
  for (const b of parties) {
    const l = laines.find((x) => x.id === (b.laineId || projet.laineId));
    const quoi = parties.length > 1 ? b.nom || (b.zone === "bande" ? "bande" : "corps") : "bande";
    morceaux.push(`${quoi} en ${b.colonnes?.length ? `${b.colonnes.length} colonnes` : minuscule(pointParId(b.pointId)?.nom || "")}${l && laines.length > 1 ? ` « ${l.nom} »` : ""}`);
  }
  return morceaux.join(", ") + ". Glisse un doigt pour tourner autour, pince pour zoomer.";
}

export function Headband3D({ projet, plan, couleur, laines = [], densites = {}, hauteur = 440 }) {
  const boite = useRef(null);
  const echelle = useRef(null);
  const commandes = useRef(null);
  const [etat, setEtat] = useState("chargement");

  useEffect(() => {
    let annule = false;
    let nettoyer = () => {};
    setEtat("chargement");
    chargerThree()
      .then((outils) => {
        const { THREE, OrbitControls } = outils;
        if (annule || !boite.current) return;
        const largeurPx = boite.current.clientWidth || 340;
        let renderer;
        try {
          renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
        } catch {
          return setEtat("impossible");
        }
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        renderer.setSize(largeurPx, hauteur);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        boite.current.appendChild(renderer.domElement);
        renderer.domElement.setAttribute("role", "img");
        renderer.domElement.setAttribute("aria-label", descriptionDuHeadband(projet, plan, laines));

        const scene = new THREE.Scene();
        scene.background = new THREE.Color("#EDE4D6");
        const camera = new THREE.PerspectiveCamera(FOV, largeurPx / hauteur, 1, 3000);
        const geometries = [];
        const aJeter = [];
        const poser = (g, materiau, parent = scene) => {
          geometries.push(g);
          const m = new THREE.Mesh(g, materiau);
          m.castShadow = true;
          m.receiveShadow = true;
          parent.add(m);
          return m;
        };

        // ---- La tête, le cou, le pied (ceux du bonnet) ----
        const tete = profilDeTete(teteDuHeadband(projet.taille) || 56);
        const toile = new THREE.MeshStandardMaterial({ color: "#E6D9C3", roughness: 0.95 });
        const bois = new THREE.MeshStandardMaterial({ color: "#B08A5E", roughness: 0.7 });
        aJeter.push(toile, bois);
        const groupe = new THREE.Group();
        groupe.scale.set(APLATISSEMENT.x, 1, APLATISSEMENT.z);
        scene.add(groupe);
        const contour = tete.points.filter((_, i) => i % 15 === 0).map((p) => new THREE.Vector2(Math.max(p.r, 0.001), p.y)).reverse();
        poser(new THREE.LatheGeometry(contour, 96), toile, groupe);
        const cou = poser(new THREE.CylinderGeometry(5.2 * tete.echelle, 5.6 * tete.echelle, 10, 48), toile);
        cou.position.y = -2;
        const pied = poser(new THREE.CylinderGeometry(1.2, 1.2, 14, 20), bois);
        pied.position.y = -14;
        const socle = poser(new THREE.CylinderGeometry(7, 8, 2, 48), bois);
        socle.position.y = -21;

        // ---- La bande : un morceau par bloc (et par colonne), dans la couleur de sa laine ----
        const { matiere, materiaux } = fabriqueDeMatieres(THREE, renderer);
        const tuiles = new Map();
        const tuile = (pointId, densite) => {
          if (!tuiles.has(pointId)) tuiles.set(pointId, tuileDuRect(THREE, renderer, { pointId }, densite ? { ...densites, [pointId]: densite } : densites) || { l: 1, h: 1 });
          return tuiles.get(pointId);
        };
        const largeur = plan.largeur.reelleCm;
        const longueur = plan.longueur.reelleCm;
        const place = placeDuHeadband(tete, largeur);
        const intarsia = (b, c) => (c?.laineId ? c.laineId : b.laineId);
        for (const m of morceauxDuHeadband(plan.blocs, largeur)) {
          const b = plan.blocs.find((x) => x.id === m.blocId);
          const c = m.colonne === null ? null : b.colonnes[m.colonne];
          const pointId = c ? c.pointId : b.pointId;
          if (!pointParId(pointId)) continue;
          const n = nappeDuHeadband({ profil: tete, place, w0: m.w0, w1: m.w1, t0: m.t0, t1: m.t1, longueurCm: longueur, tuile: tuile(pointId, (c || b).densite) });
          poser(geometrie(THREE, n), matiere(pointId, couleurDeLaine(intarsia(b, c), couleur, laines), "endroit"));
        }
        // Les deux bords de la bande, à peine arrondis (l'épaisseur du tricot), dans la laine du premier bloc.
        const premier = plan.blocs[0];
        const matBord = matiere(premier.pointId, couleurDeLaine(premier.laineId, couleur, laines), "endroit");
        for (const w of [0, largeur]) {
          const pts = [];
          for (let k = 0; k <= 160; k++) pts.push(new THREE.Vector3(...pointDuHeadband(tete, place, w - largeur / 2, k / 160, ECART_HEADBAND - 0.05)));
          poser(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 320, 0.24, 8, true), matBord);
        }
        // La couture des deux bouts, derrière : une ligne discrète, un peu plus foncée.
        {
          const pts = [];
          for (let k = 0; k <= 20; k++) pts.push(new THREE.Vector3(...pointDuHeadband(tete, place, -largeur / 2 + (largeur * k) / 20, 0, ECART_HEADBAND + 0.08)));
          const teinte = new THREE.Color(nuancesLaine(couleurDeLaine(premier.laineId, couleur, laines)).maille).multiplyScalar(0.6);
          const mat = new THREE.MeshStandardMaterial({ color: teinte, roughness: 1 });
          aJeter.push(mat);
          poser(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.22, 8, false), mat);
        }

        // ---- Le fond ----
        const sol = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ color: "#5A4632", opacity: 0.22 }));
        sol.rotation.x = -Math.PI / 2;
        sol.position.y = -22;
        sol.receiveShadow = true;
        scene.add(sol);
        aJeter.push(sol.geometry, sol.material);

        // ---- La lumière : comme le snood ----
        scene.environment = environnement(THREE, outils.RoomEnvironment, renderer);
        scene.environmentIntensity = 0.3;
        scene.add(new THREE.HemisphereLight("#FFF7EC", "#8C7A66", 0.3));
        const soleil = new THREE.DirectionalLight("#FFF1DE", 2.6);
        soleil.position.set(-36, 90, 54);
        soleil.castShadow = true;
        soleil.shadow.mapSize.set(2048, 2048);
        Object.assign(soleil.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 300 });
        soleil.shadow.bias = -0.0004;
        soleil.shadow.normalBias = 0.02;
        scene.add(soleil);
        const contre = new THREE.DirectionalLight("#FFFFFF", 0.5);
        contre.position.set(30, 12, -60);
        scene.add(contre);

        // ---- Caméra et commandes ----
        const centre = new THREE.Vector3(0, tete.hauteur * 0.6, 0);
        const controles = new OrbitControls(camera, renderer.domElement);
        controles.enableDamping = true;
        controles.dampingFactor = 0.12;
        controles.enablePan = false;
        controles.target.copy(centre);
        // De bien au-dessus jusqu'à un peu sous la vue de côté (pour voir le bas de la bande derrière).
        controles.minPolarAngle = Math.PI * 0.15;
        controles.maxPolarAngle = Math.PI * 0.56;
        const depart = (tete.hauteur * 2.3) / Math.tan((FOV * Math.PI) / 360) / 2;
        controles.minDistance = tete.rayon + 6;
        controles.maxDistance = depart * 1.6;
        const viser = () => {
          const polaire = Math.PI * 0.44;
          const azimut = 0.6;
          camera.position.set(
            centre.x + depart * Math.sin(polaire) * Math.sin(azimut),
            centre.y + depart * Math.cos(polaire),
            centre.z + depart * Math.sin(polaire) * Math.cos(azimut),
          );
          controles.update();
        };
        viser();

        const majEchelle = () => {
          if (!echelle.current) return;
          const distance = camera.position.distanceTo(controles.target);
          const px = pixelsPour10cm({ distance, rayon: tete.rayon, hauteurPx: hauteur, fov: FOV }) / 10;
          const { cm, px: l } = echelleAffichee(px);
          echelle.current.style.setProperty("--longueur", `${Math.round(l)}px`);
          echelle.current.querySelector("span").textContent = `${cm} cm`;
        };

        let enCours = true;
        let aDessiner = true;
        controles.addEventListener("change", () => {
          aDessiner = true;
          majEchelle();
        });
        const boucle = () => {
          if (!enCours) return;
          controles.update();
          if (aDessiner) {
            renderer.render(scene, camera);
            aDessiner = false;
          }
          requestAnimationFrame(boucle);
        };
        majEchelle();
        renderer.render(scene, camera);
        setEtat("pret");
        requestAnimationFrame(boucle);
        commandes.current = {
          recentrer: () => { viser(); aDessiner = true; majEchelle(); },
          // Pour les vérifications d'écran : une vue donnée (angle polaire et azimut en radians, distance).
          vue: (polaire, azimut, distance = depart) => {
            camera.position.set(centre.x + distance * Math.sin(polaire) * Math.sin(azimut), centre.y + distance * Math.cos(polaire), centre.z + distance * Math.sin(polaire) * Math.cos(azimut));
            controles.update();
            renderer.render(scene, camera);
            majEchelle();
          },
        };
        if (typeof window !== "undefined") window.__vueHeadband = commandes.current.vue;

        const surTaille = () => {
          const l = boite.current?.clientWidth;
          if (!l) return;
          renderer.setSize(l, hauteur);
          camera.aspect = l / hauteur;
          camera.updateProjectionMatrix();
          aDessiner = true;
        };
        window.addEventListener("resize", surTaille);

        nettoyer = () => {
          enCours = false;
          window.removeEventListener("resize", surTaille);
          controles.dispose();
          geometries.forEach((g) => g.dispose());
          for (const m of materiaux.values()) m.dispose();
          aJeter.forEach((x) => x.dispose());
          liberer(renderer);
          libererEnvironnement(renderer);
          renderer.dispose();
          renderer.forceContextLoss?.();
          renderer.domElement.remove();
          commandes.current = null;
          if (typeof window !== "undefined" && window.__vueHeadband) delete window.__vueHeadband;
        };
      })
      .catch((e) => {
        console.error(e);
        if (!annule) setEtat("impossible");
      });
    return () => {
      annule = true;
      nettoyer();
    };
  }, [projet, plan, couleur, laines, hauteur]);

  return html`
    <div class="echantillon-3d">
      <div class="echantillon-3d-scene piece-3d-scene" ref=${boite} style=${`height:${hauteur}px`}>
        ${etat === "chargement" && html`<span class="echantillon-3d-attente">Je tricote ton headband…</span>`}
        ${etat === "impossible" && html`<span class="echantillon-3d-attente">Ce téléphone ne peut pas afficher la 3D ici. Le dessin reste disponible.</span>`}
        <div class="vue3d-echelle" ref=${echelle} aria-hidden="true" hidden=${etat !== "pret"}><i></i><span>10 cm</span></div>
        ${etat === "pret" &&
        html`<button type="button" class="vue3d-recentrer" aria-label="Recentrer la vue" onClick=${() => commandes.current?.recentrer()}>${IconeRecentrer()}</button>
          <p class="vue3d-aide" aria-hidden="true">Tourne la tête avec un doigt · pince pour zoomer</p>`}
      </div>
    </div>`;
}
