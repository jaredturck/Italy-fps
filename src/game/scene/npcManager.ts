import * as THREE from "three";
import { disposeModel } from "./modelResources.ts";
import { createHealth, MAX_HEALTH } from "../simulation/health.ts";
import type { Health, HitZone } from "../simulation/health.ts";
import { createNpcBehavior, difficultyBand, NPC_TUNING, tuningForDifficulty } from "../simulation/npcBehavior.ts";
import type { NpcBehavior, NpcTuning } from "../simulation/npcBehavior.ts";
import type { Navigation, NavVertex, RouteStep } from "../simulation/navigation.ts";
import type { WeaponId } from "../simulation/weaponState.ts";
import { behindTarget, inMeleeArc, MELEE_DAMAGE } from "../simulation/melee.ts";
import { blindDuration } from "../simulation/flashSimulation.ts";
import type { MeleeKind } from "../simulation/melee.ts";
import { poseArm } from "../viewmodel/playerBody.ts";
import { loadNpcModel, makeShadowTexture, MODEL_VARIANTS, VARIANTS, VARIANT_TINTS } from "./npcAssets.ts";
import type { NpcModelLoader, NpcVariant } from "./npcAssets.ts";

const WALK_SPEED = 1.8;
const JUMP_SPEED = 2.5;
const RESPAWN_SECONDS = 8;
const DROP_SECONDS = 20;
const DROP_PICKUP_RADIUS = 0.9;
// Tagging: a bot that takes a hit is slowed hard for half a second, so a
// landed shot earns the chance of a follow-up before it slips away.
// Further hits refresh the timer.
const TAG_SECONDS = 0.5;
const TAG_SPEED_SCALE = 0.4;

export type NpcPlayerPosition = {
  x: number;
  y?: number;
  z: number;
  speed?: number;
};

export type NpcEyePoint = {
  x: number;
  y: number;
  z: number;
};

export type NpcManagerOptions = {
  loadModel?: NpcModelLoader;
  random?: () => number;
  propUrl?: string;
  onPlayerHit?: (amount: number) => void;
  onPlayerDamage?: (amount: number, npc: Npc) => void;
  onPlayerNearMiss?: (distance: number) => void;
  onAmmoPickup?: () => boolean;
  isObscured?: (a: NpcEyePoint, b: NpcEyePoint) => boolean;
};

export type Npc = {
  variant: NpcVariant;
  root: THREE.Group;
  visual: THREE.Group;
  prop: THREE.Group;
  flash: THREE.Mesh;
  flashTime: number;
  tagged?: number;
  blinded?: number;
  volumes: THREE.Object3D[];
  shadow: THREE.Mesh;
  behavior: NpcBehavior;
  health: Health;
  joints: Record<string, NpcJoint>;
  active: boolean;
  segment: NpcSegment | null;
  path: RouteStep[];
  phase: number;
  model?: THREE.Object3D;
  loaded?: boolean;
  node?: number;
  deadTime?: number;
  stride?: number;
  handsPosed?: boolean;
};

export type NpcHit = {
  npc: Npc;
  zone: HitZone;
  distance: number;
  point: THREE.Vector3;
};

export type NpcManager = {
  update: (dt: number, player: NpcPlayerPosition) => void;
  hitTest: (camera: THREE.Camera, maxDistance?: number, ndc?: THREE.Vector2) => NpcHit | null;
  applyHit: (hit: NpcHit | null | undefined, weapon?: WeaponId) => boolean;
  applyFlash: (point: THREE.Vector3) => void;
  meleeTest: (camera: THREE.Camera, range: number) => NpcHit | null;
  applyMelee: (hit: NpcHit | null | undefined, kind: MeleeKind, attacker?: THREE.Vector3) => boolean;
  aliveStates: () => Partial<Record<NpcVariant, boolean>>;
  setEnabled: (enabled: boolean) => void;
  setDifficulty: (level: number) => void;
  dispose: () => void;
};

type NpcJoint = {
  joint: THREE.Object3D;
  rest: THREE.Quaternion;
};

type NpcSegment = {
  start: [number, number];
  end: NavVertex;
  jump: boolean;
  length: number;
  progress: number;
};

