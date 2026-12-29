import { createViewModelMotion } from "./viewModelMotion.ts";
import { createAirMotion } from "../simulation/airMotion.ts";

// These are visual anchors in the Blender art scene's coordinate system.
export const PROP_SCALE = 0.36;
export const SIGHT_HEIGHT = 0.57;
export const REAR_SIGHT_X = -0.56;
export const REAR_SIGHT_DEPTH = 0.24;

export type ViewModelPoseFrame = {
  aim: number;
  x: number;
  y: number;
  z: number;
  pitch: number;
  roll: number;
  modelYaw: number;
};

export type ViewModelPose = {
  update: (distance: number, grounded: boolean, delta: number, aiming: boolean, aspect: number, verticalSpeed?: number) => ViewModelPoseFrame;
};

export function createViewModelPose(): ViewModelPose {
  const motion = createViewModelMotion();
  const airMotion = createAirMotion();
  let aim = 0;
  const blend = (rest: number, sight: number, amount: number): number => rest + (sight - rest) * amount;

  return {
    update(distance, grounded, delta, aiming, aspect, verticalSpeed = 0) {
      const dt = Math.max(0, Math.min(delta, 0.1));
      aim += ((aiming ? 1 : 0) - aim) * (1 - Math.exp(-16 * dt));
      if (Math.abs((aiming ? 1 : 0) - aim) < 0.0001) aim = aiming ? 1 : 0;
      const bob = motion.update(distance, grounded, dt);
      const air = airMotion.update(grounded, verticalSpeed, dt);
      const sway = 1 - aim;
      return {
        aim,
        x: blend(Math.min(0.28, aspect * 0.25), 0, aim) + bob.x * sway,
        y: blend(-0.28, -SIGHT_HEIGHT * PROP_SCALE, aim) + bob.y * sway + air.y * (1 - aim * 0.5),
        z: blend(-0.62, -REAR_SIGHT_DEPTH - REAR_SIGHT_X * PROP_SCALE, aim),
        pitch: -0.025 * sway + air.pitch * (1 - aim * 0.5),
        roll: bob.roll * sway,
        modelYaw: blend(-1.55, -Math.PI / 2, aim)
      };
    }
  };
}
