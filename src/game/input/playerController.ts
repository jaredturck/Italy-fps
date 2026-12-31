import * as THREE from "three";
import layoutData from "../data/map-layout.json" with { type: "json" };
import { createCollisionWorld } from "../simulation/collisionWorld.ts";
import type { MapLayout } from "../simulation/collisionWorld.ts";
import { createPlayerPhysics, PLAYER } from "../simulation/playerPhysics.ts";
import type { PlayerState } from "../simulation/playerPhysics.ts";
import { createWeaponState } from "../simulation/weaponState.ts";
import type { WeaponId } from "../simulation/weaponState.ts";
import { DEFAULT_SENSITIVITY, normalizeSensitivity } from "../../general/settings.ts";
import { createFireControl } from "../simulation/fireControl.ts";
import type { FireShot } from "../simulation/fireControl.ts";
import { createInputListeners } from "./inputListeners.ts";

const STEP = 1 / 120;
// Holding a mouse button with smoke equipped charges the throw; a full
// charge takes this long, and the throw fires on release.
const SMOKE_CHARGE_SECONDS = 1.25;

const layout = layoutData as MapLayout;

export type PlayerWeapon = WeaponId | "smoke";

export type PlayerWeaponChange = {
  weapon: PlayerWeapon;
  scopeLevel: number;
};

export type PlayerShot = FireShot & {
  aimed: boolean;
};

export type PlayerControllerEvents = {
  onPause?: () => void;
  onWeaponChange?: (change: PlayerWeaponChange) => void;
  onFire?: (shot: PlayerShot) => boolean | void;
  onReload?: () => void;
  canAim?: () => boolean;
  onThrowSmoke?: (long: boolean, power: number) => void;
  onClearDecals?: () => void;
};

export type PlayerController = {
  state: PlayerState;
  aiming: boolean;
  sprinting: boolean;
  smokeCharge: number;
  weapon: PlayerWeapon;
  scopeLevel: number;
  zoom: number;
  resetAim: () => void;
  respawn: () => void;
  addAimOffset: (nextPitch: number, nextYaw: number) => void;
  setSprayOffset: (nextPitch: number, nextYaw: number) => void;
  setRecoilOffset: (nextPitch: number, nextYaw: number) => void;
  setEnabled: (value: boolean) => void;
  capturePointer: (allowFreeLook?: boolean) => void;
  setSensitivity: (value: number) => void;
  update: (delta: number) => number;
  dispose: () => void;
};

