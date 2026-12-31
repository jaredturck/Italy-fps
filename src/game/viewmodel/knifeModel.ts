import * as THREE from "three";

// The knife view model, built from primitives in the same art space as
// the gun props (point along -X, up is +Y, grip toward the player at +X).
// A steel blade with a curved clip point, a brass guard, a dark grip with
// brass rivets and a steel pommel. It is posed by the rifle's pose, so it
// bobs, sways and rides jumps exactly like the guns do.
const STEEL = new THREE.MeshStandardMaterial({ color: 0xb9c0c7, roughness: 0.28, metalness: 0.9 });
const STEEL_DARK = new THREE.MeshStandardMaterial({ color: 0x6d7278, roughness: 0.42, metalness: 0.8 });
const BRASS = new THREE.MeshStandardMaterial({ color: 0x8a6f3c, roughness: 0.45, metalness: 0.7 });
const GRIP = new THREE.MeshStandardMaterial({ color: 0x2a241c, roughness: 0.9, metalness: 0.02 });

function box(material: THREE.Material, size: [number, number, number], position: [number, number, number]): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  return mesh;
}

function extrude(shape: THREE.Shape, depth: number, bevel: number, material: THREE.Material): THREE.Mesh {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 3,
    curveSegments: 24
  });
  geometry.translate(0, 0, -depth / 2);
  return new THREE.Mesh(geometry, material);
}

function bladeProfile(): THREE.Shape {
  // Spine along the top, the edge below sweeping up into the point.
  const s = new THREE.Shape();
  s.moveTo(0.02, 0.052);
  s.lineTo(-0.44, 0.052);
  s.quadraticCurveTo(-0.58, 0.048, -0.65, 0.0);
  s.quadraticCurveTo(-0.54, -0.03, -0.38, -0.037);
  s.lineTo(0.02, -0.042);
  s.closePath();
  return s;
}

function gripProfile(): THREE.Shape {
  // A gently swelling handle from the guard back to the pommel.
  const s = new THREE.Shape();
  s.moveTo(0.05, 0.042);
  s.quadraticCurveTo(0.19, 0.058, 0.325, 0.036);
  s.quadraticCurveTo(0.34, 0.0, 0.325, -0.034);
  s.quadraticCurveTo(0.19, -0.056, 0.05, -0.042);
  s.closePath();
  return s;
}

export function createKnifeModel(): THREE.Group {
  const knife = new THREE.Group();
  knife.name = "KnifeVisual";
  knife.add(extrude(bladeProfile(), 0.014, 0.004, STEEL));
  knife.add(box(BRASS, [0.035, 0.15, 0.055], [0.037, 0, 0]));
  knife.add(extrude(gripProfile(), 0.05, 0.009, GRIP));
  for (const x of [0.13, 0.25]) {
    const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.072, 16), BRASS);
    rivet.rotation.x = Math.PI / 2;
    rivet.position.set(x, 0, 0);
    knife.add(rivet);
  }
  knife.add(box(STEEL_DARK, [0.03, 0.082, 0.06], [0.345, 0, 0]));
  return knife;
}
