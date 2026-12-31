import * as THREE from "three";
import { SMOKE } from "../simulation/smokeSimulation.ts";

const MAX_POINTS = 640;
const HALF_WIDTH = 0.03;
// The first stretch of flight sits right on the crosshair and reads as
// a stray straight line, so the ribbon starts a little way out.
const SKIP_DISTANCE = 0.7;
const MAX_BOUNCES = 16;

export type TrajectoryRenderer = {
  show: (points: THREE.Vector3[], bounces: THREE.Vector3[], end: THREE.Vector3, landed: boolean, cameraPosition: THREE.Vector3) => void;
  hide: () => void;
  dispose: () => void;
};

// The aim tracer shown while a throw is being charged: a thick,
// camera-facing ribbon along the predicted path (a plain line is
// locked to one pixel wide in WebGL), a red dot at every bounce, a
// marker where the flight ends, and a ring flat on the ground when it
// lands there.
export function createTrajectoryRenderer(scene: THREE.Scene): TrajectoryRenderer {
  const positions = new Float32Array(MAX_POINTS * 2 * 3);
  const geometry = new THREE.BufferGeometry();
  const attribute = new THREE.BufferAttribute(positions, 3);
  attribute.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", attribute);
  const indices = new Uint32Array((MAX_POINTS - 1) * 6);
  for (let i = 0; i < MAX_POINTS - 1; i++) {
    const a = i * 2, b = i * 6;
    indices[b] = a; indices[b + 1] = a + 1; indices[b + 2] = a + 2;
    indices[b + 3] = a + 1; indices[b + 4] = a + 3; indices[b + 5] = a + 2;
  }
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.setDrawRange(0, 0);
  const ribbon = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0xaee6ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  ribbon.frustumCulled = false;
  ribbon.visible = false;
  const marker = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 })
  );
  marker.visible = false;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.17, 0.23, 32),
    new THREE.MeshBasicMaterial({ color: 0xaee6ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  const bounceGeometry = new THREE.SphereGeometry(0.05, 10, 8);
  const bounceMaterial = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  const bounceDots: THREE.Mesh[] = [];
  for (let i = 0; i < MAX_BOUNCES; i++) {
    const dot = new THREE.Mesh(bounceGeometry, bounceMaterial);
    dot.visible = false;
    bounceDots.push(dot);
  }
  scene.add(ribbon, marker, ring, ...bounceDots);

  const tangent = new THREE.Vector3();
  const view = new THREE.Vector3();
  const side = new THREE.Vector3(1, 0, 0);

  return {
    show(points, bounces, end, landed, cameraPosition) {
      let start = 0;
      while (start < points.length - 1 && points[start].distanceTo(points[0]) < SKIP_DISTANCE) start++;
      const count = Math.min(points.length - start, MAX_POINTS);
      for (let i = 0; i < count; i++) {
        const point = points[start + i];
        const prev = points[Math.max(start, start + i - 1)];
        const next = points[Math.min(points.length - 1, start + i + 1)];
        tangent.subVectors(next, prev);
        view.subVectors(point, cameraPosition);
        const candidate = new THREE.Vector3().crossVectors(view, tangent);
        if (candidate.lengthSq() > 1e-8) side.copy(candidate.normalize());
        const o = i * 6;
        positions[o] = point.x + side.x * HALF_WIDTH;
        positions[o + 1] = point.y + side.y * HALF_WIDTH;
        positions[o + 2] = point.z + side.z * HALF_WIDTH;
        positions[o + 3] = point.x - side.x * HALF_WIDTH;
        positions[o + 4] = point.y - side.y * HALF_WIDTH;
        positions[o + 5] = point.z - side.z * HALF_WIDTH;
      }
      geometry.setDrawRange(0, Math.max(0, (count - 1) * 6));
      attribute.needsUpdate = true;
      ribbon.visible = count > 1;
      marker.position.copy(end);
      marker.visible = true;
      ring.visible = landed;
      if (landed) ring.position.set(end.x, Math.max(0.02, end.y - SMOKE.bodyRadius + 0.02), end.z);
      for (let i = 0; i < bounceDots.length; i++) {
        const dot = bounceDots[i];
        if (i < bounces.length) {
          dot.position.copy(bounces[i]);
          dot.visible = true;
        } else dot.visible = false;
      }
    },
    hide() {
      ribbon.visible = false;
      marker.visible = false;
      ring.visible = false;
      for (const dot of bounceDots) dot.visible = false;
    },
    dispose() {
      scene.remove(ribbon, marker, ring, ...bounceDots);
      geometry.dispose();
      (ribbon.material as THREE.Material).dispose();
      marker.geometry.dispose();
      (marker.material as THREE.Material).dispose();
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
      bounceGeometry.dispose();
      bounceMaterial.dispose();
    }
  };
}
