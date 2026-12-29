import test from 'node:test'
import assert from 'node:assert/strict'
import { createViewModelMotion } from '../src/game/viewmodel/viewModelMotion.ts'

test('standing still produces no bob and walking settles back to rest', () => {
  const motion = createViewModelMotion()
  assert.deepEqual(motion.update(0, true, 1 / 60), { x: 0, y: 0, roll: 0 })
  let pose
  for (let frame = 0; frame < 30; frame++) pose = motion.update(4.2 / 60, true, 1 / 60)
  assert.ok(Math.abs(pose.y) > 0.001)
  assert.ok(Math.abs(pose.y) <= 0.018)
  for (let frame = 0; frame < 120; frame++) pose = motion.update(0, true, 1 / 60)
  assert.ok(Math.abs(pose.y) < 1e-8)
  assert.ok(Math.abs(pose.x) < 1e-8)
})

test('airborne movement does not sustain walking bob', () => {
  const motion = createViewModelMotion()
  let pose
  for (let frame = 0; frame < 120; frame++) pose = motion.update(4.2 / 60, false, 1 / 60)
  assert.deepEqual(pose, { x: 0, y: 0, roll: 0 })
})

test('the step cycle follows distance consistently across frame rates', () => {
  function walk(fps) {
    const motion = createViewModelMotion()
    let pose
    for (let frame = 0; frame < fps; frame++) pose = motion.update(4.2 / fps, true, 1 / fps)
    return pose
  }
  const slow = walk(30)
  const fast = walk(120)
  for (const key of ['x', 'y', 'roll']) assert.ok(Math.abs(slow[key] - fast[key]) < 1e-9)
})
