import * as THREE from "three";

// Image textures for the map's flat-coloured materials, applied at
// load. The model is built in Blender from raw polygons with no UVs,
// so UVs are generated here: most surfaces get box-projected tiling
// coordinates at a per-material scale, and window panes each get one
// of four painted interiors from the window atlas, so the houses read
// as lived in. Materials not listed keep their flat colour.

type TextureRule = {
  file: string;
  match: (name: string) => boolean;
  // Metres per texture tile (tiling rules only).
  tileU?: number;
  tileV?: number;
  // Keep the material's own colour as a tint over the texture
  // (shutters, awnings, foliage, mortar) instead of white.
  tinted?: boolean;
  // The material's faces are window panes: one atlas interior each.
  windows?: boolean;
  bump?: number;
};

const byName = (...names: string[]) => {
  const set = new Set(names);
  return (name: string) => set.has(name);
};
const byPrefix = (prefix: string) => (name: string) => name.startsWith(prefix);

const RULES: TextureRule[] = [
  { file: "red-brick.jpg", match: byName("Plaster | Venetian coral", "Plaster | Rose", "Plaster | Vermilion", "Plaster | Terracotta pink", "Masonry | brick"), tileU: 2.55, tileV: 2.0, bump: 0.04 },
  { file: "yellow-brick.jpg", match: byName("Plaster | Saffron", "Plaster | Ochre", "Plaster | Sunwashed peach", "Plaster | Cream"), tileU: 2.55, tileV: 2.0, bump: 0.04 },
  { file: "limestone.jpg", match: byName("Limestone | pale cut stone", "Limestone | aged edges"), tileU: 2.4, tileV: 2.4, bump: 0.03 },
  { file: "roof-tiles.jpg", match: byPrefix("Roof tile |"), tileU: 2.4, tileV: 2.4, bump: 0.05 },
  { file: "paving.jpg", match: byPrefix("Paving | limestone"), tileU: 3.2, tileV: 3.2, bump: 0.02 },
  { file: "paving.jpg", match: byName("Paving | mortar"), tileU: 3.2, tileV: 3.2, tinted: true },
  { file: "paving.jpg", match: byPrefix("Courtyard | paving"), tileU: 3.2, tileV: 3.2, bump: 0.02 },
  { file: "shutters.jpg", match: byPrefix("Shutters |"), tileU: 0.9, tileV: 0.9, tinted: true, bump: 0.03 },
  { file: "windows-atlas.jpg", match: byName("Windows | blue green glass"), windows: true },
  { file: "wood.jpg", match: byName("Joinery | walnut"), tileU: 1.4, tileV: 1.4, bump: 0.02 },
  { file: "water.jpg", match: byName("Fountain | turquoise water", "Fountain | water highlights"), tileU: 1.6, tileV: 1.6 },
  { file: "awning.jpg", match: byPrefix("Awning |"), tileU: 1.2, tileV: 1.2, tinted: true },
  { file: "bark.jpg", match: byName("Trees | bark"), tileU: 1.1, tileV: 1.1, bump: 0.05 },
  { file: "foliage.jpg", match: byPrefix("Foliage |"), tileU: 1.6, tileV: 1.6, tinted: true }
];

function ruleFor(name: string): TextureRule | undefined {
  return RULES.find((rule) => rule.match(name));
}

