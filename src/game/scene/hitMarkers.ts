import * as THREE from "three";

export type HitMarkerKind = "hit" | "kill" | "miss";

export type HitMarkers = {
  spawn: (point: THREE.Vector3, kind: HitMarkerKind) => void;
  update: (dt: number, cameraPosition: THREE.Vector3) => void;
  dispose: () => void;
};

const KIND_STYLES: Record<HitMarkerKind, { color: string; opacity: number }> = {
  hit: { color: "#ffffff", opacity: 1 },
  kill: { color: "#ff4d4d", opacity: 1 },
  miss: { color: "#bdbdbd", opacity: 0.3 }
};

const MAX_MARKERS = 16;
const LIFETIME_SECONDS = 0.35;

type Marker = {
  group: THREE.Group;
  material: THREE.MeshBasicMaterial;
  age: number;
  active: boolean;
  baseOpacity: number;
};

// A brief cross drawn in the world at the exact point a bullet landed: four
// diagonal ticks with an empty centre — white for a hit on an NPC, red for the
// killing shot, faint grey where a miss struck a surface — fading out in
// about a third of a second.
export function createHitMarkers(scene: THREE.Scene): HitMarkers {
  const tickGeometry = new THREE.BoxGeometry(0.36, 0.1, 0.02);
  const markers: Marker[] = [];
  let cursor = 0;
  for (let i = 0; i < MAX_MARKERS; i++) {
    const material = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, depthWrite: false, toneMapped: false });
    const group = new THREE.Group();
    for (const [x, y, rotation] of [[0.3, 0.3, Math.PI / 4], [-0.3, 0.3, -Math.PI / 4], [0.3, -0.3, -Math.PI / 4], [-0.3, -0.3, Math.PI / 4]] as const) {
      const tick = new THREE.Mesh(tickGeometry, material);
      tick.position.set(x, y, 0);
      tick.rotation.z = rotation;
      group.add(tick);
    }
    group.visible = false;
    scene.add(group);
    markers.push({ group, material, age: 0, active: false, baseOpacity: 1 });
  }
  return {
    spawn(point, kind) {
      const marker = markers[cursor];
      cursor = (cursor + 1) % markers.length;
      const style = KIND_STYLES[kind];
      marker.group.position.copy(point);
      marker.material.color.set(style.color);
      marker.baseOpacity = style.opacity;
      marker.material.opacity = style.opacity;
      marker.age = 0;
      marker.active = true;
      marker.group.visible = true;
    },
    update(dt, cameraPosition) {
      for (const marker of markers) {
        if (!marker.active) continue;
        marker.age += dt;
        if (marker.age >= LIFETIME_SECONDS) {
          marker.active = false;
          marker.group.visible = false;
          continue;
        }
        // Scale grows in direct proportion to distance, so the cross always
        // covers the same amount of the screen wherever the bullet landed.
        const distance = cameraPosition.distanceTo(marker.group.position);
        const pop = marker.age < 0.06 ? 0.75 + marker.age / 0.06 * 0.25 : 1;
        marker.group.scale.setScalar(distance * 0.03375 * pop);
        const fadeStart = LIFETIME_SECONDS * 0.55;
        const fade = marker.age < fadeStart ? 1 : 1 - (marker.age - fadeStart) / (LIFETIME_SECONDS - fadeStart);
        marker.material.opacity = marker.baseOpacity * fade;
        marker.group.lookAt(cameraPosition);
      }
    },
    dispose() {
      for (const marker of markers) {
        scene.remove(marker.group);
        marker.material.dispose();
      }
      markers.length = 0;
      tickGeometry.dispose();
    }
  };
}
