import test from 'node:test'
import assert from 'node:assert/strict'
import { behindTarget, inMeleeArc, MELEE_DAMAGE, MELEE_COOLDOWN, MELEE_RANGE } from '../src/game/simulation/melee.ts'

const eye = { x: 0, y: 1.6, z: 0 }
const forward = { x: 0, y: 0, z: -1 }

test('a target straight ahead within reach is in the arc', () => {
  assert.equal(inMeleeArc(eye, forward, { x: 0, y: 1.2, z: -1.5 }), true)
  assert.equal(inMeleeArc(eye, forward, { x: 0.3, y: 1.6, z: -1 }), true)
})

test('targets behind, too far or too far off-axis are not', () => {
  assert.equal(inMeleeArc(eye, forward, { x: 0, y: 1.2, z: 1.5 }), false)
  assert.equal(inMeleeArc(eye, forward, { x: 0, y: 1.2, z: -MELEE_RANGE - 0.5 }), false)
  assert.equal(inMeleeArc(eye, forward, { x: 1.8, y: 1.6, z: -0.4 }), false)
  assert.equal(inMeleeArc(eye, forward, eye), false)
})

test('the heavy stab hits much harder and swings slower than the light one', () => {
  assert.ok(MELEE_DAMAGE.heavy > MELEE_DAMAGE.light)
  assert.ok(MELEE_COOLDOWN.heavy > MELEE_COOLDOWN.light)
})

test('an attacker in the rear half is behind the target', () => {
  const target = { x: 0, y: 0, z: 0 }
  const facing = { x: 0, y: 0, z: -1 }
  assert.equal(behindTarget({ x: 0, y: 1.6, z: 1.5 }, target, facing), true)
  assert.equal(behindTarget({ x: 1.2, y: 1.6, z: 0.8 }, target, facing), true)
  assert.equal(behindTarget({ x: 0, y: 1.6, z: -1.5 }, target, facing), false)
  assert.equal(behindTarget({ x: -1.2, y: 1.6, z: -0.8 }, target, facing), false)
})
