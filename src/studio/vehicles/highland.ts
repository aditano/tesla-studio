import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { addFrunkTub, addPanelHitVolume, articulate, panelSpecs } from "./articulate";
import { addCabinKit } from "./cabin";

function highlandRole(name: string, x: number, y: number, z: number) {
  let role = name;
  // The fused body shell is exported almost black and was never tagged as
  // paint, so the configurator recolored only a secondary skin. Both shells
  // are the exterior.
  if (name === "Geohoodsub00021Mtl" || name === "Georimblurlfsub01Mtl")
    role = "exterior_paint";
  if (name === "Georimblurlfsub021Mtl") role = "wheel_finish";
  // The artist shares this white material between the headlights and
  // seat upholstery. Keep the lamps white while recoloring the cabin.
  if (name === "Ln7Mtl") {
    if (z < -1.75 && y > 0.45 && y < 0.95) role = "headlight_led";
    else if (z > -0.6) role = "interior_leather";
  }
  if (name === "Geodoorl2intsub651Mtl") role = "interior_leather";
  // Blue export band behind the screen. Highland dashes are textile, not that blue.
  if (name === "Geodoorlintsub400251Mtl") role = "dashboard";
  if (name === "Geocockpithrsub1031Mtl") role = "carpet";
  if (name === "Geocockpithrsub000921Mtl") role = "display";
  if (
    /Georimblurlfsub01/.test(name) &&
    Math.abs(x) < 0.63 &&
    z > -0.55 &&
    z < 1.07 &&
    y > 0.32 &&
    y < 1.03
  )
    role = "interior_leather";
  if (/window|extwindow|Geodoorl2sub31|Geodoorr2sub31/i.test(name)) {
    // The front lamp cover shares the door-glass material. Treat only the
    // nose as a lens so the windshield stays cabin glass.
    role = z < -1.7 && y > 0.5 && y < 0.82 ? "lamp_lens" : "glass";
  }
  if (name === "Ln12Mtl") role = "taillight_led";
  if (/Tire1/.test(name)) role = "tire_rubber";
  return role;
}

