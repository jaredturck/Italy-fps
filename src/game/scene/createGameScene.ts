import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createPlayerController } from "../input/playerController.ts";
import type { PlayerShot, PlayerWeaponChange } from "../input/playerController.ts";
import { createViewModel } from "../viewmodel/createViewModel.ts";
import { disposeModel } from "./modelResources.ts";
import { BASE_FOV, scopeFov } from "../simulation/weaponState.ts";
import type { SecondaryWeapon, WeaponId } from "../simulation/weaponState.ts";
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
import { createSmokeSimulation, SMOKE } from "../simulation/smokeSimulation.ts";
import { blindDuration, createFlashSimulation, FLASH_FUSE } from "../simulation/flashSimulation.ts";
import { createFlashRenderer } from "./flashRenderer.ts";
import { createTrajectoryRenderer } from "./trajectoryRenderer.ts";
import { MELEE_RANGE } from "../simulation/melee.ts";
import type { MeleeKind } from "../simulation/melee.ts";
import { createSmokeRenderer } from "./smokeRenderer.ts";
import { createGunAudio, createSwapAudio, createBmgAudio, createWhooshAudio, createPlayerHitAudio } from "./gunAudio.ts";
import { createItemAudio } from "./itemAudio.ts";
import { applyMapTextures } from "./mapTextures.ts";

export type GameAmmoChange = AmmoSnapshot & {
  reserve: number;
};

export type GameScoreRow = ScoreRow & {
  alive: boolean;
};

export type GameEvents = {
  onPauseChange?: (paused: boolean) => void;
  onInventoryChange?: (open: boolean) => void;
  onWeaponChange?: (change: PlayerWeaponChange) => void;
  onScopedShot?: () => void;
  onAmmoChange?: (ammo: GameAmmoChange) => void;
  onHealthChange?: (health: number) => void;
  onDamage?: () => void;
  onFlashBlind?: (duration: number) => void;
  onScoreChange?: (rows: GameScoreRow[]) => void;
};

export type GameHandle = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  ready: Promise<void>;
  resume: () => void;
  closeInventory: () => void;
  setSecondary: (weapon: SecondaryWeapon) => void;
  setSensitivity: (value: number) => void;
  setBotsEnabled: (enabled: boolean) => void;
  setBotDifficulty: (level: number) => void;
  applyPlayerDamage: (amount: number) => void;
  respawnPlayer: () => void;
  dispose: () => void;
};

const navmesh = navmeshData as NavMesh;
const layout = layoutData as MapLayout;

