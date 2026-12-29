import * as THREE from "three";

export type MediterraneanSky = {
  update: (cameraPosition: THREE.Vector3) => void;
  dispose: () => void;
};

// A continuous, camera-centred sky with procedural cloud layers and distant hills.
export function createMediterraneanSky(scene: THREE.Scene): MediterraneanSky {
  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    uniforms: {
      horizon: { value: new THREE.Color("#f3d9b3") },
      lowSky: { value: new THREE.Color("#9dc9d6") },
      zenith: { value: new THREE.Color("#397da9") },
      cloudLight: { value: new THREE.Color("#fff1d9") },
      cloudShade: { value: new THREE.Color("#d2d7d1") },
      sunDirection: { value: new THREE.Vector3(-35, 60, 25).normalize() }
    },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 direction;
      uniform vec3 horizon, lowSky, zenith, cloudLight, cloudShade, sunDirection;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x),
                   mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
      }
      float clouds(vec2 p) {
        float n = 0.0, a = 0.52;
        mat2 turn = mat2(0.8, -0.6, 0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          n += a * noise(p);
          p = turn * p * 2.03 + 7.1;
          a *= 0.48;
        }
        return n;
      }
      void main() {
        vec3 d = normalize(direction);
        float h = max(d.y, 0.0);
        vec3 color = mix(horizon, lowSky, smoothstep(0.0, 0.22, h));
        color = mix(color, zenith, smoothstep(0.14, 0.9, h));
        float sun = max(dot(d, sunDirection), 0.0);
        color += vec3(1.0, 0.74, 0.42) * (0.18 * pow(sun, 18.0) + 0.35 * pow(sun, 160.0));
        color = mix(color, vec3(1.0, 0.93, 0.75), smoothstep(0.9990, 0.9996, sun));
        vec2 uv = d.xz / max(0.08, d.y) * 1.35;
        float n = clouds(uv + vec2(4.2, 8.7));
        float coverage = smoothstep(0.51, 0.67, n) * smoothstep(0.07, 0.23, h);
        vec3 cloud = mix(cloudShade, cloudLight, smoothstep(0.52, 0.75, n));
        color = mix(color, cloud, coverage * 0.88);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), skyMaterial);
  dome.frustumCulled = false;
  dome.renderOrder = -1000;
  scene.add(dome);

  const hills = new THREE.Group();
  const hillMaterials: THREE.Material[] = [];
  for (let layer = 0; layer < 2; layer++) {
    const segments = 96;
    const radius = 135 + layer * 55;
    const rows: [number, number, number][][] = [[], [], []];
    for (let i = 0; i < segments; i++) {
      const angle = i / segments * Math.PI * 2;
      const wave = Math.sin(angle * 3 + layer * 2) * 0.36 +
        Math.sin(angle * 7 + 0.8) * 0.21 + Math.sin(angle * 13 + 2.4) * 0.10;
      const peak = (layer ? 27 : 15) + wave * (layer ? 20 : 12);
      for (let row = 0; row < 3; row++) {
        const r = radius + (row - 1) * (layer ? 22 : 16);
        const y = row === 1 ? peak : -5;
        rows[row].push([Math.cos(angle) * r, y, Math.sin(angle) * r]);
      }
    }
    const positions: number[] = [];
    const colors: number[] = [];
    const base = new THREE.Color(layer ? "#a9b8b5" : "#849b87");
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < segments; i++) {
        const next = (i + 1) % segments;
        const points = [rows[row][i], rows[row + 1][i], rows[row + 1][next],
          rows[row][i], rows[row + 1][next], rows[row][next]];
        const tint = base.clone().multiplyScalar(0.93 + 0.07 * Math.sin(i * 2.3 + row));
        for (const point of points) {
          positions.push(...point);
          colors.push(tint.r, tint.g, tint.b);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    hillMaterials.push(material);
    hills.add(new THREE.Mesh(geometry, material));
  }
  scene.add(hills);
  return {
    update(cameraPosition) { dome.position.copy(cameraPosition); },
    dispose() {
      scene.remove(dome, hills);
      dome.geometry.dispose();
      skyMaterial.dispose();
      hills.traverse((object) => (object as THREE.Mesh).geometry?.dispose());
      for (const material of hillMaterials) material.dispose();
    }
  };
}