export function createNpcManager(scene: THREE.Scene, navigation: Navigation, baseUrl: string, {
  loadModel = loadNpcModel,
  random = Math.random,
  propUrl,
  onPlayerHit,
  onPlayerDamage = onPlayerHit,
  onPlayerNearMiss,
  onAmmoPickup,
  isObscured = () => false
}: NpcManagerOptions = {}): NpcManager {
  // One shared tuning object for every bot: the behaviours read it live,
  // so setDifficulty retunes the whole squad at once with no reset.
  const tuning: NpcTuning = { ...NPC_TUNING };
  const texture = makeShadowTexture();
  const shadowGeometry = new THREE.PlaneGeometry(1, 1);
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0.55, depthWrite: false });
  const hitMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const hitGeometries: Record<string, THREE.BufferGeometry> = {
    head: new THREE.SphereGeometry(0.155, 16, 10),
    body: new THREE.CapsuleGeometry(0.19, 0.32, 4, 10),
    pelvis: new THREE.CapsuleGeometry(0.15, 0.09, 4, 10),
    leg: new THREE.CapsuleGeometry(0.085, 0.27, 4, 10),
    foot: new THREE.BoxGeometry(0.15, 0.13, 0.31)
  };
  const raycaster = new THREE.Raycaster();
  const localX = new THREE.Vector3(1, 0, 0);
  const bend = new THREE.Quaternion();
  const npcs: Npc[] = [];
  const drops: { object: THREE.Group; time: number }[] = [];
  let disposed = false;
  let enabled = true;
  let harmless = false;
  let propModel: THREE.Object3D | undefined;
  const flashGeometry = new THREE.IcosahedronGeometry(1, 0);
  const flashMaterial = new THREE.MeshBasicMaterial({ color: 0xffd483, toneMapped: false });
  if (propUrl) {
    loadModel(propUrl).then(({ scene: model }) => {
      if (disposed) { disposeModel(model, { disposeTextures: true }); return; }
      propModel = model;
      for (const npc of npcs) {
        const prop = model.clone(true);
        prop.scale.setScalar(0.36);
        prop.rotation.y = Math.PI / 2;
        npc.prop.add(prop);
      }
    }).catch((error) => { if (!disposed) console.warn("NPC prop could not be loaded.", error); });
  }

  function hitVolume(root: THREE.Group, zone: HitZone, geometry: THREE.BufferGeometry, x: number, y: number, z: number): THREE.Object3D {
    const object = new THREE.Mesh(geometry, hitMaterial);
    object.position.set(x, y, z);
    object.visible = false;
    object.userData.zone = zone;
    root.add(object);
    return object;
  }
  function makeNpc(variant: NpcVariant) {
    const root = new THREE.Group();
    root.name = `NPC_${variant}`;
    const visual = new THREE.Group();
    root.add(visual);
    const prop = new THREE.Group();
    prop.position.set(0.05, 1.34, 0.20);
    visual.add(prop);
    const flash = new THREE.Mesh(flashGeometry, flashMaterial);
    flash.position.set(0.05, 1.43, 0.84);
    flash.visible = false;
    visual.add(flash);
    const volumes = [
      hitVolume(root, "head", hitGeometries.head, 0, 1.68, 0),
      hitVolume(root, "body", hitGeometries.body, 0, 1.25, 0),
      hitVolume(root, "body", hitGeometries.pelvis, 0, 0.95, 0)
    ];
    for (const side of [-1, 1]) {
      volumes.push(hitVolume(root, "leg", hitGeometries.leg, side * 0.125, 0.70, 0));
      volumes.push(hitVolume(root, "leg", hitGeometries.leg, side * 0.135, 0.32, 0));
      volumes.push(hitVolume(root, "foot", hitGeometries.foot, side * 0.135, 0.065, 0.065));
    }
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    scene.add(shadow, root);
    root.visible = shadow.visible = false;
    const npc: Npc = { variant, root, visual, prop, flash, flashTime: 0, volumes, shadow,
      behavior: createNpcBehavior(random, tuning), health: createHealth(), joints: {}, active: false, segment: null, path: [], phase: 0 };
    npcs.push(npc);
    loadModel(`${baseUrl}${MODEL_VARIANTS[variant] ?? variant}.glb`).then((gltf) => {
      if (disposed) { disposeModel(gltf.scene, { disposeTextures: true }); return; }
      npc.model = gltf.scene;
      const tintValue = VARIANT_TINTS[variant];
      if (tintValue) {
        const tint = new THREE.Color(tintValue);
        const tinted = new Set<THREE.Material>();
        npc.model.traverse((object) => {
          const mesh = object as THREE.Mesh;
          if (!mesh.isMesh) return;
          for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
            const colored = material as THREE.MeshBasicMaterial;
            if (colored.color && !tinted.has(material)) {
              colored.color.multiply(tint);
              tinted.add(material);
            }
          }
        });
      }
      visual.add(npc.model);
      for (const side of ["L", "R"]) {
        for (const name of ["Thigh", "Shin", "UpperArm", "Forearm", "Hand"]) {
          const joint = npc.model.getObjectByName(name + side);
          if (joint) npc.joints[name + side] = { joint, rest: joint.quaternion.clone() };
        }
      }
      npc.loaded = true;
    }).catch((error) => { if (!disposed) console.warn(`Could not load ${variant}.`, error); });
  }
  VARIANTS.forEach(makeNpc);

  // A dead NPC leaves its rifle on the ground as an ammo pickup: it stays
  // for DROP_SECONDS or until the player walks over it with room in the
  // reserve (the scene's onAmmoPickup decides and reports the take).
  function dropGun(npc: Npc) {
    if (!propModel) return;
    const yaw = new THREE.Group();
    const tilt = new THREE.Group();
    const model = propModel.clone(true);
    model.scale.setScalar(0.36);
    model.rotation.y = Math.PI / 2;
    tilt.rotation.z = Math.PI / 2;
    tilt.add(model);
    yaw.add(tilt);
    yaw.position.set(npc.root.position.x, 0.09, npc.root.position.z);
    yaw.rotation.y = npc.root.rotation.y + 0.6;
    scene.add(yaw);
    drops.push({ object: yaw, time: 0 });
  }
  function chooseSpawn(npc: Npc, player: NpcPlayerPosition): boolean {
    let index = -1;
    for (let attempt = 0; attempt < 80; attempt++) {
      const candidate = navigation.randomNode(random);
      if (candidate < 0) break;
      const [x, z] = navigation.vertices[candidate];
      if (Math.hypot(x - player.x, z - player.z) < 10) continue;
      if (npcs.some((other) => other !== npc && other.active && Math.hypot(other.root.position.x - x, other.root.position.z - z) < 5)) continue;
      index = candidate;
      break;
    }
    if (index < 0) return false;
    const [x, z] = navigation.vertices[index];
    npc.root.position.set(x, 0, z);
    npc.root.rotation.y = random() * Math.PI * 2;
    npc.visual.rotation.z = 0;
    npc.visual.position.y = 0;
    npc.health.reset();
    npc.behavior.reset();
    npc.flashTime = 0;
    npc.flash.visible = false;
    npc.node = index;
    npc.path = [];
    npc.segment = null;
    npc.active = true;
    npc.root.visible = npc.shadow.visible = true;
    return true;
  }
  function nextRoute(npc: Npc) {
    const goal = navigation.randomNode(random, npc.node, 8);
    if (goal < 0 || goal === npc.node) return;
    npc.path = navigation.route(npc.node as number, goal);
    npc.node = goal;
  }
  function animate(npc: Npc, moving: boolean, dt: number, traveled: number) {
    npc.phase = (npc.phase + traveled * 4.2) % (Math.PI * 2);
    npc.stride = (npc.stride ?? 0) + ((moving ? 1 : 0) - (npc.stride ?? 0)) * (1 - Math.exp(-9 * dt));
    for (const side of ["L", "R"]) {
      const phase = npc.phase + (side === "L" ? 0 : Math.PI);
      const swing = Math.sin(phase) * npc.stride;
      const parts: [string, number][] = [
        ["Thigh", -swing * 0.42],
        ["Shin", Math.max(0, Math.cos(phase)) * npc.stride * 0.45]
      ];
      if (!propModel) parts.push(["UpperArm", swing * 0.32], ["Forearm", 0.12 * npc.stride]);
      for (const [part, angle] of parts) {
        const joint = npc.joints[part + side];
        if (joint) joint.joint.quaternion.copy(joint.rest).multiply(bend.setFromAxisAngle(localX, angle));
      }
    }
  }
  // A blinded bot throws its right arm up over its eyes.
  function coverEyes(npc: Npc) {
    const upper = npc.joints.UpperArmR;
    const fore = npc.joints.ForearmR;
    if (upper) upper.joint.quaternion.copy(upper.rest).multiply(bend.setFromAxisAngle(localX, -2.0));
    if (fore) fore.joint.quaternion.copy(fore.rest).multiply(bend.setFromAxisAngle(localX, -2.35));
    npc.handsPosed = false;
  }
  function poseHands(npc: Npc) {
    if (!propModel || npc.handsPosed) return;
    npc.root.updateMatrixWorld(true);
    for (const side of ["L", "R"]) {
      const parts = ["UpperArm", "Forearm", "Hand"].map((part) => npc.joints[part + side]);
      if (parts.some((part) => !part)) continue;
      const joints = parts as NpcJoint[];
      for (const { joint, rest } of joints) joint.quaternion.copy(rest);
      npc.root.updateMatrixWorld(true);
      const left = side === "L";
      const target = npc.root.localToWorld(new THREE.Vector3(left ? 0.10 : 0.04, left ? 1.34 : 1.30, left ? 0.48 : 0.23));
      const rotation = npc.root.getWorldQuaternion(new THREE.Quaternion());
      const pole = new THREE.Vector3(left ? 0.25 : -0.25, -0.8, -0.2).applyQuaternion(rotation);
      const direction = new THREE.Vector3(0, 0, 1).applyQuaternion(rotation);
      poseArm(joints[0].joint, joints[1].joint, joints[2].joint, target, pole, direction);
    }
    npc.handsPosed = true;
  }
  function updateNpc(npc: Npc, dt: number, player: NpcPlayerPosition) {
    if (!npc.loaded) return;
    if (!npc.active && !chooseSpawn(npc, player)) return;
    if (!npc.health.alive) {
      npc.deadTime = (npc.deadTime ?? 0) + dt;
      npc.visual.rotation.z = -Math.min(1, npc.deadTime * 2.5) * Math.PI / 2;
      npc.visual.position.y = 0.13 * Math.min(1, npc.deadTime * 2.5);
      if (npc.deadTime >= RESPAWN_SECONDS) {
        npc.active = false;
        npc.root.visible = npc.shadow.visible = false;
      }
      return;
    }
    const position = npc.root.position;
    const distance = Math.hypot(player.x - position.x, player.z - position.z);
    const npcEye = { x: position.x, y: position.y + 1.55, z: position.z };
    const playerEye = { x: player.x, y: (player.y ?? 0) + 1.55, z: player.z };
    // Blindness ticks down everywhere, not just on patrol: while it lasts
    // the bot cannot see the player, so it drops out of the fight.
    const wasBlinded = (npc.blinded ?? 0) > 0;
    npc.blinded = Math.max(0, (npc.blinded ?? 0) - dt);
    const blinded = npc.blinded > 0;
    if (wasBlinded && !blinded) poseHands(npc);
    // On Harmless the bots never see the player at all: they stay on
    // patrol, never engage and never fire — not even in retaliation,
    // since being hit only damages and tags a bot; it never wakes its
    // behaviour. Only sight starts a fight, and there is none.
    const visible = !harmless && !blinded && distance <= NPC_TUNING.range &&
      navigation.visibleBetween?.(npcEye, playerEye) === true && !isObscured(npcEye, playerEye);
    const encounter = npc.behavior.update(dt, {
      x: position.x, z: position.z, yaw: npc.root.rotation.y
    }, { x: player.x, z: player.z, speed: player.speed ?? 0 }, visible);
    npc.flashTime = Math.max(0, npc.flashTime - dt);
    if (encounter.mode !== "patrol") {
      npc.root.rotation.y = encounter.yaw;
      // Discard the old route after an encounter and plan from the current position.
      npc.segment = null;
      npc.path = [];
      npc.node = navigation.nearest(position.x, position.z);
      animate(npc, false, dt, 0);
      poseHands(npc);
      if (blinded) coverEyes(npc);
      if (encounter.fire) {
        npc.flashTime = 0.09;
        if (encounter.hit) onPlayerDamage?.(tuning.damage, npc);
        else onPlayerNearMiss?.(distance);
      }
      npc.flash.visible = npc.flashTime > 0;
      if (npc.flash.visible) npc.flash.scale.setScalar(0.10 * npc.flashTime / 0.09);
      npc.shadow.position.set(position.x, 0.025, position.z);
      npc.root.updateMatrixWorld(true);
      return;
    }
    npc.flash.visible = false;
    if (blinded) {
      // A blinded bot stops where it stands and covers its eyes.
      npc.segment = null;
      npc.path = [];
      animate(npc, false, dt, 0);
      coverEyes(npc);
      npc.shadow.position.set(position.x, 0.025, position.z);
      npc.root.updateMatrixWorld(true);
      return;
    }
    if (!npc.segment && !npc.path.length) nextRoute(npc);
    if (!npc.segment && npc.path.length) {
      const next = npc.path.shift();
      if (next) {
        const start: [number, number] = [npc.root.position.x, npc.root.position.z];
        const length = Math.hypot(next.point[0] - start[0], next.point[1] - start[1]);
        if (length > 0.001) npc.segment = { start, end: next.point, jump: next.jump, length, progress: 0 };
      }
    }
    npc.tagged = Math.max(0, (npc.tagged ?? 0) - dt);
    const speedScale = (npc.tagged ?? 0) > 0 ? TAG_SPEED_SCALE : 1;
    let traveled = 0;
    if (npc.segment) {
      const s = npc.segment;
      const previous = s.progress;
      s.progress = Math.min(1, s.progress + dt * (s.jump ? JUMP_SPEED : WALK_SPEED) * speedScale / s.length);
      traveled = (s.progress - previous) * s.length;
      const t = s.progress;
      npc.root.position.set(
        THREE.MathUtils.lerp(s.start[0], s.end[0], t),
        s.jump ? navigation.jumpHeight * 4 * t * (1 - t) : 0,
        THREE.MathUtils.lerp(s.start[1], s.end[1], t)
      );
      const desired = Math.atan2(s.end[0] - s.start[0], s.end[1] - s.start[1]);
      const difference = Math.atan2(Math.sin(desired - npc.root.rotation.y), Math.cos(desired - npc.root.rotation.y));
      npc.root.rotation.y += difference * (1 - Math.exp(-12 * dt));
      if (t >= 1) npc.segment = null;
    }
    animate(npc, traveled > 0, dt, traveled);
    poseHands(npc);
    npc.shadow.position.set(npc.root.position.x, 0.025, npc.root.position.z);
    npc.shadow.scale.set(0.8 + npc.root.position.y * 0.15, 0.8 + npc.root.position.y * 0.15, 1);
    npc.root.updateMatrixWorld(true);
  }

  return {
    update(dt, player) {
      if (!enabled) return;
      const step = Math.max(0, Math.min(dt, 0.1));
      for (const npc of npcs) updateNpc(npc, step, player);
      for (let i = drops.length - 1; i >= 0; i--) {
        const drop = drops[i];
        drop.time += step;
        const collected = drop.time < DROP_SECONDS && onAmmoPickup !== undefined &&
          Math.hypot(player.x - drop.object.position.x, player.z - drop.object.position.z) <= DROP_PICKUP_RADIUS &&
          onAmmoPickup();
        if (drop.time >= DROP_SECONDS || collected) {
          scene.remove(drop.object);
          drops.splice(i, 1);
        }
      }
    },
    hitTest(camera, maxDistance = Infinity, ndc = new THREE.Vector2(0, 0)) {
      if (!enabled) return null;
      camera.updateMatrixWorld(true);
      raycaster.setFromCamera(ndc, camera);
      raycaster.far = maxDistance;
      let closest: NpcHit | null = null;
      for (const npc of npcs) {
        if (!npc.active || !npc.health.alive) continue;
        npc.root.updateMatrixWorld(true);
        const hit = raycaster.intersectObjects(npc.volumes, false)[0];
        if (hit && (!closest || hit.distance < closest.distance)) {
          closest = { npc, zone: hit.object.userData.zone as HitZone, distance: hit.distance, point: hit.point };
        }
      }
      return closest;
    },
    applyFlash(point) {
      for (const npc of npcs) {
        if (!npc.active || !npc.loaded || !npc.health.alive) continue;
        const eye = { x: npc.root.position.x, y: npc.root.position.y + 1.55, z: npc.root.position.z };
        if (navigation.visibleBetween?.(eye, point) !== true || isObscured(eye, point)) continue;
        const facing = { x: Math.sin(npc.root.rotation.y), y: 0, z: Math.cos(npc.root.rotation.y) };
        const duration = blindDuration(eye, facing, point);
        if (duration > (npc.blinded ?? 0)) npc.blinded = duration;
      }
    },
    applyHit(hit, weapon) {
      if (!hit?.npc.health.apply(hit.zone, weapon)) return false;
      hit.npc.tagged = TAG_SECONDS;
      if (!hit.npc.health.alive) {
        hit.npc.deadTime = 0;
        hit.npc.segment = null;
        hit.npc.path = [];
        hit.npc.root.position.y = 0;
        dropGun(hit.npc);
      }
      return true;
    },
    meleeTest(camera, range) {
      if (!enabled) return null;
      const forward = camera.getWorldDirection(new THREE.Vector3());
      let closest: NpcHit | null = null;
      for (const npc of npcs) {
        if (!npc.active || !npc.health.alive) continue;
        const point = npc.root.position.clone();
        point.y += 1.05;
        if (!inMeleeArc(camera.position, forward, point, range)) continue;
        const distance = camera.position.distanceTo(point);
        if (!closest || distance < closest.distance) closest = { npc, zone: "body", distance, point };
      }
      return closest;
    },
    applyMelee(hit, kind, attacker) {
      if (!hit) return false;
      // A heavy stab into an enemy's back — they are facing away from the
      // attacker — kills outright.
      const facing = { x: Math.sin(hit.npc.root.rotation.y), y: 0, z: Math.cos(hit.npc.root.rotation.y) };
      const backstab = kind === "heavy" && attacker !== undefined && behindTarget(attacker, hit.npc.root.position, facing);
      if (!hit.npc.health.applyDamage(backstab ? MAX_HEALTH : MELEE_DAMAGE[kind])) return false;
      hit.npc.tagged = TAG_SECONDS;
      if (!hit.npc.health.alive) {
        hit.npc.deadTime = 0;
        hit.npc.segment = null;
        hit.npc.path = [];
        hit.npc.root.position.y = 0;
        dropGun(hit.npc);
      }
      return true;
    },
    aliveStates() {
      const states: Partial<Record<NpcVariant, boolean>> = {};
      // With bots toggled off they are out of the game entirely, so every bot
      // reports dead and the scoreboard shows a skull for each of them.
      for (const npc of npcs) states[npc.variant] = enabled && (!npc.loaded || (npc.active && npc.health.alive));
      return states;
    },
    setDifficulty(level) {
      Object.assign(tuning, tuningForDifficulty(level));
      // The scene passes the slider as a fraction; the band helper
      // works in the slider's own points.
      harmless = difficultyBand(level * 100).harmless;
    },
    setEnabled(value) {
      enabled = value;
      if (enabled) {
        for (const npc of npcs) {
          npc.root.visible = npc.active;
          npc.shadow.visible = npc.active;
        }
        return;
      }
      for (const npc of npcs) {
        npc.root.visible = false;
        npc.shadow.visible = false;
      }
      for (const drop of drops) scene.remove(drop.object);
      drops.length = 0;
    },
    dispose() {
      disposed = true;
      for (const drop of drops) scene.remove(drop.object);
      drops.length = 0;
      for (const npc of npcs) {
        scene.remove(npc.root, npc.shadow);
        if (npc.model) disposeModel(npc.model, { disposeTextures: true });
      }
      if (propModel) disposeModel(propModel, { disposeTextures: true });
      flashGeometry.dispose();
      flashMaterial.dispose();
      shadowGeometry.dispose();
      shadowMaterial.dispose();
      texture.dispose();
      hitMaterial.dispose();
      for (const geometry of Object.values(hitGeometries)) geometry.dispose();
    }
  };
}
