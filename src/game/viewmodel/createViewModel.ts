import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { disposeModel } from "../scene/modelResources.ts";
import { createViewModelPose, PROP_SCALE } from "./viewModelPose.ts";
import { createViewModelMotion } from "./viewModelMotion.ts";
import { createAirMotion } from "../simulation/airMotion.ts";
import { createFlashTexture, createMuzzleFlash } from "./muzzleFlash.ts";
import type { MuzzleFlash } from "./muzzleFlash.ts";
import { reloadPose } from "./reloadPose.ts";
import { createPlayerBody } from "./playerBody.ts";
import { viewModelContacts } from "./viewModelContacts.ts";
import type { ViewModelContacts } from "./viewModelContacts.ts";
import type { RecoilOffset } from "../simulation/recoilMotion.ts";
import type { WeaponId } from "../simulation/weaponState.ts";

export type ViewModelUrls = {
  body: string;
  rifle: string;
  awp: string;
  smoke?: string;
};

export type ViewModelPlayerState = {
  aiming: boolean;
  sprinting: boolean;
  weapon: WeaponId | "smoke";
  scopeLevel: number;
  smokeCharge?: number;
};

export type ViewModel = {
  scene: THREE.Scene;
  bodyScene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  resize: (nextAspect: number) => void;
  update: (distance: number, grounded: boolean, delta: number, player: ViewModelPlayerState, recoil: RecoilOffset, reloadProgress?: number | null, pitch?: number, verticalSpeed?: number) => void;
  throwSmoke: () => void;
  fire: (weapon: WeaponId) => void;
  clearFlashes: () => void;
  dispose: () => void;
};

