import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createPlayerController } from "../input/playerController.ts";
import type { PlayerShot, PlayerWeaponChange } from "../input/playerController.ts";
import { createViewModel } from "../viewmodel/createViewModel.ts";
import { disposeModel } from "./modelResources.ts";
import { BASE_FOV, scopeFov } from "../simulation/weaponState.ts";
import type { WeaponId } from "../simulation/weaponState.ts";
import { createRecoilMotion } from "../simulation/recoilMotion.ts";
import { createSprayMotion, movementBloom, movementSpreadScale, spreadToNdc } from "../simulation/sprayMotion.ts";
import { createAmmoState } from "../simulation/ammoState.ts";
import type { AmmoSnapshot } from "../simulation/ammoState.ts";
import { createImpactDecals } from "./impactDecals.ts";
import { createHitMarkers } from "./hitMarkers.ts";
import { createNavigation } from "../simulation/navigation.ts";
import type { NavMesh, NavigationPoint } from "../simulation/navigation.ts";
import { createNpcManager } from "./npcManager.ts";
import type { Npc, NpcManager } from "./npcManager.ts";
import { VARIANTS } from "./npcAssets.ts";
import type { NpcVariant } from "./npcAssets.ts";
import { createScoreState } from "../simulation/scoreState.ts";
import type { ScoreRow } from "../simulation/scoreState.ts";
import { createHealth } from "../simulation/health.ts";
import { createMediterraneanSky } from "./mediterraneanSky.ts";
import navmeshData from "../data/navmesh.json";
import layoutData from "../data/map-layout.json";
import type { MapLayout } from "../simulation/collisionWorld.ts";
import { createSmokeSimulation } from "../simulation/smokeSimulation.ts";
import { createSmokeRenderer } from "./smokeRenderer.ts";
import { createGunAudio, createSwapAudio, createBmgAudio } from "./gunAudio.ts";

export type GameAmmoChange = AmmoSnapshot & {
  reserve: number;
};

export type GameScoreRow = ScoreRow & {
  alive: boolean;
};

export type GameEvents = {
  onPauseChange?: (paused: boolean) => void;
  onWeaponChange?: (change: PlayerWeaponChange) => void;
  onScopedShot?: () => void;
  onAmmoChange?: (ammo: GameAmmoChange) => void;
  onHealthChange?: (health: number) => void;
  onDamage?: () => void;
  onScoreChange?: (rows: GameScoreRow[]) => void;
};

export type GameHandle = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  ready: Promise<void>;
  resume: () => void;
  setSensitivity: (value: number) => void;
  setBotsEnabled: (enabled: boolean) => void;
  applyPlayerDamage: (amount: number) => void;
  respawnPlayer: () => void;
  dispose: () => void;
};

const navmesh = navmeshData as NavMesh;
const layout = layoutData as MapLayout;