function treatHighland(material: THREE.MeshPhysicalMaterial, name: string, role: string) {
  // Default to FrontSide. The fused shell has overlapping paint skins, and
  // DoubleSide on those faces z-fights into white triangles along the pillars
  // and window frames (especially under SwiftShader).
  material.side = THREE.FrontSide;
  if (
    role === "interior_leather" ||
    role === "dashboard" ||
    role === "carpet" ||
    role === "headliner" ||
    role === "display"
  ) {
    material.side = THREE.DoubleSide;
  }
  if (role === "exterior_paint") {
    material.metalness = 0.28;
    material.roughness = 0.22;
    material.clearcoat = 1;
    material.clearcoatRoughness = 0.06;
    material.envMapIntensity = 1.15;
  }
  if (role === "wheel_finish") {
    material.metalness = 0.9;
    material.roughness = 0.28;
    material.envMapIntensity = 1.05;
  }
  if (role === "tire_rubber") {
    material.metalness = 0;
    material.roughness = 0.9;
    material.envMapIntensity = 0.22;
  }
  if (role === "interior_leather") {
    material.metalness = 0;
    material.roughness = 0.55;
    material.sheen = 0.42;
    material.sheenRoughness = 0.4;
    material.sheenColor.set("#c8c4bc");
    material.envMapIntensity = 0.6;
  }
  if (role === "dashboard") {
    material.map = null;
    material.color.set("#1c1e22");
    material.metalness = 0.04;
    material.roughness = 0.62;
    material.envMapIntensity = 0.35;
    material.emissive.set("#000000");
    material.emissiveIntensity = 0;
  }
  if (role === "carpet") {
    material.map = null;
    material.color.set("#16181c");
    material.metalness = 0;
    material.roughness = 0.94;
    material.envMapIntensity = 0.12;
  }
  if (role === "headliner") {
    material.map = null;
    material.color.set("#d5d0c8");
    material.metalness = 0;
    material.roughness = 0.86;
    material.envMapIntensity = 0.2;
    material.emissive.set("#000000");
    material.emissiveIntensity = 0;
  }
  if (role === "display") {
    material.map = null;
    material.color.set("#10181c");
    material.emissive.set("#7eb8c4");
    material.emissiveIntensity = 0.85;
    material.metalness = 0.02;
    material.roughness = 0.42;
    material.envMapIntensity = 0.25;
    material.transparent = false;
    material.opacity = 1;
  }
  if (role === "glass" || role === "lamp_lens" || material.transparent) {
    material.transparent = true;
    material.roughness = role === "lamp_lens" ? 0.16 : 0.07;
    material.metalness = 0.04;
    material.opacity = role === "lamp_lens" ? 0.72 : 0.34;
    material.transmission = 0;
    material.thickness = 0;
    material.clearcoat = 1;
    material.clearcoatRoughness = role === "lamp_lens" ? 0.12 : 0.04;
    // Match imported glass: FrontSide + depthWrite stops white sorting
    // triangles in the side windows. Lenses stay depthWrite off.
    material.depthWrite = role === "glass";
    material.side = THREE.FrontSide;
    material.envMapIntensity = role === "lamp_lens" ? 0.85 : 1.3;
    material.emissive.set("#000000");
    material.emissiveIntensity = 0;
    if (role === "lamp_lens") material.color.set("#1a2228");
    else if (role === "glass" && material.color.getHSL({ h: 0, s: 0, l: 0 }).l > 0.55)
      material.color.set("#6a8898");
  }
  if (name === "Geohoodsub00031Mtl") {
    material.metalness = 0.92;
    material.roughness = 0.2;
    material.envMapIntensity = 1.2;
  }
  if (/Geocockpithrsub000/.test(name)) material.emissiveIntensity = 0.6;
  if (role === "headlight_led") {
    material.emissive.set("#d5e4f6");
    material.emissiveIntensity = 1.15;
    material.metalness = 0.08;
    material.roughness = 0.34;
    material.transparent = false;
    material.opacity = 1;
    material.toneMapped = true;
  }
  if (role === "taillight_led") {
    material.emissive.set("#ed1828");
    material.emissiveIntensity = 3.2;
    material.metalness = 0.18;
    material.roughness = 0.24;
    material.transparent = false;
    material.opacity = 1;
  }
  if (name === "Ln1Mtl") {
    material.emissive.set("#d6743a");
    material.emissiveIntensity = 0.55;
    material.metalness = 0.25;
    material.roughness = 0.28;
  }
}

/** Presentation rig for RBLXSupercars' Highland mesh.
 * The source is a merged Sketchfab export. Wheels are separated and the
 * body paint stays intact. Door, hood and trunk tours are camera studies. */
