import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export type NpcVariant = "ridge" | "dune" | "slate" | "cinder" | "vale";

export type NpcModel = {
  scene: THREE.Group;
};

export type NpcModelLoader = (url: string) => Promise<NpcModel>;

export const VARIANTS: NpcVariant[] = ["ridge", "dune", "slate", "cinder", "vale"];
export const MODEL_VARIANTS: Partial<Record<NpcVariant, NpcVariant>> = { cinder: "ridge", vale: "dune" };
export const VARIANT_TINTS: Partial<Record<NpcVariant, number>> = { cinder: 0xd5a796, vale: 0xa3b6ce };

export function loadNpcModel(url: string): Promise<NpcModel> {
  return new GLTFLoader().loadAsync(url);
}

export function makeShadowTexture(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot((x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1);
      data[(y * size + x) * 4 + 3] = Math.round(255 * Math.max(0, 1 - r) ** 2);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
