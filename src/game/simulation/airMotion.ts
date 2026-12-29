// Camera-space visual lag and landing spring for the first-person model.
export type AirMotionUpdate = {
  y: number;
  pitch: number;
};

export type AirMotion = {
  update: (grounded: boolean, verticalSpeed: number, delta: number) => AirMotionUpdate;
};

export function createAirMotion(): AirMotion {
  let displacement = 0;
  let velocity = 0;
  let wasGrounded = true;
  let fallSpeed = 0;
  return {
    update(grounded, verticalSpeed, delta) {
      const dt = Math.max(0, Math.min(delta, 0.1));
      if (!grounded) fallSpeed = Math.max(fallSpeed, -verticalSpeed, 0);
      if (grounded && !wasGrounded) velocity -= Math.min(8, fallSpeed * 1.2);
      if (grounded) fallSpeed = 0;
      wasGrounded = grounded;
      const target = grounded ? 0 : Math.max(-0.13, Math.min(0.10, -verticalSpeed * 0.021));
      // Small substeps keep the spring stable at low rendering rates.
      const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      const step = dt / steps;
      for (let i = 0; i < steps; i++) {
        velocity += ((target - displacement) * 105 - velocity * 16) * step;
        displacement += velocity * step;
      }
      if (grounded && Math.abs(displacement) < 0.00001 && Math.abs(velocity) < 0.0001) {
        displacement = velocity = 0;
      }
      return { y: displacement, pitch: displacement * 0.95 };
    }
  };
}
