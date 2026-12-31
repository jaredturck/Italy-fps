import { createViewModelMotion } from "./viewModelMotion.ts";
import { createAirMotion } from "../simulation/airMotion.ts";

// These are visual anchors in the Blender art scene's coordinate system.
export const PROP_SCALE = 0.36;
export const SIGHT_HEIGHT = 0.57;
export const REAR_SIGHT_X = -0.56;
export const REAR_SIGHT_DEPTH = 0.24;

// Sprint carry: the gun turns across the chest so its side faces the player,
// sits nearer the centre, and bobs harder. Firing whips it back to the
// forward pose for a beat before it settles back into the carry.
const SPRINT_MODEL_YAW = 0.95;
const SPRINT_X = 0.04;
const SPRINT_Y_DROP = 0.05;
const SPRINT_Z_PULL = 0.07;
const SPRINT_PITCH = 0.16;
const SPRINT_ROLL = 0.30;
const SPRINT_BOB_SCALE = 2.6;
const FIRE_HOLD_SECONDS = 0.3;

export type ViewModelPoseFrame = {
  aim: number;
  sprint: number;
  x: number;
  y: number;
  z: number;
  pitch: number;
  roll: number;
  modelYaw: number;
};

export type ViewModelPose = {
  update: (distance: number, grounded: boolean, delta: number, aiming: boolean, aspect: number, verticalSpeed?: number, sprinting?: boolean) => ViewModelPoseFrame;
  notifyFire: () => void;
};

export type ViewModelSight = {
  height: number;
  rearX: number;
  depth: number;
};

export function createViewModelPose(sight: ViewModelSight = { height: SIGHT_HEIGHT, rearX: REAR_SIGHT_X, depth: REAR_SIGHT_DEPTH }): ViewModelPose {
  const motion = createViewModelMotion();
  const airMotion = createAirMotion();
  let aim = 0;
  let sprint = 0;
  let fireHold = 0;
  const blend = (rest: number, sight: number, amount: number): number => rest + (sight - rest) * amount;

  return {
    notifyFire() {
      fireHold = FIRE_HOLD_SECONDS;
    },
    update(distance, grounded, delta, aiming, aspect, verticalSpeed = 0, sprinting = false) {
      const dt = Math.max(0, Math.min(delta, 0.1));
      aim += ((aiming ? 1 : 0) - aim) * (1 - Math.exp(-16 * dt));
      if (Math.abs((aiming ? 1 : 0) - aim) < 0.0001) aim = aiming ? 1 : 0;
      fireHold = Math.max(0, fireHold - dt);
      const sprintTarget = sprinting && !aiming && fireHold <= 0 ? 1 : 0;
      const sprintRate = sprintTarget > sprint ? 9 : 14;
      sprint += (sprintTarget - sprint) * (1 - Math.exp(-sprintRate * dt));
      if (Math.abs(sprintTarget - sprint) < 0.0001) sprint = sprintTarget;
      const bob = motion.update(distance, grounded, dt);
      const air = airMotion.update(grounded, verticalSpeed, dt);
      const sway = 1 - aim;
      const bobScale = 1 + (SPRINT_BOB_SCALE - 1) * sprint;
      const restX = Math.min(0.28, aspect * 0.25);
      return {
        aim,
        sprint,
        x: blend(restX, 0, aim) + (SPRINT_X - restX) * sprint + bob.x * sway * bobScale,
        y: blend(-0.28, -sight.height * PROP_SCALE, aim) - SPRINT_Y_DROP * sprint + bob.y * sway * bobScale + air.y * (1 - aim * 0.5),
        z: blend(-0.62, -sight.depth - sight.rearX * PROP_SCALE, aim) + SPRINT_Z_PULL * sprint,
        pitch: -0.025 * sway + SPRINT_PITCH * sprint + air.pitch * (1 - aim * 0.5),
        roll: bob.roll * sway * bobScale + SPRINT_ROLL * sprint,
        modelYaw: blend(-1.55, -Math.PI / 2, aim) + SPRINT_MODEL_YAW * sprint
      };
    }
  };
}
