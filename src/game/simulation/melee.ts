// Melee: the knife lives in slot 3. A left click is a light underarm
// stab; a right click is a heavy two-handed overarm stab. The heavy stab
// is an instant kill when it lands in an enemy's back. Both only connect
// up close and roughly where the player is looking.
export type MeleeKind = "light" | "heavy";

export const MELEE_RANGE = 1.9;
export const MELEE_DAMAGE: Readonly<Record<MeleeKind, number>> = Object.freeze({ light: 25, heavy: 65 });
export const MELEE_COOLDOWN: Readonly<Record<MeleeKind, number>> = Object.freeze({ light: 0.4, heavy: 0.8 });

// Half-angle of the swing arc, about 40 degrees either side of the view
// direction, so a swing connects without pixel-perfect aim.
export const MELEE_COS = Math.cos(40 * Math.PI / 180);

type Vec = { x: number; y: number; z: number };

export function inMeleeArc(eye: Vec, forward: Vec, target: Vec, range: number = MELEE_RANGE): boolean {
  const dx = target.x - eye.x;
  const dy = target.y - eye.y;
  const dz = target.z - eye.z;
  const distance = Math.hypot(dx, dy, dz);
  if (distance > range || distance < 1e-6) return false;
  const dot = (dx * forward.x + dy * forward.y + dz * forward.z) / distance;
  return dot >= MELEE_COS;
}

// True when the attacker stands in the target's rear half — the target
// is facing away, so a heavy stab there is a backstab.
export function behindTarget(attacker: Vec, target: Vec, facing: Vec): boolean {
  const dx = attacker.x - target.x;
  const dz = attacker.z - target.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 1e-6) return false;
  return (dx * facing.x + dz * facing.z) / distance <= 0;
}
