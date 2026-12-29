// Camera-space animation values for the game. Angles are in radians.
const KICK = Object.freeze({
  rifle: { hip: 0.022, aimed: 0.011 },
  awp: { hip: 0.055, aimed: 0.027 },
})

function springStep(position, velocity, frequency, dt) {
  // Exact critically damped spring step, independent of frame rate.
  const c = velocity + frequency * position
  const decay = Math.exp(-frequency * dt)
  return [(position + c * dt) * decay, (velocity - frequency * c * dt) * decay]
}

export function createRecoilMotion(random = Math.random) {
  let pitch = 0
  let yaw = 0
  let pitchVelocity = 0
  let yawVelocity = 0
  const frequency = 24
  return {
    fire(weapon, aimed) {
      const strength = KICK[weapon][aimed ? 'aimed' : 'hip'] * (0.85 + random() * 0.3)
      const sideways = strength * (random() * 2 - 1) * 0.36
      pitch += strength * 0.16
      yaw += sideways * 0.16
      pitchVelocity += strength * frequency * 1.8
      yawVelocity += sideways * frequency * 1.8
      // A small persistent camera offset remains after the spring settles.
      return { pitch: strength * (0.08 + random() * 0.08), yaw: sideways * (0.1 + random() * 0.12) }
    },
    update(delta) {
      const dt = Math.max(0, Math.min(delta, 0.1))
      ;[pitch, pitchVelocity] = springStep(pitch, pitchVelocity, frequency, dt)
      ;[yaw, yawVelocity] = springStep(yaw, yawVelocity, frequency, dt)
      return { pitch, yaw }
    },
    reset() { pitch = yaw = pitchVelocity = yawVelocity = 0 },
  }
}
