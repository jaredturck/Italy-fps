import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { blindDuration, createFlashSimulation, FLASH_FUSE, FLASH_MAX_BLIND } from '../src/game/simulation/flashSimulation.ts'
import { bounceImpact, createSmokeSimulation, SMOKE, throwVelocity } from '../src/game/simulation/smokeSimulation.ts'

const layout = {
  ground: [[-40, -40], [40, -40], [40, 40], [-40, 40]],
  solids: [], circles: [], spawn: { x: 0, z: 0 },
}
const eye = { x: 0, y: 1.6, z: 0 }

test('looking straight at a close flash gives the full blind', () => {
  assert.equal(blindDuration(eye, { x: 1, y: 0, z: 0 }, { x: 6, y: 1.6, z: 0 }), FLASH_MAX_BLIND)
})

test('the blind weakens off-axis and vanishes side-on and behind', () => {
  const glancing = blindDuration(eye, { x: 1, y: 0, z: 0 }, { x: 5, y: 1.6, z: 5 })
  assert.ok(glancing > 1 && glancing < 2.5)
  assert.equal(blindDuration(eye, { x: 1, y: 0, z: 0 }, { x: 0, y: 1.6, z: 6 }), 0)
  assert.equal(blindDuration(eye, { x: 1, y: 0, z: 0 }, { x: -6, y: 1.6, z: 0 }), 0)
})

test('distance softens the blind and range ends it', () => {
  const far = blindDuration(eye, { x: 1, y: 0, z: 0 }, { x: 21, y: 1.6, z: 0 })
  assert.ok(far > 0 && far < FLASH_MAX_BLIND)
  assert.equal(blindDuration(eye, { x: 1, y: 0, z: 0 }, { x: 31, y: 1.6, z: 0 }), 0)
})

test('a thrown flashbang pops on its fuse wherever it is', () => {
  const sim = createFlashSimulation(layout)
  sim.throw(new THREE.Vector3(0, 1.6, 0), new THREE.Vector3(1, 0, 0), true)
  assert.equal(sim.throws.length, 1)
  let pops = []
  for (let t = 0; t < FLASH_FUSE - 0.1 && !pops.length; t += 0.05) pops = sim.update(0.05)
  assert.equal(pops.length, 0)
  for (let t = 0; t < 0.3 && !pops.length; t += 0.05) pops = sim.update(0.05)
  assert.equal(pops.length, 1)
  assert.ok(pops[0].x > 3)
  assert.equal(sim.throws.length, 0)
  sim.throw(new THREE.Vector3(0, 1.6, 0), new THREE.Vector3(1, 0, 0))
  sim.clear()
  assert.equal(sim.throws.length, 0)
})

test('the throw prediction lands where the real throw blooms', () => {
  const sim = createSmokeSimulation(layout)
  const origin = new THREE.Vector3(0, 1.6, 0)
  const direction = new THREE.Vector3(1, 0, 0)
  const prediction = sim.predict(origin, direction, true, 0.5, SMOKE.maxFuse, SMOKE.fuse)
  assert.ok(prediction.points.length > 20)
  assert.equal(prediction.landed, true)
  assert.ok(prediction.end.y < 0.2)
  sim.throw(origin, direction, true, 0.5)
  for (let t = 0; t < SMOKE.maxFuse && !sim.clouds.length; t += 0.05) sim.update(0.05)
  assert.equal(sim.clouds.length, 1)
  const base = sim.clouds[0].base
  assert.ok(Math.abs(base.x - prediction.end.x) < 0.75, `x: predicted ${prediction.end.x}, actual ${base.x}`)
  assert.ok(Math.abs(base.z - prediction.end.z) < 0.75, `z: predicted ${prediction.end.z}, actual ${base.z}`)
  const short = sim.predict(origin, direction, false, 0, SMOKE.maxFuse, SMOKE.fuse)
  assert.ok(short.end.x < prediction.end.x)
  // The long throw bounces on the flat ground at least once, and every
  // reported bounce sits on the ground plane.
  assert.ok(prediction.bounces.length >= 1)
  for (const bounce of prediction.bounces) assert.ok(bounce.y < 0.3)
})

test('sprinting adds the sprint bonus to either throw, under a held charge', () => {
  const direction = new THREE.Vector3(1, 0, 0)
  const still = throwVelocity(direction, false, 0)
  const running = throwVelocity(direction, false, 0, true)
  assert.equal(running.velocity.x, still.velocity.x + SMOKE.sprintBonus)
  // A quick throw on the run beats standing still but stays short of a
  // fully held throw of either kind.
  assert.ok(running.velocity.x > SMOKE.shortSpeed)
  assert.ok(running.velocity.x < SMOKE.shortSpeed + SMOKE.chargeBonus)
  assert.ok(running.velocity.x < SMOKE.longSpeed)
  const runningLong = throwVelocity(direction, true, 0, true)
  assert.equal(runningLong.velocity.x, SMOKE.longSpeed + SMOKE.sprintBonus)
  assert.ok(runningLong.velocity.x < SMOKE.longSpeed + SMOKE.longChargeBonus)
  // And the tracer agrees: a sprinting prediction lands further out.
  const sim = createSmokeSimulation(layout)
  const origin = new THREE.Vector3(0, 1.6, 0)
  const standing = sim.predict(origin, direction, false, 0, SMOKE.maxFuse, SMOKE.fuse)
  const sprinting = sim.predict(origin, direction, false, 0, SMOKE.maxFuse, SMOKE.fuse, true)
  assert.ok(sprinting.end.x > standing.end.x)
})

test('bounceImpact reports reflections and ignores rolling', () => {
  assert.equal(bounceImpact({ x: 3, y: 0, z: 0 }, { x: -1.1, y: 0, z: 0 }, false), 3)
  assert.equal(bounceImpact({ x: 0, y: -6, z: 0 }, { x: 0, y: 1.9, z: 0 }, true), 6)
  assert.equal(bounceImpact({ x: 0, y: -0.1, z: 2 }, { x: 0, y: 0, z: 1.8 }, true), 0)
  assert.equal(bounceImpact({ x: 0.2, y: 0, z: 0 }, { x: -0.1, y: 0, z: 0 }, false), 0)
})
