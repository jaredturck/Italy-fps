export type ViewModelMotionUpdate = {
  x: number;
  y: number;
  roll: number;
};

export type ViewModelMotion = {
  update: (distance: number, grounded: boolean, delta: number) => ViewModelMotionUpdate;
};

// Distance drives the step cycle, so blocked movement and standing still stay quiet.
export function createViewModelMotion(): ViewModelMotion {
  let phase = 0;
  let strength = 0;

  return {
    update(distance, grounded, delta) {
      const dt = Math.max(0, Math.min(delta, 0.1));
      const walking = grounded && distance > 0.00001;
      if (walking) phase = (phase + distance * 3.1) % (Math.PI * 2);
      strength += ((walking ? 1 : 0) - strength) * (1 - Math.exp(-10 * dt));
      return {
        x: Math.cos(phase) * 0.005 * strength,
        y: Math.sin(phase) * 0.018 * strength,
        roll: Math.cos(phase) * 0.009 * strength
      };
    }
  };
}
