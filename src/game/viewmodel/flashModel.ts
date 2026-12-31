import * as THREE from "three";

// The flashbang view/world model, built from primitives in the same art
// space as the other procedural props (up is +Y). A stun grenade: an
// olive body with two rows of blast ports around it, banded rings, and
// the fuse head on top with its safety lever running down one side and
// the pull ring beside it — visibly a different beast from the smooth
// smoke canister.
const BODY = new THREE.MeshStandardMaterial({ color: 0x646b4f, roughness: 0.55, metalness: 0.35 });
const BAND = new THREE.MeshStandardMaterial({ color: 0x3f4436, roughness: 0.6, metalness: 0.3 });
const STEEL_DARK = new THREE.MeshStandardMaterial({ color: 0x43464a, roughness: 0.4, metalness: 0.8 });
const PORT = new THREE.MeshStandardMaterial({ color: 0x141512, roughness: 0.9, metalness: 0.1 });
const LEVER = new THREE.MeshStandardMaterial({ color: 0x707880, roughness: 0.35, metalness: 0.85 });

function cylinder(material: THREE.Material, radiusTop: number, radiusBottom: number, height: number, position: [number, number, number], segments = 28): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material);
  mesh.position.set(...position);
  return mesh;
}

export function createFlashbangModel(): THREE.Group {
  const bang = new THREE.Group();
  bang.name = "FlashbangVisual";
  // Body, centred on the origin so the thrown version tumbles evenly.
  bang.add(cylinder(BODY, 0.085, 0.085, 0.34, [0, 0, 0]));
  bang.add(cylinder(BAND, 0.089, 0.089, 0.028, [0, 0.115, 0]));
  bang.add(cylinder(BAND, 0.089, 0.089, 0.028, [0, -0.115, 0]));
  bang.add(cylinder(BAND, 0.088, 0.09, 0.03, [0, -0.185, 0]));
  // Two rings of blast ports around the body, each a short dark cylinder
  // with its axis pointing radially outward.
  const up = new THREE.Vector3(0, 1, 0);
  for (const y of [0.055, -0.055]) {
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + (y > 0 ? 0 : Math.PI / 8);
      const radial = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
      const port = cylinder(PORT, 0.017, 0.017, 0.012, [radial.x * 0.082, y, radial.z * 0.082], 12);
      port.quaternion.setFromUnitVectors(up, radial);
      bang.add(port);
    }
  }
  // Fuse head on top: neck, cap and the striker housing.
  bang.add(cylinder(STEEL_DARK, 0.046, 0.052, 0.05, [0, 0.195, 0]));
  bang.add(cylinder(STEEL_DARK, 0.052, 0.052, 0.055, [0, 0.245, 0]));
  const striker = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.075), STEEL_DARK);
  striker.position.set(0, 0.285, 0);
  bang.add(striker);
  // The safety lever runs from the head down the front of the body.
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.30, 0.042), LEVER);
  lever.position.set(0, 0.10, 0.096);
  lever.rotation.x = 0.045;
  bang.add(lever);
  // Pull ring beside the head, on a short pin.
  const pin = cylinder(STEEL_DARK, 0.008, 0.008, 0.07, [0.055, 0.26, 0], 10);
  pin.rotation.z = Math.PI / 2;
  bang.add(pin);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.0075, 10, 28), LEVER);
  ring.position.set(0.105, 0.225, 0);
  ring.rotation.y = Math.PI / 2;
  ring.rotation.x = 0.35;
  bang.add(ring);
  return bang;
}