export function createPlayerController(canvas: HTMLCanvasElement, camera: THREE.PerspectiveCamera, events: PlayerControllerEvents = {}): PlayerController {
  const { onPause, onWeaponChange, onFire, onReload, canAim = () => true, onThrowSmoke, onClearDecals } = events;
  const physics = createPlayerPhysics(createCollisionWorld(layout));
  const weapons = createWeaponState(onWeaponChange);
  let sensitivity = DEFAULT_SENSITIVITY;
  let yaw = 0;
  let pitch = -0.045;
  let accumulator = 0;
  let jumpQueued = false;
  let enabled = false;
  let recoilPitch = 0;
  let recoilYaw = 0;
  let sprayPitch = 0;
  let sprayYaw = 0;
  let smokeEquipped = false;
  let sprinting = false;
  let chargeState: { long: boolean; seconds: number } | null = null;
  const fireControl = createFireControl((shot) => onFire?.(shot as PlayerShot));
  const currentShot = (): PlayerShot => ({ weapon: weapons.weapon, aimed: weapons.aiming || weapons.scopeLevel > 0 });

  camera.rotation.order = "YXZ";
  camera.rotation.set(pitch, yaw, 0);

  function syncRotation() {
    camera.rotation.set(Math.max(-1.4, Math.min(1.4, pitch + recoilPitch + sprayPitch)), yaw + recoilYaw + sprayYaw, 0);
  }

  function syncCamera() {
    const { x, y, z } = physics.state;
    camera.position.set(x, y + PLAYER.eyeHeight, z);
  }
  syncCamera();

  function releaseInput() {
    jumpQueued = false;
    accumulator = 0;
    chargeState = null;
    fireControl.release();
    weapons.clearHeld();
  }

  function releaseSmokeThrow() {
    if (!chargeState) return;
    const { long } = chargeState;
    const power = Math.min(1, chargeState.seconds / SMOKE_CHARGE_SECONDS);
    chargeState = null;
    onThrowSmoke?.(long, power);
  }

  function clearInput() {
    input.clearTransient();
    releaseInput();
  }

  function rotate(dx: number, dy: number) {
    const scale = 0.0025 * sensitivity / weapons.zoom;
    yaw -= dx * scale;
    pitch = Math.max(-1.4, Math.min(1.4, pitch - dy * scale));
    syncRotation();
  }

  const input = createInputListeners(canvas, {
    isEnabled: () => enabled,
    onLook: rotate,
    onPause: () => onPause?.(),
    onSwitchWeapon() {
      fireControl.release();
      chargeState = null;
      smokeEquipped = false;
      weapons.switchWeapon();
    },
    onToggleSmoke() {
      fireControl.release();
      chargeState = null;
      weapons.resetAim();
      smokeEquipped = !smokeEquipped;
      onWeaponChange?.({ weapon: smokeEquipped ? "smoke" : weapons.weapon, scopeLevel: 0 });
    },
    onSelectWeapon(target) {
      fireControl.release();
      chargeState = null;
      if (target === "smoke") {
        if (smokeEquipped) return;
        weapons.resetAim();
        smokeEquipped = true;
        onWeaponChange?.({ weapon: "smoke", scopeLevel: 0 });
        return;
      }
      const wasSmoke = smokeEquipped;
      const before = weapons.weapon;
      smokeEquipped = false;
      weapons.selectWeapon(target);
      // Leaving smoke for the gun already underneath changes nothing in the
      // weapon state, so report the change from here.
      if (wasSmoke && before === target) onWeaponChange?.({ weapon: target, scopeLevel: 0 });
    },
    onReload() {
      if (!smokeEquipped) onReload?.();
    },
    onClearDecals() {
      onClearDecals?.();
    },
    onPrimaryDown() {
      if (smokeEquipped) {
        if (!chargeState) chargeState = { long: false, seconds: 0 };
      } else fireControl.press(currentShot);
    },
    onPrimaryUp() {
      if (chargeState && !chargeState.long) releaseSmokeThrow();
      fireControl.release();
    },
    onSecondaryDown() {
      if (smokeEquipped) {
        if (input.isActive() && !chargeState) chargeState = { long: true, seconds: 0 };
        return;
      }
      if (!canAim()) return;
      canvas.focus({ preventScroll: true });
      weapons.secondaryDown();
    },
    onSecondaryUp() {
      if (chargeState?.long) releaseSmokeThrow();
      weapons.secondaryUp();
    },
    onInputCleared: releaseInput,
    onPointerLockReleased() {
      canvas.blur();
      // Browsers often consume Escape before it reaches the page.
      if (enabled) onPause?.();
    }
  });

  return {
    state: physics.state,
    get aiming() { return weapons.aiming; },
    get sprinting() { return sprinting; },
    get smokeCharge() { return chargeState ? Math.min(1, chargeState.seconds / SMOKE_CHARGE_SECONDS) : 0; },
    get weapon() { return smokeEquipped ? "smoke" : weapons.weapon; },
    get scopeLevel() { return weapons.scopeLevel; },
    get zoom() { return weapons.zoom; },
    resetAim() { weapons.resetAim(); },
    respawn() {
      clearInput();
      Object.assign(physics.state, {
        x: layout.spawn.x, y: layout.spawn.y ?? 0, z: layout.spawn.z,
        velocityY: 0, grounded: true
      });
      yaw = 0;
      pitch = -0.045;
      recoilPitch = recoilYaw = sprayPitch = sprayYaw = 0;
      weapons.resetAim();
      if (smokeEquipped) {
        smokeEquipped = false;
        onWeaponChange?.({ weapon: weapons.weapon, scopeLevel: 0 });
      }
      syncCamera();
      syncRotation();
    },
    addAimOffset(nextPitch, nextYaw) {
      pitch = Math.max(-1.4, Math.min(1.4, pitch + nextPitch));
      yaw += nextYaw;
      syncRotation();
    },
    setSprayOffset(nextPitch, nextYaw) {
      sprayPitch = nextPitch;
      sprayYaw = nextYaw;
      syncRotation();
    },
    setRecoilOffset(nextPitch, nextYaw) {
      recoilPitch = nextPitch;
      recoilYaw = nextYaw;
      syncRotation();
    },
    setEnabled(value) {
      enabled = value;
      if (!value) {
        clearInput();
        // An explicit pause must not be treated as a new browser unlock.
        input.resetLockState();
        if (document.pointerLockElement === canvas) document.exitPointerLock();
      }
    },
    capturePointer: input.capturePointer,
    setSensitivity(value) { sensitivity = normalizeSensitivity(value); },
    update(delta) {
      if (!enabled) { sprinting = false; return 0; }
      fireControl.update(delta);
      if (chargeState) chargeState.seconds = Math.min(SMOKE_CHARGE_SECONDS, chargeState.seconds + Math.max(0, Math.min(delta, 0.1)));
      if (input.consumeJumpPressed()) jumpQueued = true;
      input.consumeLookDelta();
      const keys = input.snapshot.keys;
      sprinting = physics.state.grounded && (keys.has("ShiftLeft") || keys.has("ShiftRight")) &&
        (keys.has("KeyW") || keys.has("KeyA") || keys.has("KeyS") || keys.has("KeyD") ||
          keys.has("ArrowUp") || keys.has("ArrowDown") || keys.has("ArrowLeft") || keys.has("ArrowRight"));
      const startX = physics.state.x;
      const startZ = physics.state.z;
      accumulator += Math.max(0, Math.min(delta, 0.1));
      while (accumulator >= STEP) {
        physics.step(STEP, {
          forward: Number(keys.has("KeyW") || keys.has("ArrowUp")) - Number(keys.has("KeyS") || keys.has("ArrowDown")),
          side: Number(keys.has("KeyD") || keys.has("ArrowRight")) - Number(keys.has("KeyA") || keys.has("ArrowLeft")),
          yaw,
          jump: jumpQueued,
          sprint: keys.has("ShiftLeft") || keys.has("ShiftRight")
        });
        jumpQueued = false;
        accumulator -= STEP;
      }
      syncCamera();
      return Math.hypot(physics.state.x - startX, physics.state.z - startZ);
    },
    dispose() {
      enabled = false;
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      input.dispose();
    }
  };
}
