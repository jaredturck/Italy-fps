import * as THREE from "three";
import { disposeModel } from "./modelResources.ts";
import { createFlashbangModel } from "../viewmodel/flashModel.ts";
import type { FlashSimulation } from "../simulation/flashSimulation.ts";

export type FlashRenderer = {
  sync: (simulation: FlashSimulation) => void;
  burst: (position: THREE.Vector3) => void;
  update: (delta: number) => void;
  dispose: () => void;
};

const BURST_SECONDS = 0.35;

function makeBurstTexture(): THREE.Texture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.35, "rgba(255,250,230,0.85)");
  gradient.addColorStop(1, "rgba(255,244,214,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

type Burst = {
  sprite: THREE.Sprite;
  light: THREE.PointLight;
  age: number;
};

// Draws the flying flashbangs — the flashbang's own procedural model,
// not the smoke canister — and the bright burst each one makes when it
// pops.
export function createFlashRenderer(scene: THREE.Scene): FlashRenderer {
  const texture = makeBurstTexture();
  const props: THREE.Object3D[] = [];
  const bursts: Burst[] = [];
  const model = createFlashbangModel();
  model.scale.setScalar(0.9);

  return {
    sync(simulation) {
      const bodies = simulation.throws;
      for (let i = 0; i < bodies.length; i++) {
        if (!props[i] && model) {
          props[i] = model.clone(true);
          scene.add(props[i]);
        }
        if (!props[i]) continue;
        props[i].visible = true;
        props[i].position.copy(bodies[i].position);
        props[i].rotation.copy(bodies[i].rotation);
      }
      for (let i = bodies.length; i < props.length; i++) props[i].visible = false;
    },
    burst(position) {
      const material = new THREE.SpriteMaterial({ map: texture, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
      const sprite = new THREE.Sprite(material);
      sprite.position.copy(position);
      sprite.scale.setScalar(1.2);
      const light = new THREE.PointLight(0xfff6dd, 90, 20, 1.6);
      light.position.copy(position);
      scene.add(sprite, light);
      bursts.push({ sprite, light, age: 0 });
    },
    update(delta) {
      const dt = Math.max(0, Math.min(delta, 0.1));
      for (let i = bursts.length - 1; i >= 0; i--) {
        const burst = bursts[i];
        burst.age += dt;
        const t = burst.age / BURST_SECONDS;
        if (t >= 1) {
          scene.remove(burst.sprite, burst.light);
          burst.sprite.material.dispose();
          burst.light.dispose();
          bursts.splice(i, 1);
          continue;
        }
        burst.sprite.scale.setScalar(1.2 + t * 3.4);
        burst.sprite.material.opacity = 1 - t;
        burst.light.intensity = 90 * (1 - t);
      }
    },
    dispose() {
      for (const prop of props) scene.remove(prop);
      for (const burst of bursts) {
        scene.remove(burst.sprite, burst.light);
        burst.sprite.material.dispose();
        burst.light.dispose();
      }
      disposeModel(model);
      texture.dispose();
    }
  };
}
