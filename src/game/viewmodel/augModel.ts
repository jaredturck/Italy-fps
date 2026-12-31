import * as THREE from "three";

// The AUG view model, built piece by piece after the reference rifle, in
// the same art space as the Blender props (muzzle along -X, up is +Y).
// Reading the reference: a triangular wedge of a stock at the back, tall
// at the butt and sloping up underneath toward the front; a receiver in
// the middle; TWO handles underneath — a rear pistol grip with the
// trigger, joined to the body by the big guard bar that runs up-forward
// at an angle, and a folding foregrip at the front; a translucent waffle
// magazine between the rear grip and the stock; and a front half that is
// black metalwork in separate pieces — a collar, a wider pipe, the thin
// barrel, then a multi-piece muzzle brake — with a long rail running
// along the top and the scope mounted on it. The scope's axis sits at
// y 0.70 with the eyepiece rear at x 0.18; createViewModel lines those up
// with the camera when aiming, the way the rifle lines up its sights.
// The scope is deliberately short and compact, as on the real AUG.
const POLYMER = new THREE.MeshStandardMaterial({ color: 0x4c5539, roughness: 0.78, metalness: 0.05 });
const POLYMER_DARK = new THREE.MeshStandardMaterial({ color: 0x39402d, roughness: 0.85, metalness: 0.05 });
const METAL = new THREE.MeshStandardMaterial({ color: 0x26282a, roughness: 0.42, metalness: 0.65 });
const BLACK = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.48, metalness: 0.4 });
const RUBBER = new THREE.MeshStandardMaterial({ color: 0x1e201f, roughness: 0.92, metalness: 0.02 });
const LENS = new THREE.MeshStandardMaterial({ color: 0x2a5a66, roughness: 0.12, metalness: 0.6, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
// The scope tube pieces are hollow and rendered double-sided, so aiming
// looks down a real open tube — dark inside walls converging on the
// glass — instead of into the solid end cap of a closed cylinder.
const SCOPE = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.48, metalness: 0.4, side: THREE.DoubleSide });
const SCOPE_RUBBER = new THREE.MeshStandardMaterial({ color: 0x1e201f, roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide });
const MAG = new THREE.MeshStandardMaterial({ color: 0xb39b72, roughness: 0.55, metalness: 0.05, transparent: true, opacity: 0.62 });
const MAG_RIB = new THREE.MeshStandardMaterial({ color: 0x9a835e, roughness: 0.6, metalness: 0.05, transparent: true, opacity: 0.85 });

export const AUG_SCOPE_HEIGHT = 0.7;
export const AUG_OCULAR_X = 0.18;

function box(material: THREE.Material, size: [number, number, number], position: [number, number, number], rotationZ = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  if (rotationZ) mesh.rotation.z = rotationZ;
  return mesh;
}

function tube(material: THREE.Material, radiusTop: number, radiusBottom: number, length: number, position: [number, number, number], segments = 40, open = false): THREE.Mesh {
  // A cylinder turned to lie along the gun's X axis; its top radius ends
  // up facing the muzzle. Scope pieces pass open so the tube is hollow.
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, length, segments, 1, open), material);
  mesh.rotation.z = Math.PI / 2;
  mesh.position.set(...position);
  return mesh;
}

function ring(material: THREE.Material, radius: number, tubeRadius: number, position: [number, number, number]): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tubeRadius, 14, 44), material);
  mesh.rotation.y = Math.PI / 2;
  mesh.position.set(...position);
  return mesh;
}

function extrude(shape: THREE.Shape, depth: number, bevel: number, material: THREE.Material = POLYMER): THREE.Mesh {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 4,
    curveSegments: 32
  });
  geometry.translate(0, 0, -depth / 2);
  return new THREE.Mesh(geometry, material);
}

function stockProfile(): THREE.Shape {
  // The triangular wedge: a near-level top, a tall rear face, and an
  // underside that angles up toward the front.
  const s = new THREE.Shape();
  s.moveTo(0.08, 0.4);
  s.quadraticCurveTo(0.45, 0.47, 0.86, 0.455);
  s.quadraticCurveTo(0.94, 0.45, 0.945, 0.36);
  s.quadraticCurveTo(0.955, 0.18, 0.94, 0.03);
  s.quadraticCurveTo(0.925, -0.045, 0.86, -0.04);
  s.lineTo(0.58, 0.045);
  s.quadraticCurveTo(0.44, 0.075, 0.36, 0.05);
  s.lineTo(0.3, 0.12);
  s.quadraticCurveTo(0.16, 0.22, 0.08, 0.4);
  return s;
}

