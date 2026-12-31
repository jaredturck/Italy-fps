import * as THREE from "three";
import { createCollisionWorld } from "./collisionWorld.ts";
import type { MapLayout } from "./collisionWorld.ts";
import { SMOKE, bounceImpact, throwVelocity } from "./smokeSimulation.ts";

// A flashbang is thrown exactly like a smoke — same speeds, charge and
// bounce — but instead of blooming into a cloud it pops on a short fuse
// and blinds whoever is looking at it.
export const FLASH_FUSE = 1.4;
export const FLASH_MAX_BLIND = 5;
export const FLASH_RANGE = 30;
export const FLASH_FULL_DISTANCE = 12;
export const FLASH_MAX_THROWS = 4;
// Anything weaker than this is a blink, not a blind.
export const FLASH_MIN_DURATION = 0.25;

type Vec = { x: number; y: number; z: number };

// How long an observer is blinded by a pop at `point`. Looking straight
// at it up close gives the full FLASH_MAX_BLIND; the effect falls away
// with the viewing angle (nothing at all from side-on or behind) and
// with distance beyond FLASH_FULL_DISTANCE. Line of sight is the
// caller's problem — walls and smoke are checked there.
export function blindDuration(eye: Vec, direction: Vec, point: Vec): number {
  const dx = point.x - eye.x;
  const dy = point.y - eye.y;
  const dz = point.z - eye.z;
  const distance = Math.hypot(dx, dy, dz);
  if (distance > FLASH_RANGE || distance < 1e-6) return 0;
  const dirLength = Math.hypot(direction.x, direction.y, direction.z);
  if (dirLength < 1e-6) return 0;
  const cos = (dx * direction.x + dy * direction.y + dz * direction.z) / (distance * dirLength);
  const facing = Math.pow(Math.max(0, cos), 1.5);
  const distanceScale = distance <= FLASH_FULL_DISTANCE ? 1 : Math.max(0, 1 - (distance - FLASH_FULL_DISTANCE) / (FLASH_RANGE - FLASH_FULL_DISTANCE));
  const duration = FLASH_MAX_BLIND * facing * distanceScale;
  return duration < FLASH_MIN_DURATION ? 0 : duration;
}

export type FlashBody = {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  rotation: THREE.Euler;
  age: number;
  grounded: boolean;
  bounce: number;
};

export type FlashSimulation = {
  throws: FlashBody[];
  throw: (origin: THREE.Vector3, direction: THREE.Vector3, long?: boolean, power?: number, sprint?: boolean) => void;
  // Advances the world and returns the points where flashbangs popped.
  update: (delta: number) => THREE.Vector3[];
  clear: () => void;
};

export type FlashSimulationOptions = {
  onBounce?: (point: THREE.Vector3, impact: number) => void;
};

export function createFlashSimulation(layout: MapLayout, options: FlashSimulationOptions = {}): FlashSimulation {
  const world = createCollisionWorld(layout);
  const throws: FlashBody[] = [];
  const r = SMOKE.bodyRadius;
  function occupied(p: THREE.Vector3): boolean { return !world.canOccupy(p.x, p.y - r, p.z, r, r * 2); }

  // The same small-body physics the smoke grenade flies with.
  function stepBody(body: FlashBody, dt: number) {
    const p = body.position, v = body.velocity;
    v.y -= SMOKE.gravity * dt;
    body.grounded = false;
    for (const axis of ["x", "z"] as const) {
      const old = p[axis];
      p[axis] += v[axis] * dt;
      if (occupied(p)) {
        p[axis] = old;
        v[axis] *= -0.38 * body.bounce;
        v.y *= 0.9;
      }
    }
    const oldY = p.y;
    const nextY = oldY + v.y * dt;
    const vertical = world.resolveVertical(p.x, p.z, oldY - r, nextY - r, r, r * 2);
    p.y = vertical.y + r;
    if (vertical.grounded || vertical.hitCeiling || occupied(p)) {
      if (!vertical.grounded && !vertical.hitCeiling) p.y = oldY;
      if (vertical.grounded || (v.y < 0 && !occupied(p))) {
        body.grounded = true;
        v.y = Math.abs(v.y) > 1.2 ? Math.abs(v.y) * 0.32 * body.bounce : 0;
        const friction = Math.exp(-3.2 * dt);
        v.x *= friction;
        v.z *= friction;
      } else v.y *= -0.35 * body.bounce;
    }
    const spin = Math.hypot(v.x, v.z) / r;
    body.rotation.x += spin * dt * 0.7;
    body.rotation.z += spin * dt * 0.3;
  }

  return {
    throws,
    throw(origin, direction, long = false, power = 0, sprint = false) {
      if (throws.length >= FLASH_MAX_THROWS) throws.shift();
      const { velocity, bounce } = throwVelocity(direction, long, power, sprint);
      throws.push({
        position: new THREE.Vector3().copy(origin), velocity,
        rotation: new THREE.Euler(0, 0, 0), age: 0, grounded: false, bounce
      });
    },
    update(delta) {
      const pops: THREE.Vector3[] = [];
      let remaining = Math.max(0, Math.min(delta, 0.1));
      while (remaining > 1e-8) {
        const dt = Math.min(remaining, 1 / 120);
        for (let i = throws.length - 1; i >= 0; i--) {
          const body = throws[i];
          body.age += dt;
          const before = { x: body.velocity.x, y: body.velocity.y, z: body.velocity.z };
          stepBody(body, dt);
          const impact = bounceImpact(before, body.velocity, body.grounded);
          if (impact > 0) options.onBounce?.(body.position, impact);
          if (body.age >= FLASH_FUSE) {
            pops.push(body.position.clone());
            throws.splice(i, 1);
          }
        }
        remaining -= dt;
      }
      return pops;
    },
    clear() { throws.length = 0; }
  };
}
