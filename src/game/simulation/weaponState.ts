export type WeaponId = "rifle" | "awp" | "aug";

// The loadout is two carried weapons: the AK-47 is always the primary,
// and the secondary slot holds either the AWP or the AUG — never both.
// The inventory menu swaps which one the secondary slot holds.
export type SecondaryWeapon = "awp" | "aug";

export type WeaponChange = {
  weapon: WeaponId;
  scopeLevel: number;
  aiming: boolean;
  secondary: SecondaryWeapon;
};

export type WeaponState = {
  weapon: WeaponId;
  scopeLevel: number;
  aiming: boolean;
  zoom: number;
  secondary: SecondaryWeapon;
  secondaryDown: () => void;
  secondaryUp: () => void;
  clearHeld: () => void;
  resetAim: () => void;
  switchWeapon: () => void;
  selectWeapon: (weapon: WeaponId) => void;
  setSecondary: (weapon: SecondaryWeapon) => void;
};

export const SCOPE_ZOOMS = Object.freeze([1, 2.5, 10]);
export const BASE_FOV = 65;

// Magnification is measured in the camera's vertical field of view.
export function scopeFov(zoom: number, baseFov: number = BASE_FOV): number {
  return 2 * Math.atan(Math.tan(baseFov * Math.PI / 360) / zoom) * 180 / Math.PI;
}

export function createWeaponState(onChange?: (change: WeaponChange) => void): WeaponState {
  let weapon: WeaponId = "rifle";
  let secondary: SecondaryWeapon = "awp";
  let scopeLevel = 0;
  let aimHeld = false;
  function notify() { onChange?.({ weapon, scopeLevel, aiming: weapon !== "awp" && aimHeld, secondary }); }
  return {
    get weapon() { return weapon; },
    get scopeLevel() { return scopeLevel; },
    // The rifle aims down its sights and the AUG through its fixed 1x scope;
    // both are a held aim. The AWP instead toggles through its zoom levels.
    get aiming() { return weapon !== "awp" && aimHeld; },
    get zoom() { return weapon === "awp" ? SCOPE_ZOOMS[scopeLevel] : 1; },
    get secondary() { return secondary; },
    secondaryDown() {
      if (weapon === "awp") {
        scopeLevel = (scopeLevel + 1) % SCOPE_ZOOMS.length;
        notify();
      } else if (!aimHeld) {
        aimHeld = true;
        notify();
      }
    },
    secondaryUp() {
      if (!aimHeld) return;
      aimHeld = false;
      notify();
    },
    clearHeld() {
      if (!aimHeld) return;
      aimHeld = false;
      notify();
    },
    resetAim() {
      const changed = scopeLevel !== 0 || aimHeld;
      scopeLevel = 0;
      aimHeld = false;
      if (changed) notify();
    },
    switchWeapon() {
      // Q swaps between the two carried weapons: primary and secondary.
      weapon = weapon === "rifle" ? secondary : "rifle";
      scopeLevel = 0;
      aimHeld = false;
      notify();
    },
    selectWeapon(next: WeaponId) {
      if (next === weapon) return;
      // Only the two carried weapons can be selected; the secondary that
      // is not in the loadout is not held and cannot be drawn.
      if (next !== "rifle" && next !== secondary) return;
      weapon = next;
      scopeLevel = 0;
      aimHeld = false;
      notify();
    },
    setSecondary(next: SecondaryWeapon) {
      if (next === secondary) return;
      const heldSecondary = weapon === secondary;
      secondary = next;
      // Swapping the secondary while it is in hand swaps the held gun too.
      if (heldSecondary) {
        weapon = next;
        scopeLevel = 0;
        aimHeld = false;
      }
      notify();
    }
  };
}
