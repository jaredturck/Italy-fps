// Stylized camera-space offsets for the game's 30-round rifle pattern.
// Coordinates are cumulative angles, with positive X right and positive Y up.
export const RIFLE_PATTERN = Object.freeze([
  [0, 0], [0.000, 0.008], [-0.001, 0.020], [-0.002, 0.035],
  [-0.003, 0.052], [-0.008, 0.070], [-0.015, 0.087], [-0.026, 0.103],
  [-0.014, 0.115], [0.012, 0.119], [0.031, 0.121], [0.052, 0.128],
  [0.061, 0.135], [0.040, 0.139], [0.020, 0.141], [0.001, 0.143],
  [-0.020, 0.145], [-0.038, 0.149], [-0.048, 0.153], [-0.030, 0.156],
  [-0.013, 0.158], [0.007, 0.157], [0.020, 0.155], [0.034, 0.151],
  [0.051, 0.148], [0.060, 0.151], [0.041, 0.156], [0.019, 0.160],
  [-0.003, 0.162], [-0.022, 0.165]
].map((pair) => Object.freeze(pair)));

export type SprayFireResult = {
  pitch: number;
  yaw: number;
  spreadX: number;
  spreadY: number;
};

export type SprayOffset = {
  pitch: number;
  yaw: number;
};

export type SprayMotion = {
  reset: () => void;
  fire: () => SprayFireResult;
  update: (delta: number) => SprayOffset;
  index: number;
};

export function createSprayMotion(random: () => number = Math.random): SprayMotion {
  let index = 0;
  let idle = 1;
  let pitch = 0;
  let yaw = 0;

  function reset() {
    index = 0;
    idle = 1;
    pitch = yaw = 0;
  }

  return {
    reset,
    fire() {
      const point = RIFLE_PATTERN[Math.min(index, RIFLE_PATTERN.length - 1)];
      const previous = RIFLE_PATTERN[Math.min(Math.max(0, index - 1), RIFLE_PATTERN.length - 1)];
      pitch += point[1] - previous[1];
      yaw -= point[0] - previous[0];
      index++;
      idle = 0;
      // Independent, small circular variation around each pattern point.
      const radius = (0.0015 + Math.min(index - 1, 20) * 0.00014) * Math.sqrt(random());
      const angle = random() * Math.PI * 2;
      return { pitch, yaw, spreadX: Math.cos(angle) * radius, spreadY: Math.sin(angle) * radius };
    },
    update(delta) {
      const dt = Math.max(0, Math.min(delta, 0.1));
      idle += dt;
      if (idle > 0.18) {
        const decay = Math.exp(-9 * dt);
        pitch *= decay;
        yaw *= decay;
        if (idle >= 0.65) reset();
      }
      return { pitch, yaw };
    },
    get index() { return index; }
  };
}

// Convert a tiny angular offset to normalized screen coordinates for the game ray.
export function spreadToNdc(x: number, y: number, verticalFov: number, aspect: number): { x: number; y: number } {
  const scale = Math.tan(verticalFov * Math.PI / 360);
  return { x: Math.tan(x) / (scale * aspect), y: Math.tan(y) / scale };
}
