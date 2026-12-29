import { createViewModelMotion } from './viewModelMotion.js'

// These are visual anchors in the Blender art scene's coordinate system.
export const PROP_SCALE = 0.46
export const SIGHT_HEIGHT = 0.57
export const REAR_SIGHT_X = -0.56
export const REAR_SIGHT_DEPTH = 0.24

export function createViewModelPose() {
  const motion = createViewModelMotion()
  let aim = 0
  const blend = (rest, sight, amount) => rest + (sight - rest) * amount

  return {
    update(distance, grounded, delta, aiming, aspect) {
      const dt = Math.max(0, Math.min(delta, 0.1))
      aim += ((aiming ? 1 : 0) - aim) * (1 - Math.exp(-16 * dt))
      if (Math.abs((aiming ? 1 : 0) - aim) < 0.0001) aim = aiming ? 1 : 0
      const bob = motion.update(distance, grounded, dt)
      const sway = 1 - aim
      return {
        aim,
        x: blend(Math.min(0.36, aspect * 0.29), 0, aim) + bob.x * sway,
        y: blend(-0.32, -SIGHT_HEIGHT * PROP_SCALE, aim) + bob.y * sway,
        z: blend(-0.80, -REAR_SIGHT_DEPTH - REAR_SIGHT_X * PROP_SCALE, aim),
        pitch: -0.025 * sway,
        roll: bob.roll * sway,
        modelYaw: blend(-1.55, -Math.PI / 2, aim),
      }
    },
  }
}
