import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { disposeModel } from "./modelResources.ts";
import { cloudSize, SMOKE } from "../simulation/smokeSimulation.ts";
import type { SmokeSimulation } from "../simulation/smokeSimulation.ts";

export type SmokeRenderer = {
  render: (renderer: THREE.WebGLRenderer, world: THREE.Scene, camera: THREE.PerspectiveCamera, time: number) => void;
  dispose: () => void;
};

// Overlapping lobes in normalized volume space break up the cloud silhouette.
const LOBE_FIELD = Array.from({ length: 18 }, (_, i) => {
  const y = 1 - 2 * (i + 0.5) / 18;
  const angle = i * 2.399963;
  const ring = Math.sqrt(1 - y * y);
  const distance = 0.60 + 0.055 * Math.sin(i * 3.1);
  const radius = 0.98 - distance;
  const center = [Math.cos(angle) * ring, y, Math.sin(angle) * ring]
    .map((v) => (v * distance).toFixed(5)).join(", ");
  return `{
    vec3 offset = local - vec3(${center});
    float candidate = ${(radius * radius).toFixed(5)} - dot(offset, offset);
    if (candidate > field) { field = candidate; surface = offset; }
  }`;
}).join("\n");

type NoiseLayer = {
  n: number;
  data: Float32Array;
};

// Periodic, seeded 3D noise gives the volume continuous billows from every angle.
function makeNoise(): THREE.Data3DTexture {
  const size = 32;
  let seed = 1327;
  function random(): number {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  }
  const layers: NoiseLayer[] = [4, 8, 16].map((n) => ({ n, data: Float32Array.from({ length: n ** 3 }, random) }));
  const smooth = (x: number): number => x * x * (3 - 2 * x);
  function sample({ n, data }: NoiseLayer, x: number, y: number, z: number): number {
    x *= n; y *= n; z *= n;
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const fx = smooth(x - ix), fy = smooth(y - iy), fz = smooth(z - iz);
    const at = (a: number, b: number, c: number): number => data[((iz + c) % n * n + (iy + b) % n) * n + (ix + a) % n];
    const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
    return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), fx), mix(at(0, 1, 0), at(1, 1, 0), fx), fy),
      mix(mix(at(0, 0, 1), at(1, 0, 1), fx), mix(at(0, 1, 1), at(1, 1, 1), fx), fy), fz);
  }
  const data = new Uint8Array(size ** 3);
  for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const n = layers.map((layer) => sample(layer, x / size, y / size, z / size));
    data[(z * size + y) * size + x] = Math.round(255 * (n[0] * 0.58 + n[1] * 0.29 + n[2] * 0.13));
  }
  const texture = new THREE.Data3DTexture(data, size, size, size);
  texture.format = THREE.RedFormat;
  texture.type = THREE.UnsignedByteType;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

