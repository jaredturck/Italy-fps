import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { cloudSegmentLength, cloudSize, createSmokeSimulation, SMOKE } from '../src/game/simulation/smokeSimulation.ts'

const layout = {
  ground: [[-40, -40], [40, -40], [40, 40], [-40, 40]],
  solids: [], circles: [], spawn: { x: 0, z: 0 },
}
const origin = new THREE.Vector3(0, 1.6, 0)
const forward = new THREE.Vector3(1, 0, 0)
function advance(sim, seconds) {
  for (let i = 0; i < Math.round(seconds * 100); i++) sim.update(0.01)
}

test('long and upward throws travel farther before deployment', () => {
  function landing(direction, long) {
    const sim = createSmokeSimulation(layout)
    sim.throw(origin, direction, long)
    for (let i = 0; i < 500 && !sim.clouds.length; i++) sim.update(0.01)
    assert.equal(sim.clouds.length, 1)
    return sim.clouds[0].base.x
  }
  const short = landing(forward, false)
  assert.ok(landing(forward, true) > short + 3)
  assert.ok(landing(new THREE.Vector3(1, 0.45, 0), false) > short)
})

test('a thrown body bounces off a thin wall and rolls on the ground', () => {
  const sim = createSmokeSimulation({
    ...layout,
    solids: [{ polygon: [[2, -5], [2.1, -5], [2.1, 5], [2, 5]], height: 5 }],
  })
  sim.throw(origin, forward, true)
  advance(sim, 0.25)
  assert.ok(sim.throws[0].position.x < 2)
  assert.ok(sim.throws[0].velocity.x < 0)
  advance(sim, 0.9)
  assert.equal(sim.throws[0].grounded, true)
  const x = sim.throws[0].position.x
  advance(sim, 0.15)
  assert.ok(sim.throws[0].position.x < x)
  advance(sim, 3)
  assert.equal(sim.throws.length, 0)
  assert.equal(sim.clouds.length, 1)
})

test('clouds grow, obscure crossing sight lines, fade and expire without collision', () => {
  const sim = createSmokeSimulation(layout)
  sim.throw(origin, forward)
  advance(sim, 2.5)
  assert.equal(sim.clouds.length, 1)
  const base = sim.clouds[0].base
  const a = { x: base.x - 8, y: 1.6, z: base.z }
  const b = { x: base.x + 8, y: 1.6, z: base.z }
  assert.equal(sim.obscures(a, b), true)
  assert.equal(sim.obscures({ ...a, z: a.z + 10 }, { ...b, z: b.z + 10 }), false)
  assert.ok(cloudSize(0.2).radius < cloudSize(2).radius)
  assert.ok(cloudSize(SMOKE.lifetime - 0.1).strength < 0.01)
  advance(sim, SMOKE.lifetime)
  assert.equal(sim.clouds.length, 0)
  assert.equal(sim.obscures(a, b), false)
  sim.clear()
  assert.equal(sim.throws.length, 0)
})

test('ellipsoid intersection handles inside, tangent and missing segments', () => {
  const base = new THREE.Vector3()
  const radius = 4
  assert.ok(Math.abs(cloudSegmentLength({ x: -8, y: 2, z: 0 }, { x: 8, y: 2, z: 0 }, base, radius) - 8) < 1e-8)
  assert.equal(cloudSegmentLength({ x: 0, y: 2, z: 0 }, { x: 0, y: 2, z: 0 }, base, radius), 0)
  assert.equal(cloudSegmentLength({ x: -8, y: 2, z: 4 }, { x: 8, y: 2, z: 4 }, base, radius), 0)
})

test('limits active bodies and clouds and clears them on reset', () => {
  const sim = createSmokeSimulation(layout)
  for (let i = 0; i < 20; i++) sim.throw(origin, forward)
  assert.equal(sim.throws.length, SMOKE.maxThrows)
  advance(sim, 3)
  assert.equal(sim.clouds.length, SMOKE.maxClouds)
  sim.clear()
  assert.equal(sim.clouds.length, 0)
})

test('a charged throw flies farther and bounces livelier than a plain one', () => {
  function thrown(power) {
    const sim = createSmokeSimulation(layout)
    sim.throw(origin, forward, true, power)
    return sim.throws[0]
  }
  const plain = thrown(0)
  const charged = thrown(1)
  assert.ok(charged.velocity.length() > plain.velocity.length() + 5)
  assert.ok(charged.bounce > plain.bounce)
  function landing(power) {
    const sim = createSmokeSimulation(layout)
    sim.throw(origin, forward, true, power)
    for (let i = 0; i < 500 && !sim.clouds.length; i++) sim.update(0.01)
    return sim.clouds[0].base.x
  }
  assert.ok(landing(1) > landing(0) + 5)
})
