import * as THREE from "three";

export type DisposeModelOptions = {
  disposeTextures?: boolean;
};

export function disposeModel(model: THREE.Object3D, { disposeTextures = false }: DisposeModelOptions = {}): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  model.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    geometries.add(mesh.geometry);
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
  });
  for (const geometry of geometries) geometry.dispose();
  if (disposeTextures) {
    const textures = new Set<THREE.Texture>();
    for (const material of materials) {
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
    }
    for (const texture of textures) texture.dispose();
  }
  for (const material of materials) material.dispose();
}