// Box projection: each vertex takes its position along the two axes
// its normal does not point down, scaled by the tile size. Runs on
// de-indexed geometry, so every face carries its own vertices and
// corners stay clean.
function tileUvs(geometry: THREE.BufferGeometry, start: number, count: number, uv: Float32Array, tileU: number, tileV: number) {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  for (let i = start; i < start + count; i++) {
    const nx = Math.abs(normal.getX(i));
    const ny = Math.abs(normal.getY(i));
    const nz = Math.abs(normal.getZ(i));
    let u: number, v: number;
    if (ny >= nx && ny >= nz) {
      u = position.getX(i) / tileU;
      v = position.getZ(i) / tileU;
    } else if (nx >= nz) {
      u = position.getZ(i) / tileU;
      v = position.getY(i) / tileV;
    } else {
      u = position.getX(i) / tileU;
      v = position.getY(i) / tileV;
    }
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
}

// The atlas quadrants in UV space, and the crop inside each quadrant
// that frames the painted window (the image has a little wall around
// each window, which the crop trims away).
const QUADRANTS: [number, number][] = [[0, 0.5], [0.5, 0.5], [0, 0], [0.5, 0]];
const CROP = { u0: 0.13, u1: 0.89, v0: 0.06, v1: 0.94 };

function windowUvs(geometry: THREE.BufferGeometry, start: number, count: number, uv: Float32Array) {
  const position = geometry.getAttribute("position");
  const point = (i: number) => ({ x: position.getX(i), y: position.getY(i), z: position.getZ(i) });
  const keyOf = (p: { x: number; y: number; z: number }) => `${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`;
  const triangles: number[][] = [];
  for (let t = start; t + 2 < start + count; t += 3) triangles.push([t, t + 1, t + 2]);
  const byVertex = new Map<string, number[]>();
  triangles.forEach((tri, index) => {
    for (const i of tri) {
      const key = keyOf(point(i));
      const list = byVertex.get(key);
      if (list) list.push(index);
      else byVertex.set(key, [index]);
    }
  });
  const paired = new Set<number>();
  triangles.forEach((tri, index) => {
    if (paired.has(index)) return;
    paired.add(index);
    const triKeys = new Set(tri.map((i) => keyOf(point(i))));
    // A pane is usually two triangles sharing an edge; find the
    // partner so the pair is mapped as one rectangle, not two halves.
    let group = [tri];
    for (const i of tri) {
      const candidates = byVertex.get(keyOf(point(i))) ?? [];
      const partner = candidates.find((other) => other !== index && !paired.has(other) &&
        triangles[other].filter((j) => triKeys.has(keyOf(point(j)))).length === 2);
      if (partner !== undefined) {
        paired.add(partner);
        group = [tri, triangles[partner]];
        break;
      }
    }
    const indices = [...new Set(group.flat())];
    const points = indices.map(point);
    const cx = points.reduce((sum, p) => sum + p.x, 0) / points.length;
    const cy = points.reduce((sum, p) => sum + p.y, 0) / points.length;
    const cz = points.reduce((sum, p) => sum + p.z, 0) / points.length;
    const hash = Math.abs(Math.sin(cx * 12.9898 + cy * 78.233 + cz * 37.719) * 43758.5453);
    const [qx, qy] = QUADRANTS[Math.floor((hash - Math.floor(hash)) * 4)];
    // The face's own frame: the two axes its normal does not use,
    // signed so the interior is upright and unmirrored from outside.
    const a = point(tri[0]), b = point(tri[1]), c = point(tri[2]);
    const ux = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y);
    const uy = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
    const uz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const axisOf = (p: { x: number; y: number; z: number }, axis: number) => axis === 0 ? p.x : axis === 1 ? p.y : p.z;
    let axisA = 0, axisB = 1, signA = 1;
    if (Math.abs(uy) >= Math.abs(ux) && Math.abs(uy) >= Math.abs(uz)) { axisA = 0; axisB = 2; signA = 1; }
    else if (Math.abs(ux) >= Math.abs(uz)) { axisA = 2; axisB = 1; signA = ux > 0 ? -1 : 1; }
    else { axisA = 0; axisB = 1; signA = uz > 0 ? 1 : -1; }
    let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
    for (const p of points) {
      const va = axisOf(p, axisA) * signA, vb = axisOf(p, axisB);
      minA = Math.min(minA, va); maxA = Math.max(maxA, va);
      minB = Math.min(minB, vb); maxB = Math.max(maxB, vb);
    }
    for (const i of indices) {
      const p = point(i);
      const s = maxA > minA ? (axisOf(p, axisA) * signA - minA) / (maxA - minA) : 0.5;
      const t = maxB > minB ? (axisOf(p, axisB) - minB) / (maxB - minB) : 0.5;
      uv[i * 2] = qx + 0.5 * (CROP.u0 + s * (CROP.u1 - CROP.u0));
      uv[i * 2 + 1] = qy + 0.5 * (CROP.v0 + t * (CROP.v1 - CROP.v0));
    }
  });
}

export function applyMapTextures(model: THREE.Object3D, textureBaseUrl: string): void {
  const loader = new THREE.TextureLoader();
  const files = [...new Set(RULES.map((rule) => rule.file))];
  const textures = new Map<string, THREE.Texture>();
  let settled = 0;
  const apply = () => {
    const swapped = new Map<string, THREE.Material>();
    const converted = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
    model.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const isArray = Array.isArray(mesh.material);
      const materials = isArray ? mesh.material as THREE.Material[] : [mesh.material as THREE.Material];
      const rules = materials.map((material) => material ? ruleFor(material.name) : undefined);
      if (!rules.some((rule) => rule && textures.has(rule.file))) return;
      let geometry = mesh.geometry as THREE.BufferGeometry;
      const existing = converted.get(geometry);
      if (existing) geometry = existing;
      else {
        if (geometry.index) geometry = geometry.toNonIndexed();
        converted.set(mesh.geometry as THREE.BufferGeometry, geometry);
      }
      mesh.geometry = geometry;
      const position = geometry.getAttribute("position");
      if (!position || !geometry.getAttribute("normal")) return;
      const uv = new Float32Array(position.count * 2);
      const groups = geometry.groups.length ? geometry.groups : [{ start: 0, count: position.count, materialIndex: 0 }];
      for (const group of groups) {
        const rule = rules[group.materialIndex ?? 0];
        if (!rule || !textures.has(rule.file)) continue;
        if (rule.windows) windowUvs(geometry, group.start, group.count, uv);
        else tileUvs(geometry, group.start, group.count, uv, rule.tileU ?? 2, rule.tileV ?? 2);
      }
      geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      const next = materials.map((material, index) => {
        const rule = rules[index];
        if (!material || !rule || !textures.has(rule.file)) return material;
        let clone = swapped.get(material.name);
        if (!clone) {
          clone = (material as THREE.MeshStandardMaterial).clone();
          const texture = textures.get(rule.file) as THREE.Texture;
          clone.map = texture;
          if (rule.bump) {
            clone.bumpMap = texture;
            clone.bumpScale = rule.bump;
          }
          if (!rule.tinted) clone.color.set(0xffffff);
          if (rule.windows) {
            clone.roughness = 0.35;
            clone.metalness = 0;
          }
          clone.needsUpdate = true;
          swapped.set(material.name, clone);
        }
        return clone;
      });
      if (isArray) mesh.material = next;
      else mesh.material = next[0];
    });
  };
  for (const file of files) {
    loader.load(`${textureBaseUrl}${file}`, (texture) => {
      texture.wrapS = THREE.MirroredRepeatWrapping;
      texture.wrapT = THREE.MirroredRepeatWrapping;
      if (file === "windows-atlas.jpg") {
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      textures.set(file, texture);
      settled++;
      if (settled === files.length) apply();
    }, undefined, () => {
      // A missing texture just leaves its materials flat.
      settled++;
      if (settled === files.length) apply();
    });
  }
}
