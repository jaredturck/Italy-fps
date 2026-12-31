import type { WeaponId } from "./weaponState.ts";

// Frame-rate-independent mouse repeat for the game's primary action.
export const RIFLE_SHOT_INTERVAL = 0.105;

export type FireShot = {
  weapon: WeaponId;
};

export type FireControl = {
  press: (getCurrentShot: () => FireShot | undefined) => void;
  release: () => void;
  update: (delta: number) => void;
  held: boolean;
};

// The rifle and the AUG are fully automatic; the AWP fires once per press.
const AUTOMATIC: ReadonlySet<WeaponId> = new Set(["rifle", "aug"]);

export function createFireControl(onFire?: (shot: FireShot) => boolean | void): FireControl {
  let time = 0;
  let nextRifleShot = 0;
  let held = false;
  let repeating = false;
  let getShot: (() => FireShot | undefined) | undefined;

  function shoot(): boolean {
    const shot = getShot?.();
    if (!shot) return false;
    return onFire?.(shot) !== false;
  }

  return {
    press(getCurrentShot) {
      if (held) return;
      held = true;
      getShot = getCurrentShot;
      const shot = getShot();
      if (!shot || !AUTOMATIC.has(shot.weapon)) {
        if (shot) onFire?.(shot);
        return;
      }
      repeating = true;
      if (time + 1e-9 >= nextRifleShot) {
        if (!shoot()) repeating = false;
        nextRifleShot = time + RIFLE_SHOT_INTERVAL;
      }
    },
    release() {
      held = repeating = false;
      getShot = undefined;
    },
    update(delta) {
      const end = time + Math.max(0, Math.min(delta, 0.1));
      if (held && repeating) {
        while (nextRifleShot <= end + 1e-9) {
          const shot = getShot?.();
          if (!shot || !AUTOMATIC.has(shot.weapon)) { repeating = false; break; }
          if (!shoot()) { repeating = false; break; }
          nextRifleShot += RIFLE_SHOT_INTERVAL;
        }
      }
      time = end;
    },
    get held() { return held; }
  };
}