function receiverProfile(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-0.52, 0.1);
  s.quadraticCurveTo(-0.56, 0.24, -0.52, 0.36);
  s.quadraticCurveTo(-0.48, 0.44, -0.38, 0.445);
  s.lineTo(0.28, 0.445);
  s.quadraticCurveTo(0.36, 0.44, 0.36, 0.34);
  s.lineTo(0.34, 0.1);
  s.quadraticCurveTo(0.3, 0.05, 0.2, 0.055);
  s.lineTo(-0.3, 0.05);
  s.quadraticCurveTo(-0.46, 0.05, -0.52, 0.1);
  return s;
}

function rearGripProfile(): THREE.Shape {
  // The raked pistol grip the trigger hand holds, behind the guard.
  const g = new THREE.Shape();
  g.moveTo(0.13, 0.07);
  g.lineTo(0.3, 0.07);
  g.quadraticCurveTo(0.315, -0.08, 0.285, -0.22);
  g.quadraticCurveTo(0.265, -0.305, 0.19, -0.315);
  g.quadraticCurveTo(0.115, -0.31, 0.105, -0.22);
  g.quadraticCurveTo(0.1, -0.08, 0.13, 0.07);
  return g;
}

function guardProfile(): THREE.Shape {
  // The guard bar: from the bottom of the rear grip it runs up-forward at
  // an angle and joins the receiver, leaving the trigger opening between
  // it, the grip and the body.
  const s = new THREE.Shape();
  s.moveTo(0.165, -0.255);
  s.lineTo(-0.155, 0.035);
  s.lineTo(-0.121, 0.072);
  s.lineTo(0.199, -0.218);
  s.closePath();
  return s;
}

function foreGripProfile(): THREE.Shape {
  const g = new THREE.Shape();
  g.moveTo(-0.555, 0.06);
  g.lineTo(-0.445, 0.06);
  g.quadraticCurveTo(-0.43, -0.06, -0.435, -0.18);
  g.quadraticCurveTo(-0.44, -0.3, -0.475, -0.345);
  g.quadraticCurveTo(-0.51, -0.365, -0.535, -0.33);
  g.quadraticCurveTo(-0.555, -0.28, -0.555, -0.16);
  g.quadraticCurveTo(-0.56, -0.04, -0.555, 0.06);
  return g;
}

function magazineProfile(): THREE.Shape {
  const m = new THREE.Shape();
  m.moveTo(-0.06, 0);
  m.lineTo(0.06, 0);
  m.quadraticCurveTo(0.068, -0.22, 0.05, -0.44);
  m.quadraticCurveTo(0.04, -0.52, -0.005, -0.52);
  m.quadraticCurveTo(-0.055, -0.5, -0.06, -0.32);
  m.quadraticCurveTo(-0.068, -0.16, -0.06, 0);
  return m;
}