export function createGameScene(canvas: HTMLCanvasElement, events: GameEvents = {}): GameHandle {
  const { onPauseChange, onInventoryChange, onWeaponChange, onScopedShot, onAmmoChange, onHealthChange, onDamage, onScoreChange, onFlashBlind } = events;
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
  let inventoryOpen = false;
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
  const itemAudio = createItemAudio();
  const smoke = createSmokeSimulation(layout, {
    onBounce: (point, impact) => itemAudio.playBounce(point.distanceTo(camera.position), impact),
    onBloom: (point) => itemAudio.playSmokeBloom(point.distanceTo(camera.position))
  });
  const smokeVisuals = createSmokeRenderer(scene, smoke, `${import.meta.env.BASE_URL}models/smoke-prop.glb`);
  const flash = createFlashSimulation(layout, {
    onBounce: (point, impact) => itemAudio.playBounce(point.distanceTo(camera.position), impact)
  });
  const flashVisuals = createFlashRenderer(scene);
  const trajectory = createTrajectoryRenderer(scene);
  const gunAudio = createGunAudio(`${import.meta.env.BASE_URL}audio/`);
  const swapAudio = createSwapAudio(`${import.meta.env.BASE_URL}audio/`);
  const bmgAudio = createBmgAudio(`${import.meta.env.BASE_URL}audio/`);
  const whooshAudio = createWhooshAudio(`${import.meta.env.BASE_URL}audio/`);
  const playerHitAudio = createPlayerHitAudio(`${import.meta.env.BASE_URL}audio/`);
  let npcs: NpcManager | undefined;
  let botsEnabled = true;
  let botDifficulty = 0.5;
  const impacts = createImpactDecals(scene);
  const hitMarkers = createHitMarkers(scene);
  const player = createPlayerController(canvas, camera, {
    onPause: pause,
    onInventory: openInventory,
    onWeaponChange: weaponChanged,
    onFire: fire,
    onMelee: melee,
    onReload: beginReload,
    canAim: () => !ammo.reloading,
    onThrowSmoke: throwSmoke,
    onThrowFlash: throwFlash,
    onChargeStart: (item) => { if (item === "flash") itemAudio.playPinPull(); else itemAudio.playSmokeRelease(); },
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
    if (state.weapon === "smoke" || state.weapon === "knife" || state.weapon === "flash") {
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
  function melee(kind: MeleeKind) {
    if (paused || !health.alive || !mapLoaded) return;
    itemAudio.playKnifeSwing(kind);
    viewModel.melee(kind);
    const hit = npcs?.meleeTest(camera, MELEE_RANGE);
    if (hit && npcs?.applyMelee(hit, kind, camera.position)) {
      itemAudio.playKnifeHit();
      score.recordHit("player", hit.zone);
      const killed = !hit.npc.health.alive;
      if (killed) score.recordKill("player", hit.npc.variant);
      notifyScore();
      const towardShooter = hit.point.clone().sub(camera.position).normalize();
      hitMarkers.spawn(hit.point.clone().addScaledVector(towardShooter, -0.04), killed ? "kill" : "hit");
    }
  }
  function throwSmoke(long: boolean, power = 0, sprint = false) {
    if (paused || !health.alive || !mapLoaded) return;
    const direction = camera.getWorldDirection(new THREE.Vector3());
    smoke.throw(camera.position, direction, long, power, sprint);
    viewModel.throwSmoke();
  }
  function throwFlash(long: boolean, power = 0, sprint = false) {
    if (paused || !health.alive || !mapLoaded) return;
    const direction = camera.getWorldDirection(new THREE.Vector3());
    flash.throw(camera.position, direction, long, power, sprint);
    viewModel.throwSmoke();
  }
  // A flashbang pops: everyone with a clear view of it — bots and the
  // player alike — is blinded by how directly they were facing it.
  function detonateFlash(point: THREE.Vector3) {
    itemAudio.playFlashBang(point.distanceTo(camera.position));
    flashVisuals.burst(point);
    npcs?.applyFlash(point);
    const eye = camera.position;
    const direction = camera.getWorldDirection(new THREE.Vector3());
    const clear = navigation.visibleBetween?.(eye, point) === true && !smoke.obscures(eye, point);
    if (!clear) return;
    const duration = blindDuration(eye, direction, point);
    if (duration > 0) onFlashBlind?.(duration);
  }
  function beginReload() {
    if (!ammo.startReload(selectedWeapon)) return;
    player.resetAim();
    notifyAmmo();
  }
  function fire(shot: PlayerShot): boolean {
    const { weapon, aimed } = shot;
    if (!ammo.fire(weapon)) return false;
    if (weapon === "rifle" || weapon === "aug") gunAudio.playShot();
    if (weapon === "awp") bmgAudio.playShot();
    const spreadScale = movementSpreadScale(player.state.grounded, player.sprinting, player.moving);
    let ndc: { x: number; y: number } | undefined;
    if (weapon === "rifle" || weapon === "aug") {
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
    if (weapon === "awp") player.addAimOffset(settle.pitch, settle.yaw);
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
      playerHitAudio.playHit();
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
    if (inventoryOpen) {
      inventoryOpen = false;
      onInventoryChange?.(false);
    }
    player.setEnabled(mapLoaded);
    onPauseChange?.(false);
    if (mapLoaded) player.capturePointer(true);
  }

  // The inventory rides on the pause: opening it pauses the game and
  // shows the loadout instead of the pause menu, and closing it resumes.
  function openInventory() {
    if (inventoryOpen || disposed || !health.alive) return;
    pause();
    if (!paused) return;
    inventoryOpen = true;
    onInventoryChange?.(true);
  }

  function closeInventory() {
    if (!inventoryOpen) return;
    resume();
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
    applyMapTextures(model, `${import.meta.env.BASE_URL}textures/`);
    impacts.setMap(model);
    npcs = createNpcManager(scene, navigation, `${import.meta.env.BASE_URL}models/characters/`, {
      propUrl: `${import.meta.env.BASE_URL}models/vesper-72.glb`,
      onPlayerDamage: applyPlayerDamage,
      onPlayerNearMiss: (distance) => whooshAudio.playWhoosh(Math.min(1, Math.max(0.15, 12 / Math.max(distance, 4)))),
      onAmmoPickup: () => {
        if (!ammo.refillReserve("rifle")) return false;
        notifyAmmo();
        return true;
      },
      isObscured: smoke.obscures as (a: NavigationPoint, b: NavigationPoint) => boolean
    });
    npcs.setEnabled(botsEnabled);
    npcs.setDifficulty(botDifficulty);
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
      for (const point of flash.update(dt)) detonateFlash(point);
    }
    flashVisuals.sync(flash);
    flashVisuals.update(dt);
    // While a throw is being charged, trace where it will go: the
    // prediction runs the throw's own physics, bounces and all. A
    // smoke's trace ends where it would bloom; a flashbang's ends at
    // its fuse, mid-flight if it is still travelling.
    const charging = player.throwState;
    if (charging && !paused && health.alive && (player.weapon === "smoke" || player.weapon === "flash")) {
      const direction = new THREE.Vector3();
      camera.getWorldDirection(direction);
      const origin = camera.position.clone().addScaledVector(direction, 0.35);
      origin.y -= 0.08;
      const isFlash = player.weapon === "flash";
      const prediction = smoke.predict(origin, direction, charging.long, charging.power, isFlash ? FLASH_FUSE : SMOKE.maxFuse, isFlash ? undefined : SMOKE.fuse, charging.sprint);
      trajectory.show(prediction.points, prediction.bounces, prediction.end, prediction.landed, camera.position);
    } else trajectory.hide();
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
    const sprayOffset = spray.update(dt, movementSpreadScale(player.state.grounded, player.sprinting, player.moving));
    player.setSprayOffset(sprayOffset.pitch, sprayOffset.yaw);
    player.setRecoilOffset(selectedWeapon === "awp" ? kick.pitch : 0, selectedWeapon === "awp" ? kick.yaw : 0);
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
    scene, camera, renderer, ready, resume, closeInventory,
    setSecondary: player.setSecondary,
    setSensitivity: player.setSensitivity,
    setBotsEnabled(enabled) {
      botsEnabled = enabled;
      npcs?.setEnabled(enabled);
    },
    setBotDifficulty(level) {
      botDifficulty = level;
      npcs?.setDifficulty(level);
    },
    applyPlayerDamage,
    respawnPlayer() {
      if (health.alive || disposed) return;
      health.reset();
      ammo.reset();
      spray.reset();
      recoil.reset();
      smoke.clear();
      flash.clear();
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
      flashVisuals.dispose();
      trajectory.dispose();
      itemAudio.dispose();
      gunAudio.dispose();
      swapAudio.dispose();
      bmgAudio.dispose();
      whooshAudio.dispose();
      playerHitAudio.dispose();
      sky.dispose();
      npcs?.dispose();
      renderer.setAnimationLoop(null);
      if (model) disposeModel(model);
      sun.shadow.map?.dispose();
      renderer.dispose();
    }
  };
}