export function prepareHighland(source: THREE.Group) {
  source.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(source);
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = 4.72 / (bounds.max.x - bounds.min.x);
  const transform = new THREE.Matrix4()
    .makeRotationY(Math.PI / 2)
    .multiply(new THREE.Matrix4().makeScale(scale, scale, scale))
    .multiply(
      new THREE.Matrix4().makeTranslation(-center.x, -bounds.min.y, -center.z),
    );
  const scene = new THREE.Group();
  const body = new THREE.Group();
  body.name = "body";
  scene.add(body);
  const origins: Record<string, [number, number, number]> = {
    wheel_fl: [-0.81, 0.345, -1.49],
    wheel_fr: [0.81, 0.345, -1.49],
    wheel_rl: [-0.81, 0.345, 1.385],
    wheel_rr: [0.81, 0.345, 1.385],
  };
  const groups: Record<string, THREE.Group> = { body };
  for (const [name, position] of Object.entries(origins)) {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(...position);
    groups[name] = group;
    scene.add(group);
  }
  const materials = new Map<string, THREE.MeshPhysicalMaterial>();
  source.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const original = object.material as THREE.MeshStandardMaterial;
    const name = original.name;
    const geometry = object.geometry
      .clone()
      .applyMatrix4(
        new THREE.Matrix4().multiplyMatrices(transform, object.matrixWorld),
      );
    const pos = geometry.getAttribute("position");
    const index = geometry.index;
    const buckets = new Map<string, number[]>();
    for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
      const ids = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
      const [x, y, z] = ["X", "Y", "Z"].map(
        (axis) =>
          ids.reduce((sum, j) => sum + (pos as any)["get" + axis](j), 0) / 3,
      );
      const normalAttr = geometry.getAttribute("normal");
      let nx = 0;
      let ny = 0;
      let nz = 0;
      if (normalAttr) {
        for (const j of ids) {
          nx += normalAttr.getX(j);
          ny += normalAttr.getY(j);
          nz += normalAttr.getZ(j);
        }
        nx /= 3;
        ny /= 3;
        nz /= 3;
      }
      let part = "body";
      const wheelMaterial =
        /Tire1|Georimblurlfsub021/.test(name) ||
        (/Georimblurlfsub01/.test(name) && y < 0.65);
      if (
        wheelMaterial &&
        Math.abs(x) > 0.7 &&
        Math.min(Math.abs(z + 1.49), Math.abs(z - 1.385)) < 0.4
      ) {
        part = "wheel_" + (z < 0 ? "f" : "r") + (x < 0 ? "l" : "r");
      }
      let role = highlandRole(name, x, y, z);
      // The wheel faces share the body-shell material. Inside a wheel group
      // they are rims, not bodywork, and must not take the paint colour.
      if (part !== "body" && role === "exterior_paint") role = "wheel_finish";
      // The dash top points up, so the cabin box below left it as body paint.
      const dashTop =
        role === "exterior_paint" &&
        ny > 0.35 &&
        y > 0.72 &&
        y < 1.12 &&
        z > -0.8 &&
        z < 0.2 &&
        Math.abs(x) < 0.78;
      if (dashTop) role = "dashboard";
      // Cabin faces of the red shell. Outer door, hood and deck skin stay paint.
      if (
        role === "exterior_paint" &&
        Math.abs(x) < 0.84 &&
        y > 0.24 &&
        y < 1.34 &&
        z > -0.98 &&
        z < 1.45 &&
        !(ny > 0.4 && y > 0.7)
      ) {
        const facesOut = Math.sign(x) * nx > 0.35 && Math.abs(x) > 0.7 && Math.abs(ny) < 0.45;
        if (!facesOut) {
          if (y < 0.55) role = "carpet";
          else if (y > 1.14) role = "headliner";
          else if (z < -0.05 && y < 1.08) role = "dashboard";
          else role = "interior_leather";
        }
      }
      // Trunk cavity of the fused shell. Left as exterior paint it ghosts as a
      // closed red deck under the hinged lid.
      if (
        role === "exterior_paint" &&
        z > 1.48 &&
        z < 2.2 &&
        y > 0.35 &&
        y < 0.98 &&
        Math.abs(x) < 0.78 &&
        ny < 0.35 &&
        nz < 0.55
      ) {
        role = "carpet";
      }
      const key = part + "|" + role;
      const list = buckets.get(key) ?? [];
      list.push(...ids);
      buckets.set(key, list);
    }
    for (const [key, ids] of buckets) {
      const [part, role] = key.split("|");
      const materialKey = name + "|" + role;
      let material = materials.get(materialKey);
      if (!material) {
        material = new THREE.MeshPhysicalMaterial();
        THREE.MeshStandardMaterial.prototype.copy.call(material, original);
        material.name = role;
        treatHighland(material, name, role);
        materials.set(materialKey, material);
      }
      const selected = geometry.clone();
      selected.setIndex(ids);
      const expanded = selected.toNonIndexed();
      const compact = mergeVertices(expanded, 1e-6);
      selected.dispose();
      expanded.dispose();
      const origin = origins[part];
      if (origin) compact.translate(-origin[0], -origin[1], -origin[2]);
      compact.computeBoundingSphere();
      const mesh = new THREE.Mesh(compact, material);
      mesh.name = object.name;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      groups[part].add(mesh);
    }
    geometry.dispose();
  });
  const spoiler = new THREE.Group();
  spoiler.name = "performance_spoiler";
  spoiler.userData.presentationDetail = true;
  const carbon = new THREE.MeshPhysicalMaterial({
    color: "#171b20",
    roughness: 0.3,
    metalness: 0.35,
    clearcoat: 1,
  });
  materials.set("performance_spoiler", carbon);
  // Deck skin at this station is ~1.035 m; sit the lip just above it.
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.71, 1.046, 2.205),
    new THREE.Vector3(0, 1.058, 2.225),
    new THREE.Vector3(0.71, 1.046, 2.205),
  ]);
  const lip = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 40, 0.012, 6, false),
    carbon,
  );
  lip.userData.presentationDetail = true;
  lip.castShadow = true;
  spoiler.add(lip);
  body.add(spoiler);
  spoiler.visible = false;
  articulate(body, panelSpecs("model-3"));
  const tailgate = body.getObjectByName("tailgate");
  if (tailgate) {
    tailgate.attach(spoiler);
    addPanelHitVolume(tailgate, "trunk_hit", [0, -0.04, 0.32], [1.55, 0.22, 0.62]);
  }
  const hood = body.getObjectByName("hood");
  if (hood) addPanelHitVolume(hood, "frunk_hit", [0, 0.02, -0.42], [1.45, 0.16, 0.85]);
  addFrunkTub(body, [0, 0.58, -1.55], [1.12, 0.14, 0.72]);
  addCargoFloor(body, materials, [0, 0.42, 1.55], [1.15, 0.05, 0.7]);
  addHighlandCabin(body, materials);
  addCabinKit(body, materials, "highland");
  return {
    scene,
    materials,
    ownsGeometry: true,
    staticBody: false,
  };
}

