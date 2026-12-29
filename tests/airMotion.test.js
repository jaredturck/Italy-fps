import test from 'node:test'
import assert from 'node:assert/strict'
import { createAirMotion } from '../src/game/simulation/airMotion.ts'

test('jump motion responds to ascent, descent and landing, then settles', () => {
  const motion = createAirMotion()
  assert.equal(motion.update(true, 0, 1 / 60).y, 0)
  let frame
  for (let i = 0; i < 8; i++) frame = motion.update(false, 6, 1 / 60)
  assert.ok(frame.y < -0.03)
  for (let i = 0; i < 20; i++) frame = motion.update(false, -6, 1 / 60)
  assert.ok(frame.y > 0.03)
  let lowest = 1
  for (let i = 0; i < 12; i++) {
    frame = motion.update(true, 0, 1 / 60)
    lowest = Math.min(lowest, frame.y)
  }
  assert.ok(lowest < -0.02)
  for (let i = 0; i < 180; i++) frame = motion.update(true, 0, 1 / 60)
  assert.deepEqual(frame, { y: 0, pitch: 0 })
})