export function createGameScene(canvas: HTMLCanvasElement, events: GameEvents = {}): GameHandle {
  const { onPauseChange, onWeaponChange, onScopedShot, onAmmoChange, onHealthChange, onDamage, onScoreChange } = events;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#f3d9b3");
  const sky = createMediterraneanSky(scene);
  const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.08, 350);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  scene.add(new THREE.HemisphereLight(0xfff1dc, 0xd2bda0, 1.4));
  const sun = new THREE.DirectionalLight(0xffe5bf, 3.0);
  sun.position.set(-35, 60, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 1, far: 180 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.035;
  scene.add(sun, sun.target);

  let paused = false;
  let mapLoaded = false;
  let selectedWeapon: WeaponId = "rifle";
  const recoil = createRecoilMotion();
  const spray = createSprayMotion();
  const ammo = createAmmoState();
  const health = createHealth();
  const score = createScoreState([
    { id: "player", name: "You", player: true },
    ...VARIANTS.map((variant) => ({ id: variant, name: variant.charAt(0).toUpperCase() + variant.slice(1), player: false }))
  ]);
  const navigation = createNavigation(navmesh, layout);
  const smoke = createSmokeSimulation(layout);
  const smokeVisuals = createSmokeRenderer(scene, smoke, `${import.meta.env.BASE_URL}models/smoke-prop.glb`);
  const gunAudio = createGunAudio(`${import.meta.env.BASE_URL}audio/`);
  const swapAudio = createSwapAudio(`${import.meta.env.BASE_URL}audio/`);
  const bmgAudio = createBmgAudio(`${import.meta.env.BASE_URL}audio/`);
  let npcs: NpcManager | undefined;
  let botsEnabled = true;
  const impacts = createImpactDecals(scene);
  const hitMarkers = createHitMarkers(scene);
  const player = createPlayerController(canvas, camera, {
    onPause: pause,
    onWeaponChange: weaponChanged,
    onFire: fire,
    onReload: beginReload,
    canAim: () => !ammo.reloading,
    onThrowSmoke: throwSmoke,
    onClearDecals: () => impacts.clear()
  });
  const viewModel = createViewModel({
    body: `${import.meta.env.BASE_URL}models/characters/player.glb`,
    rifle: `${import.meta.env.BASE_URL}models/vesper-72.glb`,
    awp: `${import.meta.env.BASE_URL}models/alpine-90.glb`,
    smoke: `${import.meta.env.BASE_URL}models/smoke-prop.glb`
  }, BASE_FOV);
  let disposed = false;
  let model: THREE.Group | undefined;
  function notifyAmmo() { onAmmoChange?.({ ...ammo.snapshot(selectedWeapon), reserve: ammo.reserveRounds(selectedWeapon) }); }
  let lastScoreSignature = "";
  function notifyScore() {
    const states = npcs?.aliveStates() ?? {};
    const rows: GameScoreRow[] = score.snapshot().map((row) => ({
      ...row,
      alive: row.player ? health.alive : states[row.id as NpcVariant] ?? true
    }));
    const signature = rows.map((row) => `${row.id}:${row.kills}:${row.deaths}:${row.points}:${row.headshots}:${row.alive}`).join("|");
    if (signature === lastScoreSignature) return;
    lastScoreSignature = signature;
    onScoreChange?.(rows);
  }
  notifyScore();
  function weaponChanged(state: PlayerWeaponChange) {
    if (state.weapon === "smoke") {
      ammo.cancelReload();
      spray.reset();
      recoil.reset();
      player.setSprayOffset(0, 0);
      player.setRecoilOffset(0, 0);
      notifyAmmo();
      onWeaponChange?.(state);
      return;
    }
    if (state.weapon !== selectedWeapon) {
      swapAudio.playSwap();
      ammo.cancelReload();
      spray.reset();
      player.setSprayOffset(0, 0);
      recoil.reset();
      player.setRecoilOffset(0, 0);
      selectedWeapon = state.weapon;
      notifyAmmo();
      if (ammo.snapshot(selectedWeapon).rounds === 0) beginReload();
    }
    onWeaponChange?.(state);
  }
  function throwSmoke(long: boolean, power = 0) {
    if (paused || !health.alive || !mapLoaded) return;
    const direction = camera.getWorldDirection(new THREE.Vector3());
    smoke.throw(camera.position, direction, long, power);
    viewModel.throwSmoke();
  }
  function beginReload() {
    if (!ammo.startReload(selectedWeapon)) return;
    player.resetAim();
    notifyAmmo();
  }
  function fire(shot: PlayerShot): boolean {
    const { weapon, aimed } = shot;
    if (!ammo.fire(weapon)) return false;
    if (weapon === "rifle") gunAudio.playShot();
    if (weapon === "awp") bmgAudio.playShot();
    const spreadScale = movementSpreadScale(player.state.grounded, player.sprinting);
    let ndc: { x: number; y: number } | undefined;
    if (weapon === "rifle") {
      const fired = spray.fire(spreadScale);
      player.setSprayOffset(fired.pitch, fired.yaw);
      ndc = spreadToNdc(fired.spreadX, fired.spreadY, camera.fov, camera.aspect);
    } else if (weapon === "awp") {
      const bloom = movementBloom(spreadScale);
      if (bloom.x !== 0 || bloom.y !== 0) ndc = spreadToNdc(bloom.x, bloom.y, camera.fov, camera.aspect);
    }
    const surface = impacts.trace(camera, ndc);
    const hit = npcs?.hitTest(camera, surface?.distance ?? camera.far, ndc ? new THREE.Vector2(ndc.x, ndc.y) : undefined);
    if (hit) {
      if (npcs?.applyHit(hit, weapon)) {
        score.recordHit("player", hit.zone);
        const killed = !hit.npc.health.alive;
        if (killed) score.recordKill("player", hit.npc.variant);
        notifyScore();
        const towardShooter = hit.point.clone().sub(camera.position).normalize();
        hitMarkers.spawn(hit.point.clone().addScaledVector(towardShooter, -0.04), killed ? "kill" : "hit");
      }
    } else {
      impacts.mark(camera, surface);
      if (surface) {
        const towardShooter = surface.point.clone().sub(camera.position).normalize();
        hitMarkers.spawn(surface.point.clone().addScaledVector(towardShooter, -0.04), "miss");
      }
    }
    const settle = recoil.fire(weapon, aimed);
    if (weapon !== "rifle") player.addAimOffset(settle.pitch, settle.yaw);
    if (weapon === "awp" && aimed) onScopedShot?.();
    else viewModel.fire(weapon);
    notifyAmmo();
    if (ammo.snapshot(weapon).rounds === 0) beginReload();
    return true;
  }

  function applyPlayerDamage(amount: number, attacker?: Npc) {
    if (paused || !health.applyDamage(amount)) return;
    if (attacker) {
      // Bot shots carry no hit zone, so they score as body hits.
      score.recordHit(attacker.variant, "body");
      if (!health.alive) score.recordKill(attacker.variant, "player");
      notifyScore();
    }
    onHealthChange?.(health.value);
    onDamage?.();
    if (!health.alive) {
      player.setEnabled(false);
      recoil.reset();
      viewModel.clearFlashes();
    }
  }

  function pause() {
    if (paused || disposed || !health.alive) return;
    paused = true;
    player.setEnabled(false);
    recoil.reset();
    spray.reset();
    player.setSprayOffset(0, 0);
    player.setRecoilOffset(0, 0);
    viewModel.clearFlashes();
    onPauseChange?.(true);
  }

  function resume() {
    if (!paused || disposed || !health.alive) return;
    paused = false;
    player.setEnabled(mapLoaded);
    onPauseChange?.(false);
    if (mapLoaded) player.capturePointer(true);
  }

  const ready: Promise<void> = new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/italian-quarter.glb`).then((gltf) => {
    if (disposed) {
      disposeModel(gltf.scene);
      return;
    }
    model = gltf.scene;
    model.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) {
        // Tiny paving bevels should receive building shadows without casting noisy ones.
        mesh.castShadow = !/Hand-laid limestone paving|Street foundation/.test(mesh.name);
        mesh.receiveShadow = true;
      }
    });
    scene.add(model);
    impacts.setMap(model);
    npcs = createNpcManager(scene, navigation, `${import.meta.env.BASE_URL}models/characters/`, {
      propUrl: `${import.meta.env.BASE_URL}models/vesper-72.glb`,
      onPlayerDamage: applyPlayerDamage,
      onAmmoPickup: () => {
        if (!ammo.refillReserve("rifle")) return false;
        notifyAmmo();
        return true;
      },
      isObscured: smoke.obscures as (a: NavigationPoint, b: NavigationPoint) => boolean
    });
    npcs.setEnabled(botsEnabled);
    renderer.shadowMap.needsUpdate = true;
    mapLoaded = true;
    player.setEnabled(!paused);
  });

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    viewModel.resize(camera.aspect);
    renderer.setSize(width, height, false);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  let last = 0;
  let zoom = 1;
  let gameTime = 0;
  renderer.setAnimationLoop((time) => {
    const delta = last ? (time - last) / 1000 : 0;
    last = time;
    const distance = player.update(delta);
    const dt = Math.max(0, Math.min(delta, 0.1));
    if (!paused && health.alive) {
      gameTime += dt;
      smoke.update(dt);
    }
    if (!paused && health.alive) npcs?.update(dt, { ...player.state, speed: dt > 0 ? distance / dt : 0 });
    notifyScore();
    hitMarkers.update(dt, camera.position);
    if (!paused && ammo.update(dt)) notifyAmmo();
    zoom += (player.zoom - zoom) * (1 - Math.exp(-18 * dt));
    if (Math.abs(player.zoom - zoom) < 0.0001) zoom = player.zoom;
    const fov = scopeFov(zoom);
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const kick = recoil.update(dt);
    const sprayOffset = spray.update(dt, movementSpreadScale(player.state.grounded, player.sprinting));
    player.setSprayOffset(sprayOffset.pitch, sprayOffset.yaw);
    player.setRecoilOffset(selectedWeapon === "rifle" ? 0 : kick.pitch, selectedWeapon === "rifle" ? 0 : kick.yaw);
    viewModel.update(distance, player.state.grounded, delta, player, kick, ammo.progress, camera.rotation.x, player.state.velocityY);
    sky.update(camera.position);
    smokeVisuals.render(renderer, scene, camera, gameTime);
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(viewModel.bodyScene, viewModel.camera);
    renderer.render(viewModel.scene, viewModel.camera);
    renderer.autoClear = true;
  });

  return {
    scene, camera, renderer, ready, resume,
    setSensitivity: player.setSensitivity,
    setBotsEnabled(enabled) {
      botsEnabled = enabled;
      npcs?.setEnabled(enabled);
    },
    applyPlayerDamage,
    respawnPlayer() {
      if (health.alive || disposed) return;
      health.reset();
      ammo.reset();
      spray.reset();
      recoil.reset();
      smoke.clear();
      notifyAmmo();
      player.respawn();
      player.setEnabled(mapLoaded);
      onHealthChange?.(health.value);
      if (mapLoaded) player.capturePointer(true);
    },
    dispose() {
      disposed = true;
      observer.disconnect();
      player.dispose();
      viewModel.dispose();
      impacts.dispose();
      hitMarkers.dispose();
      smokeVisuals.dispose();
      gunAudio.dispose();
      swapAudio.dispose();
      bmgAudio.dispose();
      sky.dispose();
      npcs?.dispose();
      renderer.setAnimationLoop(null);
      if (model) disposeModel(model);
      sun.shadow.map?.dispose();
      renderer.dispose();
    }
  };
}