function coverMaterial(
  materials: Map<string, THREE.MeshPhysicalMaterial>,
  name: string,
  color: string,
  roughness: number,
) {
  let material = materials.get(name);
  if (!material) {
    material = new THREE.MeshPhysicalMaterial({
      color,
      roughness,
      metalness: 0,
    });
    material.name = name;
    materials.set(name, material);
  }
  return material;
}

function addCargoFloor(
  body: THREE.Group,
  materials: Map<string, THREE.MeshPhysicalMaterial>,
  center: [number, number, number],
  size: [number, number, number],
) {
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(...size),
    coverMaterial(materials, "cargo_floor", "#14161a", 0.94),
  );
  floor.position.set(...center);
  floor.name = "cargo_floor";
  floor.userData.presentationDetail = true;
  floor.userData.noPanel = true;
  floor.receiveShadow = true;
  body.add(floor);
}

/** Close-up cabin surfaces. The artist shell is painted on the inside, so a
 * textile dash pad and a carpet sit over those faces. */
function addHighlandCabin(
  body: THREE.Group,
  materials: Map<string, THREE.MeshPhysicalMaterial>,
) {
  const carpet = coverMaterial(materials, "cabin_carpet", "#16181c", 0.95);
  carpet.name = "carpet";
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 2.15), carpet);
  floor.position.set(0, 0.38, -0.05);
  floor.name = "highland_floor";
  floor.userData.presentationDetail = true;
  floor.userData.noPanel = true;
  floor.userData.cabin = true;
  floor.castShadow = true;
  floor.receiveShadow = true;
  body.add(floor);
}
