// All coordinates use Three.js axes. Y is height, X/Z describe the map.
const EPSILON = 0.0001;

export type Polygon = [number, number][];

export type LayoutSolid = {
  polygon: Polygon;
  height: number;
  bottom?: number;
};

export type LayoutCircle = {
  x: number;
  z: number;
  radius: number;
  height: number;
  bottom?: number;
};

export type MapLayout = {
  ground: Polygon;
  solids: LayoutSolid[];
  circles: LayoutCircle[];
  spawn: { x: number; y?: number; z: number };
};

type PolygonCollider = {
  polygon: Polygon;
  height: number;
  bottom: number;
};

type CircleCollider = {
  x: number;
  z: number;
  radius: number;
  height: number;
  bottom: number;
};

type Collider = PolygonCollider | CircleCollider;

export type VerticalResolution = {
  y: number;
  grounded: boolean;
  hitCeiling: boolean;
};

export type CollisionWorld = {
  spawn: MapLayout["spawn"];
  canOccupy: (x: number, y: number, z: number, radius: number, height: number) => boolean;
  resolveVertical: (x: number, z: number, fromY: number, toY: number, radius: number, height: number) => VerticalResolution;
};

function inside(x: number, z: number, polygon: Polygon): boolean {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, zi] = polygon[i];
    const [xj, zj] = polygon[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) result = !result;
  }
  return result;
}

function edgeDistance(x: number, z: number, polygon: Polygon): number {
  let closest = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const [ax, az] = polygon[i];
    const [bx, bz] = polygon[(i + 1) % polygon.length];
    const dx = bx - ax;
    const dz = bz - az;
    const lengthSquared = dx * dx + dz * dz;
    const t = lengthSquared ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lengthSquared)) : 0;
    closest = Math.min(closest, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return closest;
}

function overlapsFootprint(x: number, z: number, radius: number, collider: Collider): boolean {
  if ("polygon" in collider) {
    return inside(x, z, collider.polygon) || edgeDistance(x, z, collider.polygon) < radius;
  }
  return Math.hypot(x - collider.x, z - collider.z) < radius + collider.radius;
}

export function createCollisionWorld(layout: MapLayout): CollisionWorld {
  const colliders: Collider[] = [
    ...layout.solids.map((solid) => ({ ...solid, bottom: solid.bottom ?? 0 })),
    ...layout.circles.map((circle) => ({ ...circle, bottom: circle.bottom ?? 0 }))
  ];

  return {
    spawn: layout.spawn,
    canOccupy(x, y, z, radius, height) {
      if (!inside(x, z, layout.ground) || edgeDistance(x, z, layout.ground) < radius) return false;
      return !colliders.some((c) =>
        y < c.height - EPSILON && y + height > c.bottom + EPSILON && overlapsFootprint(x, z, radius, c));
    },
    resolveVertical(x, z, fromY, toY, radius, height) {
      let y = toY;
      let grounded = false;
      let hitCeiling = false;
      if (toY <= fromY) {
        if (toY <= 0 && fromY >= -EPSILON) {
          y = 0;
          grounded = true;
        }
        for (const c of colliders) {
          if (fromY >= c.height - EPSILON && y <= c.height && overlapsFootprint(x, z, radius, c)) {
            y = c.height;
            grounded = true;
          }
        }
      } else {
        for (const c of colliders) {
          const ceiling = c.bottom - height;
          if (fromY <= ceiling + EPSILON && y >= ceiling && overlapsFootprint(x, z, radius, c)) {
            y = ceiling;
            hitCeiling = true;
          }
        }
      }
      return { y, grounded, hitCeiling };
    }
  };
}