export function createAugModel(): THREE.Group {
  const gun = new THREE.Group();

  // Stock and receiver as two separate green pieces with a visible step
  // between them, plus the rubber buttplate on the stock's rear face.
  gun.add(extrude(stockProfile(), 0.13, 0.02));
  gun.add(extrude(receiverProfile(), 0.12, 0.018));
  gun.add(box(RUBBER, [0.03, 0.44, 0.15], [0.945, 0.2, 0], 0.03));

  // The two handles: the rear grip with its angled guard bar and trigger,
  // and the folding foregrip at the front on its hinge knuckle.
  gun.add(extrude(rearGripProfile(), 0.085, 0.016));
  gun.add(extrude(guardProfile(), 0.06, 0.01));
  gun.add(box(METAL, [0.022, 0.09, 0.018], [0.03, -0.03, 0], 0.3));
  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.11, 20), METAL);
  hinge.rotation.x = Math.PI / 2;
  hinge.position.set(-0.5, 0.07, 0);
  gun.add(hinge);
  gun.add(extrude(foreGripProfile(), 0.082, 0.018));

  // Receiver side detail: ejection port, selector discs, a rib line, and
  // the stock's sling slots.
  for (const side of [1, -1]) {
    gun.add(box(METAL, [0.15, 0.06, 0.006], [0.14, 0.27, side * 0.079]));
    const selector = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.012, 20), BLACK);
    selector.rotation.x = Math.PI / 2;
    selector.position.set(0.26, 0.16, side * 0.079);
    gun.add(selector);
    gun.add(box(POLYMER_DARK, [0.5, 0.014, 0.005], [-0.05, 0.13, side * 0.079]));
    gun.add(box(BLACK, [0.09, 0.016, 0.005], [0.72, 0.12, side * 0.086]));
  }

  // The black front half, in pieces along the barrel line (y 0.30): a
  // collar where it leaves the body, the wider pipe with vent holes, the
  // thin barrel itself, and a muzzle brake built from rings and a slotted
  // section.
  gun.add(tube(BLACK, 0.098, 0.098, 0.06, [-0.53, 0.3, 0], 40));
  gun.add(tube(BLACK, 0.085, 0.085, 0.46, [-0.74, 0.3, 0], 44));
  for (const side of [1, -1]) {
    for (const x of [-0.62, -0.74, -0.86]) {
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.012, 12), RUBBER);
      vent.rotation.x = Math.PI / 2;
      vent.position.set(x, 0.3, side * 0.084);
      gun.add(vent);
    }
  }
  gun.add(tube(BLACK, 0.03, 0.03, 0.6, [-1.27, 0.3, 0], 28));
  gun.add(tube(BLACK, 0.052, 0.052, 0.05, [-1.585, 0.3, 0], 32));
  gun.add(tube(BLACK, 0.046, 0.046, 0.15, [-1.685, 0.3, 0], 32));
  for (const x of [-1.645, -1.685, -1.725]) gun.add(ring(RUBBER, 0.047, 0.007, [x, 0.3, 0]));
  gun.add(tube(BLACK, 0.052, 0.052, 0.045, [-1.782, 0.3, 0], 32));
  const muzzleCap = new THREE.Mesh(new THREE.CircleGeometry(0.032, 24), RUBBER);
  muzzleCap.position.set(-1.806, 0.3, 0);
  muzzleCap.rotation.y = -Math.PI / 2;
  gun.add(muzzleCap);
  gun.add(box(BLACK, [0.07, 0.07, 0.06], [-0.9, 0.4, 0]));

  // The long rail along the top, on posts where it crosses the pipe, and
  // the scope mounted on it over the front of the receiver.
  gun.add(box(BLACK, [1.24, 0.03, 0.095], [-0.25, 0.475, 0]));
  for (let i = 0; i < 15; i++) gun.add(box(BLACK, [0.034, 0.022, 0.105], [-0.83 + i * 0.082, 0.5, 0]));
  for (const x of [-0.85, -0.6]) gun.add(box(BLACK, [0.05, 0.08, 0.07], [x, 0.42, 0]));
  // The scope is a short, compact unit — nothing like the AWP's long
  // three-piece telescope: a stubby tube of near-uniform width, a short
  // objective housing with a textured rim and the glass, a brief
  // eyepiece with a small eyecup, and one small turret. Hollow throughout.
  // One uniform cylinder from eyepiece to objective — no tapering
  // sections — so looking down it shows a single gently converging tube
  // instead of a stack of shrinking rings.
  for (const x of [-0.16, 0.0]) {
    gun.add(box(BLACK, [0.06, 0.13, 0.095], [x, 0.565, 0]));
    gun.add(ring(BLACK, 0.158, 0.018, [x, AUG_SCOPE_HEIGHT, 0]));
  }
  gun.add(tube(SCOPE, 0.15, 0.15, 0.24, [-0.08, AUG_SCOPE_HEIGHT, 0], 48, true));
  gun.add(tube(SCOPE, 0.15, 0.15, 0.1, [-0.25, AUG_SCOPE_HEIGHT, 0], 48, true));
  gun.add(ring(BLACK, 0.156, 0.012, [-0.285, AUG_SCOPE_HEIGHT, 0]));
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.148, 36), LENS);
  lens.position.set(-0.302, AUG_SCOPE_HEIGHT, 0);
  lens.rotation.y = -Math.PI / 2;
  gun.add(lens);
  gun.add(tube(SCOPE, 0.15, 0.15, 0.09, [0.085, AUG_SCOPE_HEIGHT, 0], 48, true));
  gun.add(tube(SCOPE_RUBBER, 0.15, 0.15, 0.05, [0.155, AUG_SCOPE_HEIGHT, 0], 48, true));
  gun.add(ring(RUBBER, 0.15, 0.012, [AUG_OCULAR_X, AUG_SCOPE_HEIGHT, 0]));
  const elevation = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.058, 0.055, 24), BLACK);
  elevation.position.set(-0.08, AUG_SCOPE_HEIGHT + 0.1775, 0);
  gun.add(elevation);
  const elevationCap = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.057, 0.015, 24), METAL);
  elevationCap.position.set(-0.08, AUG_SCOPE_HEIGHT + 0.2125, 0);
  gun.add(elevationCap);
  const windage = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.04, 20), BLACK);
  windage.rotation.x = Math.PI / 2;
  windage.position.set(-0.08, AUG_SCOPE_HEIGHT, 0.16);
  gun.add(windage);

  // Translucent waffle magazine between the rear grip and the stock.
  const magazine = new THREE.Group();
  magazine.name = "MagazineVisual";
  magazine.add(extrude(magazineProfile(), 0.088, 0.012, MAG));
  for (const side of [1, -1]) {
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 2; col++) {
        const cell = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.05, 0.008), MAG_RIB);
        cell.position.set(-0.027 + col * 0.054, -0.09 - row * 0.072, side * 0.06);
        magazine.add(cell);
      }
    }
  }
  magazine.add(box(POLYMER_DARK, [0.15, 0.04, 0.14], [0, -0.535, 0]));
  magazine.position.set(0.45, 0.05, 0);
  magazine.rotation.z = -0.05;
  gun.add(magazine);

  return gun;
}
