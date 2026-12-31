import * as THREE from "three";
import layoutData from "../data/map-layout.json" with { type: "json" };
import { createCollisionWorld } from "../simulation/collisionWorld.ts";
import type { MapLayout } from "../simulation/collisionWorld.ts";
import { createPlayerPhysics, PLAYER } from "../simulation/playerPhysics.ts";
import type { PlayerState } from "../simulation/playerPhysics.ts";
import { createWeaponState } from "../simulation/weaponState.ts";
import type { SecondaryWeapon, WeaponId } from "../simulation/weaponState.ts";
import { DEFAULT_SENSITIVITY, normalizeSensitivity } from "../../general/settings.ts";
import { createFireControl } from "../simulation/fireControl.ts";
import type { FireShot } from "../simulation/fireControl.ts";
import { MELEE_COOLDOWN } from "../simulation/melee.ts";
import type { MeleeKind } from "../simulation/melee.ts";
import { createInputListeners } from "./inputListeners.ts";

const STEP = 1 / 120;
// Holding a mouse button with smoke equipped charges the throw; a full
// charge takes this long, and the throw fires on release.
const SMOKE_CHARGE_SECONDS = 1.25;

const layout = layoutData as MapLayout;

export type PlayerWeapon = WeaponId | "smoke" | "knife" | "flash";

export type PlayerWeaponChange = {
  weapon: PlayerWeapon;
  scopeLevel: number;
  aiming: boolean;
  secondary: SecondaryWeapon;
};

export type PlayerShot = FireShot & {
  aimed: boolean;
};

export type PlayerControllerEvents = {
  onPause?: () => void;
  onInventory?: () => void;
  onWeaponChange?: (change: PlayerWeaponChange) => void;
  onFire?: (shot: PlayerShot) => boolean | void;
  onMelee?: (kind: MeleeKind) => void;
  onReload?: () => void;
  canAim?: () => boolean;
  onThrowSmoke?: (long: boolean, power: number, sprint: boolean) => void;
  onThrowFlash?: (long: boolean, power: number, sprint: boolean) => void;
  onChargeStart?: (item: "smoke" | "flash") => void;
  onClearDecals?: () => void;
};