export function createViewModel(urls: ViewModelUrls, fov: number): ViewModel {
  // Render in camera space so the prop stays visible near walls and floors.
  const scene = new THREE.Scene();
  const bodyScene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.03, 10);
  const pivot = new THREE.Group();
  const awpPivot = new THREE.Group();
  const smokePivot = new THREE.Group();
  awpPivot.visible = false;
  smokePivot.visible = false;
  scene.add(pivot, awpPivot, smokePivot);
  scene.add(new THREE.HemisphereLight(0xfff2e1, 0xb8c8d9, 2.3));
  const key = new THREE.DirectionalLight(0xffe4c4, 3);
  key.position.set(-2, 4, 3);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xbddaff, 1.4);
  fill.position.set(2, 1, -2);
  scene.add(fill);
  bodyScene.add(new THREE.HemisphereLight(0xfff2e1, 0xb8c8d9, 2.3));
  bodyScene.add(key.clone(), fill.clone());

  const pose = createViewModelPose();
  const body = createPlayerBody(bodyScene, urls.body);
  const awpMotion = createViewModelMotion();
  const awpAir = createAirMotion();
  const smokeMotion = createViewModelMotion();
  const flashTexture = createFlashTexture();
  const flashes: Partial<Record<WeaponId, MuzzleFlash>> = {};
  const magazines: Partial<Record<WeaponId, THREE.Object3D | undefined>> = {};
  const props: Partial<Record<WeaponId | "smoke", THREE.Group>> = {};
  let aspect = 1;
  let model: THREE.Group | undefined;
  const models: THREE.Group[] = [];
  let disposed = false;
  let throwTime = 1;

  function loadProp(url: string, parent: THREE.Group, scale: number, yaw: number, onLoaded?: (prop: THREE.Group) => void) {
    new GLTFLoader().loadAsync(url).then((gltf) => {
      if (disposed) {
        disposeModel(gltf.scene);
        return;
      }
      const prop = gltf.scene;
      prop.scale.setScalar(scale);
      prop.rotation.y = yaw;
      prop.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          const standard = material as THREE.MeshStandardMaterial;
          if (standard.isMeshStandardMaterial) standard.metalness = Math.min(standard.metalness, 0.45);
        }
      });
      models.push(prop);
      parent.add(prop);
      onLoaded?.(prop);
    }).catch((error) => {
      if (!disposed) console.warn("The first-person prop could not be loaded.", error);
    });
  }
  function attachFlash(weapon: WeaponId, prop: THREE.Group, position: [number, number, number], size: number, duration: number) {
    const flash = createMuzzleFlash(flashTexture, position, size, duration);
    prop.add(flash.group);
    flashes[weapon] = flash;
  }
  loadProp(urls.rifle, pivot, PROP_SCALE, -1.55, (prop) => {
    props.rifle = prop;
    model = prop;
    magazines.rifle = prop.getObjectByName("MagazineVisual");
    attachFlash("rifle", prop, [-1.76, 0.25, 0], 0.72, 0.075);
  });
  loadProp(urls.awp, awpPivot, 0.34, -1.50, (prop) => {
    props.awp = prop;
    magazines.awp = prop.getObjectByName("MagazineVisual");
    attachFlash("awp", prop, [-2.17, 0.205, 0], 0.95, 0.11);
  });
  if (urls.smoke) loadProp(urls.smoke, smokePivot, 1.35, 0);

  function resize(nextAspect: number) {
    aspect = nextAspect;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }

  function update(distance: number, grounded: boolean, delta: number, player: ViewModelPlayerState, recoil: RecoilOffset, reloadProgress: number | null = null, pitch = 0, verticalSpeed = 0) {
    const frame = pose.update(distance, grounded, delta, player.aiming, aspect, verticalSpeed, player.sprinting);
    const reload = reloadPose(reloadProgress);
    const rifleDip = player.weapon === "rifle" ? reload.dip : 0;
    const awpDip = player.weapon === "awp" ? reload.dip : 0;
    pivot.position.set(frame.x, frame.y + recoil.pitch * 0.18 - rifleDip * 0.08, frame.z + recoil.pitch * 0.7);
    pivot.rotation.set(frame.pitch + recoil.pitch * 1.15, recoil.yaw * 0.9, frame.roll - rifleDip * 0.16);
    if (model) model.rotation.y = frame.modelYaw;
    pivot.visible = player.weapon === "rifle";
    awpPivot.visible = player.weapon === "awp" && player.scopeLevel === 0;
    smokePivot.visible = player.weapon === "smoke";
    throwTime = Math.min(1, throwTime + Math.max(0, Math.min(delta, 0.1)) / 0.65);
    const throwOffset = Math.sin(throwTime * Math.PI) * (1 - throwTime);
    // The smoke rests in its own spot with its own bob. Adding frame.x/frame.y
    // here used to double up the rifle's rest offsets and push the canister
    // below the bottom of the screen, hands and all.
    const smokeBob = smokeMotion.update(distance, grounded, delta);
    const smokeBobScale = 1 + 1.6 * frame.sprint;
    // Holding a button charges the throw: the canister winds back towards
    // the player as the charge builds, then the throw animation takes over.
    const smokeCharge = player.smokeCharge ?? 0;
    smokePivot.position.set(Math.min(0.25, aspect * 0.22) + smokeBob.x * smokeBobScale, -0.26 + smokeBob.y * smokeBobScale + throwOffset * 0.19 - smokeCharge * 0.05, -0.55 - throwOffset * 0.20 + smokeCharge * 0.07);
    smokePivot.rotation.set(-0.22 - throwOffset * 0.8 - smokeCharge * 0.35, -0.35, -0.12 + smokeBob.roll * smokeBobScale);
    const bob = awpMotion.update(distance, grounded, delta);
    const air = awpAir.update(grounded, verticalSpeed, delta);
    const sprint = frame.sprint;
    const bobScale = 1 + 1.6 * sprint;
    const awpRestX = Math.min(0.29, aspect * 0.26);
    awpPivot.position.set(awpRestX + (0.04 - awpRestX) * sprint + bob.x * bobScale, -0.34 - 0.05 * sprint + bob.y * bobScale + recoil.pitch * 0.18 - awpDip * 0.08, -0.65 + 0.07 * sprint + recoil.pitch * 0.7);
    awpPivot.rotation.set(-0.025 + 0.16 * sprint + air.pitch + recoil.pitch * 1.15, recoil.yaw * 0.9 + 0.95 * sprint, bob.roll * bobScale + 0.30 * sprint - awpDip * 0.16);
    for (const [weapon, magazine] of Object.entries(magazines)) {
      if (!magazine) continue;
      const travel = player.weapon === weapon ? reload.travel : 0;
      magazine.position.set(0, -3.5 * travel, 0.25 * travel);
    }
    const prop = props[player.weapon];
    let contacts: ViewModelContacts | null = prop && player.weapon !== "smoke" ? viewModelContacts(prop, player.weapon, reload.travel) : null;
    if (smokePivot.visible) {
      const smokeContacts = {} as ViewModelContacts;
      for (const side of ["L", "R"] as const) {
        const left = side === "L";
        smokeContacts[side] = {
          wrist: smokePivot.position.clone().add(new THREE.Vector3(left ? -0.08 : 0.015, left ? -0.075 : -0.055, 0.035)),
          direction: new THREE.Vector3(left ? 0.3 : -0.15, 0.25, -1).normalize()
        };
      }
      contacts = smokeContacts;
    }
    body.update({ pitch, aim: frame.aim, weapon: player.weapon, scoped: player.scopeLevel > 0, reloadTravel: reload.travel, recoil: recoil.pitch, distance, grounded, delta, contacts });
    for (const flash of Object.values(flashes)) flash?.update(delta);
  }

  return {
    scene, bodyScene, camera, resize, update,
    throwSmoke() { throwTime = 0; },
    fire(weapon) { pose.notifyFire(); flashes[weapon]?.fire(); },
    clearFlashes() { for (const flash of Object.values(flashes)) flash?.reset(); },
    dispose() {
      disposed = true;
      body.dispose();
      for (const flash of Object.values(flashes)) flash?.dispose();
      flashTexture.dispose();
      for (const prop of models) disposeModel(prop);
    }
  };
}
