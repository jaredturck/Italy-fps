import type { WeaponId } from "./weaponState.ts";

export type HitZone = "head" | "body" | "leg" | "foot";

export const MAX_HEALTH = 100;
export const ZONE_DAMAGE: Readonly<Record<HitZone, number>> = Object.freeze({ head: 75, body: 30, leg: 15, foot: 15 });
export const WEAPON_ZONE_DAMAGE: Readonly<Partial<Record<WeaponId, Readonly<Record<HitZone, number>>>>> = Object.freeze({
  awp: Object.freeze({ head: 100, body: 100, leg: 80, foot: 80 }),
  rifle: Object.freeze({ head: 100, body: 34, leg: 20, foot: 20 }),
  aug: Object.freeze({ head: 100, body: 34, leg: 20, foot: 20 })
});

export function damageForZone(zone: HitZone = "body", weapon?: WeaponId): number {
  const base = Object.hasOwn(ZONE_DAMAGE, zone) ? ZONE_DAMAGE[zone] : ZONE_DAMAGE.body;
  return (weapon ? WEAPON_ZONE_DAMAGE[weapon]?.[zone] : undefined) ?? base;
}

export type Health = {
  value: number;
  alive: boolean;
  apply: (zone?: HitZone, weapon?: WeaponId) => boolean;
  applyDamage: (amount: number) => boolean;
  reset: () => void;
};

export function createHealth(): Health {
  let value = MAX_HEALTH;
  return {
    get value() { return value; },
    get alive() { return value > 0; },
    apply(zone = "body", weapon) {
      if (!value) return false;
      value = Math.max(0, value - damageForZone(zone, weapon));
      return true;
    },
    applyDamage(amount) {
      if (!value || !Number.isFinite(amount) || amount <= 0) return false;
      value = Math.max(0, value - amount);
      return true;
    },
    reset() { value = MAX_HEALTH; }
  };
}