export type PlayerController = {
  state: PlayerState;
  aiming: boolean;
  sprinting: boolean;
  moving: boolean;
  smokeCharge: number;
  throwState: { long: boolean; power: number; sprint: boolean } | null;
  weapon: PlayerWeapon;
  scopeLevel: number;
  zoom: number;
  resetAim: () => void;
  setSecondary: (weapon: SecondaryWeapon) => void;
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
  const { onPause, onInventory, onWeaponChange, onFire, onMelee, onReload, canAim = () => true, onThrowSmoke, onThrowFlash, onChargeStart, onClearDecals } = events;
  const physics = createPlayerPhysics(createCollisionWorld(layout));
  // Q is a last-weapon toggle: it swaps between the two most recently
  // held weapons, whatever they are — guns, knife, smoke or flashbang.
  // Every weapon change flows through emitWeaponChange, which keeps the
  // pair current. The pair starts as the two carried guns.
  let currentWeapon: PlayerWeapon = "rifle";
  let lastWeapon: PlayerWeapon = "awp";
  function emitWeaponChange(change: PlayerWeaponChange) {
    if (change.weapon !== currentWeapon) {
      lastWeapon = currentWeapon;
      currentWeapon = change.weapon;
    }
    onWeaponChange?.(change);
  }
  const weapons = createWeaponState(emitWeaponChange);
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
  let knifeEquipped = false;
  let flashEquipped = false;
  let meleeHeld: MeleeKind | null = null;
  let meleeTimer = 0;
  let sprinting = false;
  let moving = false;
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
    meleeHeld = null;
    fireControl.release();
    weapons.clearHeld();
  }

  function swing(kind: MeleeKind) {
    if (meleeTimer > 0) return;
    meleeTimer = MELEE_COOLDOWN[kind];
    onMelee?.(kind);
  }

  // Smoke and flashbangs share the charged-throw input; whichever is in
  // hand is the one that leaves it.
  function releaseThrow() {
    if (!chargeState) return;
    const { long } = chargeState;
    const power = Math.min(1, chargeState.seconds / SMOKE_CHARGE_SECONDS);
    chargeState = null;
    if (flashEquipped) {
      onThrowFlash?.(long, power, sprinting);
      // The flash is a one-shot opener: once it leaves the hand, the gun
      // that was underneath comes straight back up so the player can
      // shoot into the blind.
      flashEquipped = false;
      emitWeaponChange({ weapon: weapons.weapon, scopeLevel: 0, aiming: weapons.aiming, secondary: weapons.secondary });
    } else onThrowSmoke?.(long, power, sprinting);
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
    onInventory: () => onInventory?.(),
    onSwitchWeapon() {
      fireControl.release();
      chargeState = null;
      meleeHeld = null;
      const target = lastWeapon;
      const targetIsGun = target === "rifle" || target === "awp" || target === "aug";
      // No distinct last weapon, or it names a gun that is no longer
      // carried: fall back to the plain primary/secondary toggle.
      if (target === currentWeapon || (targetIsGun && target !== "rifle" && target !== weapons.secondary)) {
        smokeEquipped = false;
        knifeEquipped = false;
        flashEquipped = false;
        weapons.switchWeapon();
        return;
      }
      if (target === "smoke" || target === "knife" || target === "flash") {
        weapons.resetAim();
        smokeEquipped = target === "smoke";
        knifeEquipped = target === "knife";
        flashEquipped = target === "flash";
        emitWeaponChange({ weapon: target, scopeLevel: 0, aiming: false, secondary: weapons.secondary });
        return;
      }
      const wasEquipment = smokeEquipped || knifeEquipped || flashEquipped;
      const before = weapons.weapon;
      smokeEquipped = false;
      knifeEquipped = false;
      flashEquipped = false;
      weapons.selectWeapon(target);
      if (wasEquipment && before === target) emitWeaponChange({ weapon: target, scopeLevel: 0, aiming: weapons.aiming, secondary: weapons.secondary });
    },
    onToggleSmoke() {
      fireControl.release();
      chargeState = null;
      weapons.resetAim();
      knifeEquipped = false;
      meleeHeld = null;
      // G is the utility key: it cycles between the two throwables and
      // never lands on a gun. From anywhere else it draws the smoke
      // first, then alternates smoke and flashbang.
      const next = smokeEquipped ? "flash" : "smoke";
      smokeEquipped = next === "smoke";
      flashEquipped = next === "flash";
      emitWeaponChange({ weapon: next, scopeLevel: 0, aiming: false, secondary: weapons.secondary });
    },
    onSelectWeapon(slot) {
      fireControl.release();
      chargeState = null;
      if (slot === "smoke") {
        if (smokeEquipped) return;
        weapons.resetAim();
        smokeEquipped = true;
        flashEquipped = false;
        emitWeaponChange({ weapon: "smoke", scopeLevel: 0, aiming: false, secondary: weapons.secondary });
        return;
      }
      if (slot === "flash") {
        if (flashEquipped) return;
        weapons.resetAim();
        smokeEquipped = false;
        knifeEquipped = false;
        meleeHeld = null;
        flashEquipped = true;
        emitWeaponChange({ weapon: "flash", scopeLevel: 0, aiming: false, secondary: weapons.secondary });
        return;
      }
      if (slot === "knife") {
        if (knifeEquipped) return;
        weapons.resetAim();
        smokeEquipped = false;
        flashEquipped = false;
        knifeEquipped = true;
        emitWeaponChange({ weapon: "knife", scopeLevel: 0, aiming: false, secondary: weapons.secondary });
        return;
      }
      // Key 2 draws whatever the secondary slot currently holds.
      const target = slot === "secondary" ? weapons.secondary : slot;
      const wasSmoke = smokeEquipped;
      const wasKnife = knifeEquipped;
      const wasFlash = flashEquipped;
      const before = weapons.weapon;
      smokeEquipped = false;
      knifeEquipped = false;
      flashEquipped = false;
      meleeHeld = null;
      weapons.selectWeapon(target);
      // Leaving a throwable or the knife for the gun already underneath
      // changes nothing in the weapon state, so report it from here.
      if ((wasSmoke || wasKnife || wasFlash) && before === target) emitWeaponChange({ weapon: target, scopeLevel: 0, aiming: weapons.aiming, secondary: weapons.secondary });
    },
    onReload() {
      if (!smokeEquipped && !knifeEquipped && !flashEquipped) onReload?.();
    },
    onClearDecals() {
      onClearDecals?.();
    },
    onPrimaryDown() {
      if (knifeEquipped) {
        meleeHeld = "light";
        swing("light");
      } else if (smokeEquipped || flashEquipped) {
        if (!chargeState) {
          chargeState = { long: false, seconds: 0 };
          onChargeStart?.(flashEquipped ? "flash" : "smoke");
        }
      } else fireControl.press(currentShot);
    },
    onPrimaryUp() {
      if (meleeHeld === "light") meleeHeld = null;
      if (chargeState && !chargeState.long) releaseThrow();
      fireControl.release();
    },
    onSecondaryDown() {
      if (knifeEquipped) {
        meleeHeld = "heavy";
        swing("heavy");
        return;
      }
      if (smokeEquipped || flashEquipped) {
        if (input.isActive() && !chargeState) {
          chargeState = { long: true, seconds: 0 };
          onChargeStart?.(flashEquipped ? "flash" : "smoke");
        }
        return;
      }
      if (!canAim()) return;
      canvas.focus({ preventScroll: true });
      weapons.secondaryDown();
    },
    onSecondaryUp() {
      if (meleeHeld === "heavy") meleeHeld = null;
      if (chargeState?.long) releaseThrow();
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
    get moving() { return moving; },
    get smokeCharge() { return chargeState ? Math.min(1, chargeState.seconds / SMOKE_CHARGE_SECONDS) : 0; },
    get throwState() { return chargeState ? { long: chargeState.long, power: Math.min(1, chargeState.seconds / SMOKE_CHARGE_SECONDS), sprint: sprinting } : null; },
    get weapon() { return smokeEquipped ? "smoke" : flashEquipped ? "flash" : knifeEquipped ? "knife" : weapons.weapon; },
    get scopeLevel() { return weapons.scopeLevel; },
    get zoom() { return weapons.zoom; },
    resetAim() { weapons.resetAim(); },
    setSecondary(next) {
      fireControl.release();
      chargeState = null;
      smokeEquipped = false;
      flashEquipped = false;
      weapons.setSecondary(next);
    },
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
      if (smokeEquipped || knifeEquipped || flashEquipped) {
        smokeEquipped = false;
        knifeEquipped = false;
        flashEquipped = false;
        meleeHeld = null;
        emitWeaponChange({ weapon: weapons.weapon, scopeLevel: 0, aiming: false, secondary: weapons.secondary });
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
      if (!enabled) { sprinting = false; moving = false; return 0; }
      fireControl.update(delta);
      // Holding a mouse button with the knife out keeps swinging at the
      // weapon's own pace; a click is always one immediate swing.
      meleeTimer = Math.max(0, meleeTimer - delta);
      if (meleeHeld && meleeTimer <= 0) swing(meleeHeld);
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
      const distance = Math.hypot(physics.state.x - startX, physics.state.z - startZ);
      // Actually travelling counts as moving; pressing against a wall does
      // not, so a player braced still against one shoots as stationary.
      moving = distance > 0.0005;
      return distance;
    },
    dispose() {
      enabled = false;
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      input.dispose();
    }
  };
}
