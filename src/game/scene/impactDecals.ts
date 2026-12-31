import * as THREE from "three";

export type ImpactTarget = {
  object: THREE.Object3D;
  bounds: THREE.Box3;
};

export type WallImpact = {
  point: THREE.Vector3;
  normal: THREE.Vector3;
};

export type ImpactDecals = {
  setMap: (map: THREE.Object3D) => void;
  trace: (camera: THREE.PerspectiveCamera, ndc?: { x: number; y: number }) => THREE.Intersection | null;
  mark: (camera: THREE.PerspectiveCamera, surface?: THREE.Intersection | null) => boolean;
  clear: () => void;
  dispose: () => void;
};

function makeImpactTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  let seed = 147;
  const random = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const halo = ctx.createRadialGradient(64, 64, 3, 64, 64, 32);
  halo.addColorStop(0, "#2b2622");
  halo.addColorStop(0.34, "#5b5046");
  halo.addColorStop(0.65, "#b6a994aa");
  halo.addColorStop(1, "#a99b8500");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 9; i++) {
    const angle = i * Math.PI * 2 / 9 + random() * 0.35;
    const length = 23 + random() * 32;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(angle) * 8, 64 + Math.sin(angle) * 8);
    for (let j = 1; j <= 3; j++) {
      const r = 8 + (length - 8) * j / 3;
      const a = angle + (random() - 0.5) * 0.3;
      ctx.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
    }
    ctx.strokeStyle = "#51483bba";
    ctx.lineWidth = 0.8 + random() * 1.5;
    ctx.stroke();
  }
  ctx.beginPath();
  for (let i = 0; i < 13; i++) {
    const a = i * Math.PI * 2 / 13;
    const r = 9 + random() * 5;
    const x = 64 + Math.cos(a) * r;
    const y = 64 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = "#24211e";
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Targets have cached world bounds because the map is static.
function traceSurface(camera: THREE.PerspectiveCamera, targets: ImpactTarget[], raycaster: THREE.Raycaster, ndc: THREE.Vector2 = new THREE.Vector2(0, 0)): THREE.Intersection | null {
  camera.updateMatrixWorld(true);
  raycaster.setFromCamera(ndc, camera);
  raycaster.far = camera.far;
  const candidates = targets.filter(({ bounds }) => raycaster.ray.intersectsBox(bounds)).map(({ object }) => object);
  return raycaster.intersectObjects(candidates, false)[0] ?? null;
}

function wallImpact(hit: THREE.Intersection | null, direction: THREE.Vector3): WallImpact | null {
  if (!hit?.face) return null;
  const normal = hit.face.normal.clone()
    .applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize();
  if (Math.abs(normal.y) > 0.55) return null;
  if (normal.dot(direction) > 0) normal.negate();
  return { point: hit.point, normal };
}

export function findWallImpact(camera: THREE.PerspectiveCamera, targets: ImpactTarget[], raycaster: THREE.Raycaster = new THREE.Raycaster()): WallImpact | null {
  return wallImpact(traceSurface(camera, targets, raycaster), raycaster.ray.direction);
}

export function createImpactDecals(scene: THREE.Scene): ImpactDecals {
  const texture = makeImpactTexture();
  const geometry = new THREE.PlaneGeometry(1, 1);
  const material = new THREE.MeshBasicMaterial({
    map: texture, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    side: THREE.DoubleSide, toneMapped: false
  });
  const raycaster = new THREE.Raycaster();
  const facing = new THREE.Vector3(0, 0, 1);
  const marks: THREE.Mesh[] = [];
  let targets: ImpactTarget[] = [];

  return {
    setMap(map) {
      map.updateMatrixWorld(true);
      targets = [];
      map.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        const bounds = mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
        targets.push({ object: mesh, bounds });
      });
    },
    trace(camera, ndc) {
      return traceSurface(camera, targets, raycaster, ndc ? new THREE.Vector2(ndc.x, ndc.y) : undefined);
    },
    mark(camera, surface = undefined) {
      const hit = surface === undefined
        ? findWallImpact(camera, targets, raycaster)
        : wallImpact(surface, raycaster.ray.direction);
      if (!hit) return false;
      const { normal } = hit;
      const mark = new THREE.Mesh(geometry, material);
      mark.position.copy(hit.point).addScaledVector(normal, 0.012);
      mark.quaternion.setFromUnitVectors(facing, normal);
      mark.rotateZ(Math.random() * Math.PI * 2);
      mark.scale.setScalar(0.16 + Math.random() * 0.05);
      scene.add(mark);
      marks.push(mark);
      if (marks.length > 160) {
        const oldest = marks.shift();
        if (oldest) scene.remove(oldest);
      }
      return true;
    },
    clear() {
      for (const mark of marks) scene.remove(mark);
      marks.length = 0;
    },
    dispose() {
      for (const mark of marks) scene.remove(mark);
      marks.length = 0;
      targets = [];
      geometry.dispose();
      material.dispose();
      texture.dispose();
    }
  };
}
