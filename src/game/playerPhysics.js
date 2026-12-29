// Simulation is independent of the renderer so it can be tested without WebGL.
export const PLAYER = Object.freeze({
  radius: 0.3,
  height: 1.75,
  eyeHeight: 1.62,
  speed: 4.2,
  walkSpeed: 2.1,
  gravity: 18,
  jumpSpeed: 6.2,
})

export function createPlayerPhysics(world, settings = PLAYER) {
  const state = {
    x: world.spawn.x,
    y: world.spawn.y ?? 0,
    z: world.spawn.z,
    velocityY: 0,
    grounded: true,
  }

  function step(dt, { forward = 0, side = 0, yaw = 0, jump = false, walk = false } = {}) {
    // Normalize diagonal input so it does not increase walking speed.
    const length = Math.hypot(forward, side)
    if (length > 0) {
      const distance = (walk ? settings.walkSpeed : settings.speed) * dt / Math.max(1, length)
      const dx = (side * Math.cos(yaw) - forward * Math.sin(yaw)) * distance
      const dz = (-side * Math.sin(yaw) - forward * Math.cos(yaw)) * distance
      // Resolve axes independently to slide along walls and other objects.
      if (world.canOccupy(state.x + dx, state.y, state.z, settings.radius, settings.height)) state.x += dx
      if (world.canOccupy(state.x, state.y, state.z + dz, settings.radius, settings.height)) state.z += dz
    }

    if (jump && state.grounded) {
      state.velocityY = settings.jumpSpeed
      state.grounded = false
    }
    state.velocityY -= settings.gravity * dt
    const vertical = world.resolveVertical(state.x, state.z, state.y, state.y + state.velocityY * dt, settings.radius, settings.height)
    state.y = vertical.y
    state.grounded = vertical.grounded
    if (vertical.grounded || vertical.hitCeiling) state.velocityY = 0
    return state
  }

  return { state, step }
}
