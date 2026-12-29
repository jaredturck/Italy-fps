import * as THREE from "three";

export type MuzzleFlash = {
  group: THREE.Group;
  fire: () => void;
  update: (delta: number) => void;
  reset: () => void;
  dispose: () => void;
};

export function createFlashTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 62);
  glow.addColorStop(0, "rgba(255,255,235,1)");
  glow.addColorStop(0.18, "rgba(255,226,148,.95)");
  glow.addColorStop(0.45, "rgba(255,143,53,.48)");
  glow.addColorStop(1, "rgba(255,90,20,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const angle = i * Math.PI / 12;
    const radius = i % 2 ? 12 : 31 + (i % 5) * 5;
    const x = 64 + Math.cos(angle) * radius;
    const y = 64 + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = "#fff1bc";
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createMuzzleFlash(texture: THREE.Texture, position: [number, number, number], size: number, duration: number): MuzzleFlash {
  const group = new THREE.Group();
  group.position.set(...position);
  const material = new THREE.SpriteMaterial({
    map: texture, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false
  });
  const sprite = new THREE.Sprite(material);
  const light = new THREE.PointLight(0xffa34d, 0, 1.5, 2);
  group.add(sprite, light);
  group.visible = false;
  let age = duration;
  let variation = 1;
  return {
    group,
    fire() {
      age = 0;
      variation = 0.85 + Math.random() * 0.3;
      material.rotation = Math.random() * Math.PI * 2;
      group.visible = true;
    },
    update(delta) {
      age += Math.max(0, Math.min(delta, 0.1));
      const strength = Math.max(0, 1 - age / duration);
      group.visible = strength > 0;
      if (!group.visible) return;
      material.opacity = strength;
      sprite.scale.set(size * variation * (0.8 + strength * 0.2), size * 0.7 * variation, 1);
      light.intensity = 4 * strength;
    },
    reset() { age = duration; group.visible = false; light.intensity = 0; },
    dispose() { material.dispose(); }
  };
}