export function createSmokeRenderer(scene: THREE.Scene, simulation: SmokeSimulation, propUrl: string): SmokeRenderer {
  const noise = makeNoise();
  const target = new THREE.WebGLRenderTarget(1, 1, {
    depthBuffer: true,
    type: THREE.HalfFloatType
  });
  target.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  const volumes = Array.from({ length: SMOKE.maxClouds }, () => new THREE.Vector4());
  const strengths = new Float32Array(SMOKE.maxClouds);
  const uniforms = {
    colorBuffer: { value: target.texture }, depthBuffer: { value: target.depthTexture },
    noiseVolume: { value: noise }, inverseProjection: { value: new THREE.Matrix4() },
    cameraWorld: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() },
    volumes: { value: volumes }, strengths: { value: strengths },
    count: { value: 0 }, time: { value: 0 }
  };
  const material = new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: `
      varying vec2 uvScreen;
      void main() {
        uvScreen = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      precision highp sampler3D;
      varying vec2 uvScreen;
      uniform sampler2D colorBuffer, depthBuffer;
      uniform sampler3D noiseVolume;
      uniform mat4 inverseProjection, cameraWorld;
      uniform vec3 eye;
      uniform vec4 volumes[${SMOKE.maxClouds}];
      uniform float strengths[${SMOKE.maxClouds}];
      uniform int count;
      uniform float time;

      vec3 worldPoint(float depth) {
        vec4 p = inverseProjection * vec4(uvScreen * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
        p /= p.w;
        return (cameraWorld * p).xyz;
      }
      void main() {
        vec3 background = texture2D(colorBuffer, uvScreen).rgb;
        float depth = texture2D(depthBuffer, uvScreen).x;
        vec3 endPoint = worldPoint(depth);
        vec3 ray = normalize(endPoint - eye);
        float limit = length(endPoint - eye);
        vec3 scattered = vec3(0.0);
        float transmittance = 1.0;
        for (int c = 0; c < ${SMOKE.maxClouds}; c++) {
          if (c >= count || transmittance < 0.008) break;
          vec4 volume = volumes[c];
          float radius = volume.w;
          vec3 radii = vec3(radius, radius * ${SMOKE.heightRatio}, radius);
          vec3 center = volume.xyz + vec3(0.0, radii.y, 0.0);
          vec3 ro = (eye - center) / radii;
          vec3 rd = ray / radii;
          float aa = dot(rd, rd);
          float bb = dot(ro, rd);
          float cc = dot(ro, ro) - 1.0;
          float disc = bb * bb - aa * cc;
          if (disc <= 0.0) continue;
          float enter = max(0.0, (-bb - sqrt(disc)) / aa);
          float exitT = min(limit, (-bb + sqrt(disc)) / aa);
          if (exitT <= enter) continue;
          float stepSize = (exitT - enter) / 32.0;
          for (int s = 0; s < 32; s++) {
            float t = enter + (float(s) + 0.5) * stepSize;
            vec3 p = eye + ray * t;
            vec3 local = (p - center) / radii;
            vec3 drift = vec3(time * 0.012, -time * 0.017, time * 0.009);
            float n = texture(noiseVolume, p * 0.105 + drift).r;
            float fine = texture(noiseVolume, p * 0.23 - drift * 0.65 + 0.31).r;
            float field = 0.4624 - dot(local, local);
            vec3 surface = local;
            ${LOBE_FIELD}
            float density = smoothstep(-0.015, 0.09, field + (n - 0.5) * 0.20 + (fine - 0.5) * 0.05);
            density *= smoothstep(0.0, 0.045, 1.0 - length(local));
            density *= mix(0.55, 1.2, n * 0.7 + fine * 0.3);
            density *= strengths[c];
            float alpha = 1.0 - exp(-density * stepSize * 3.4);
            float sunNoise = texture(noiseVolume, (p + vec3(-0.22, 0.38, 0.16)) * 0.105 + drift).r;
            vec3 normal = normalize(surface / radii + vec3(0.00001));
            float sunLight = dot(normal, normalize(vec3(-35.0, 60.0, 25.0)));
            float light = clamp(0.43 + sunLight * 0.25 + local.y * 0.12 + (n - sunNoise) * 2.0, 0.0, 1.0);
            vec3 tint = mix(vec3(0.13, 0.16, 0.17), vec3(0.79, 0.82, 0.80), light);
            scattered += transmittance * alpha * tint;
            transmittance *= 1.0 - alpha;
            if (transmittance < 0.008) break;
          }
        }
        gl_FragColor = vec4(scattered + background * transmittance, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const screenScene = new THREE.Scene();
  const screenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  screenScene.add(quad);

  const props: THREE.Object3D[] = [];
  let model: THREE.Object3D | undefined;
  let disposed = false;
  new GLTFLoader().loadAsync(propUrl).then(({ scene: loaded }) => {
    if (disposed) { disposeModel(loaded, { disposeTextures: true }); return; }
    model = loaded;
  }).catch((error) => { if (!disposed) console.warn("Smoke prop could not be loaded.", error); });

  function updateProps() {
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
  }

  const size = new THREE.Vector2();
  let targetConfigured = false;
  return {
    render(renderer, world, camera, time) {
      updateProps();
      if (!simulation.clouds.length) {
        renderer.render(world, camera);
        return;
      }
      if (!targetConfigured) {
        if (!renderer.extensions.has("EXT_color_buffer_float")) target.texture.type = THREE.UnsignedByteType;
        targetConfigured = true;
      }
      renderer.getDrawingBufferSize(size);
      if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
      camera.updateMatrixWorld(true);
      uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
      uniforms.cameraWorld.value.copy(camera.matrixWorld);
      uniforms.eye.value.copy(camera.position);
      uniforms.time.value = time;
      // Integrate nearer clouds first when multiple volumes overlap.
      const clouds = [...simulation.clouds].sort((a, b) =>
        a.base.distanceToSquared(camera.position) - b.base.distanceToSquared(camera.position));
      uniforms.count.value = clouds.length;
      clouds.forEach((cloud, i) => {
        const { radius, strength } = cloudSize(cloud.age);
        volumes[i].set(cloud.base.x, cloud.base.y, cloud.base.z, radius);
        strengths[i] = strength;
      });
      renderer.setRenderTarget(target);
      renderer.render(world, camera);
      renderer.setRenderTarget(null);
      renderer.render(screenScene, screenCamera);
    },
    dispose() {
      disposed = true;
      for (const prop of props) scene.remove(prop);
      if (model) disposeModel(model, { disposeTextures: true });
      quad.geometry.dispose();
      material.dispose();
      noise.dispose();
      target.dispose();
    }
  };
}
