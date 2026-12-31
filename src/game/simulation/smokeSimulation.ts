import * as THREE from "three";
import { createCollisionWorld } from "./collisionWorld.ts";
import type { MapLayout } from "./collisionWorld.ts";

export type SmokeSettings = {
  radius: number;
  heightRatio: number;
  fuse: number;
  maxFuse: number;
  lifetime: number;
  grow: number;
  fade: number;
  maxClouds: number;
  maxThrows: number;
  bodyRadius: number;
  gravity: number;
  shortSpeed: number;
  longSpeed: number;
  chargeBonus: number;
};

export const SMOKE: SmokeSettings = Object.freeze({
  radius: 4.2,
  heightRatio: 0.50,
  fuse: 1.35,
  maxFuse: 4,
  lifetime: 30,
  grow: 1.0,
  fade: 3,
  maxClouds: 4,
  maxThrows: 8,
  bodyRadius: 0.10,
  gravity: 12,
  shortSpeed: 7.2,
  longSpeed: 13.5,
  chargeBonus: 9
});

export type CloudSize = {
  radius: number;
  strength: number;
};

export function cloudSize(age: number): CloudSize {
  const growth = THREE.MathUtils.smoothstep(age, 0, SMOKE.grow);
  const fade = 1 - THREE.MathUtils.smoothstep(age, SMOKE.lifetime - SMOKE.fade, SMOKE.lifetime);
  return { radius: SMOKE.radius * Math.max(0.01, growth), strength: growth * fade };
}

// Segment intersection with the same ellipsoid used by the visual volume.
export function cloudSegmentLength(a: THREE.Vector3, b: THREE.Vector3, base: THREE.Vector3, radius: number): number {
  if (radius <= 0) return 0;
  const ry = radius * SMOKE.heightRatio;
  const ax = (a.x - base.x) / radius;
  const ay = (a.y - base.y - ry) / ry;
  const az = (a.z - base.z) / radius;
  const dx = (b.x - a.x) / radius;
  const dy = (b.y - a.y) / ry;
  const dz = (b.z - a.z) / radius;
  const aa = dx * dx + dy * dy + dz * dz;
  if (aa < 1e-12) return 0;
  const bb = ax * dx + ay * dy + az * dz;
  const cc = ax * ax + ay * ay + az * az - 1;
  const discriminant = bb * bb - aa * cc;
  if (discriminant <= 0) return 0;
  const root = Math.sqrt(discriminant);
  const enter = Math.max(0, (-bb - root) / aa);
  const exit = Math.min(1, (-bb + root) / aa);
  return Math.max(0, exit - enter) * Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
}

export type SmokeBody = {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  rotation: THREE.Euler;
  age: number;
  grounded: boolean;
  bounce: number;
};

export type SmokeCloud = {
  base: THREE.Vector3;
  age: number;
};

export type SmokeSimulation = {
  throws: SmokeBody[];
  clouds: SmokeCloud[];
  throw: (origin: THREE.Vector3, direction: THREE.Vector3, long?: boolean, power?: number) => void;
  update: (delta: number) => void;
  obscures: (a: THREE.Vector3, b: THREE.Vector3) => boolean;
  clear: () => void;
};

export function createSmokeSimulation(layout: MapLayout): SmokeSimulation {
  const world = createCollisionWorld(layout);
  const throws: SmokeBody[] = [];
  const clouds: SmokeCloud[] = [];
  const r = SMOKE.bodyRadius;
  function occupied(p: THREE.Vector3): boolean { return !world.canOccupy(p.x, p.y - r, p.z, r, r * 2); }

  function stepBody(body: SmokeBody, dt: number) {
    const p = body.position, v = body.velocity;
    v.y -= SMOKE.gravity * dt;
    body.grounded = false;
    // Small fixed substeps keep the prop from tunneling through thin walls.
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
    throws, clouds,
    throw(origin, direction, long = false, power = 0) {
      if (throws.length >= SMOKE.maxThrows) throws.shift();
      // Holding the button charges the throw: power 0..1 adds speed, a bit
      // more lift, and livelier bounces on top of the base throw.
      const charge = THREE.MathUtils.clamp(power, 0, 1);
      const speed = (long ? SMOKE.longSpeed : SMOKE.shortSpeed) + charge * SMOKE.chargeBonus;
      const velocity = new THREE.Vector3().copy(direction).normalize().multiplyScalar(speed);
      // A slight lift also makes a level throw follow a visible arc.
      velocity.y += 1.1 + charge * 0.9;
      throws.push({
        position: new THREE.Vector3().copy(origin), velocity,
        rotation: new THREE.Euler(0, 0, 0), age: 0, grounded: false, bounce: 1 + charge * 0.6
      });
    },
    update(delta) {
      let remaining = Math.max(0, Math.min(delta, 0.1));
      while (remaining > 1e-8) {
        const dt = Math.min(remaining, 1 / 120);
        for (let i = clouds.length - 1; i >= 0; i--) {
          clouds[i].age += dt;
          if (clouds[i].age >= SMOKE.lifetime) clouds.splice(i, 1);
        }
        for (let i = throws.length - 1; i >= 0; i--) {
          const body = throws[i];
          body.age += dt;
          stepBody(body, dt);
          if ((body.age >= SMOKE.fuse && body.grounded) || body.age >= SMOKE.maxFuse) {
            const base = body.position.clone();
            base.y = Math.max(0, base.y - r);
            if (clouds.length >= SMOKE.maxClouds) clouds.shift();
            clouds.push({ base, age: 0 });
            throws.splice(i, 1);
          }
        }
        remaining -= dt;
      }
    },
    obscures(a, b) {
      let opticalDepth = 0;
      for (const cloud of clouds) {
        const { radius, strength } = cloudSize(cloud.age);
        opticalDepth += cloudSegmentLength(a, b, cloud.base, radius) * strength;
      }
      return opticalDepth >= 1.6;
    },
    clear() { throws.length = clouds.length = 0; }
  };
}
