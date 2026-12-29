import * as THREE from "three";
import type { WeaponId } from "../simulation/weaponState.ts";

export type ViewModelContact = {
  wrist: THREE.Vector3;
  direction: THREE.Vector3;
  width?: THREE.Vector3;
};

export type ViewModelContacts = {
  L: ViewModelContact;
  R: ViewModelContact;
};

type ContactAnchor = {
  wrist: [number, number, number];
  fingers: [number, number, number];
};

// Art-space wrist and finger anchors for the two first-person meshes.
const CONTACTS: Record<WeaponId, Record<"L" | "R", ContactAnchor>> = {
  rifle: {
    L: { wrist: [-0.08, -0.02, 0.36], fingers: [-0.42, 0.10, 0.27] },
    R: { wrist: [0.42, -0.37, -0.34], fingers: [0.37, -0.23, -0.23] }
  },
  awp: {
    L: { wrist: [-0.18, 0.03, 0.36], fingers: [-0.48, 0.13, 0.27] },
    R: { wrist: [0.52, -0.35, -0.34], fingers: [0.43, -0.20, -0.23] }
  }
};

export function viewModelContacts(prop: THREE.Object3D, weapon: WeaponId, reloadTravel = 0): ViewModelContacts {
  prop.updateWorldMatrix(true, false);
  const result = {} as ViewModelContacts;
  for (const side of ["L", "R"] as const) {
    const anchor = CONTACTS[weapon][side];
    const wrist = new THREE.Vector3(...anchor.wrist);
    const fingers = new THREE.Vector3(...anchor.fingers);
    if (side === "L") {
      wrist.y -= reloadTravel * 0.65;
      fingers.y -= reloadTravel * 0.65;
    }
    const direction = fingers.sub(wrist).transformDirection(prop.matrixWorld);
    const width = new THREE.Vector3(0, side === "L" ? 1 : -1, 0).transformDirection(prop.matrixWorld);
    result[side] = { wrist: wrist.applyMatrix4(prop.matrixWorld), direction, width };
  }
  return result;
}
