import test from 'node:test'
import assert from 'node:assert/strict'
import { createSprayMotion, RIFLE_PATTERN, spreadToNdc } from '../src/game/simulation/sprayMotion.ts'

test('the full pattern has 30 points, rises and changes direction', () => {
  assert.equal(RIFLE_PATTERN.length, 30)
  const motion = createSprayMotion(() => 0.5)
  let shot
  for (let i = 0; i < 30; i++) {
    shot = motion.fire()
    assert.equal(shot.pitch, RIFLE_PATTERN[i][1])
    assert.ok(Math.abs(shot.yaw + RIFLE_PATTERN[i][0]) < 1e-12)
    assert.ok(Math.hypot(shot.spreadX, shot.spreadY) < 0.005)
  }
  assert.ok(shot.pitch > 0)
  assert.ok(RIFLE_PATTERN.some(([x]) => x < 0))
  assert.ok(RIFLE_PATTERN.some(([x]) => x > 0))
})

test('spread varies independently and the camera recovers after a pause', () => {
  const left = createSprayMotion(() => 0.1).fire()
  const right = createSprayMotion(() => 0.9).fire()
  assert.notDeepEqual([left.spreadX, left.spreadY], [right.spreadX, right.spreadY])
  const motion = createSprayMotion(() => 0.5)
  for (let i = 0; i < 20; i++) motion.fire()
  const before = motion.update(0.1)
  for (let i = 0; i < 8; i++) motion.update(0.1)
  assert.ok(before.pitch > 0)
  assert.equal(motion.index, 0)
  assert.equal(motion.fire().pitch, 0)
})

test('screen offsets account for field of view and aspect', () => {
  const square = spreadToNdc(0.01, 0.01, 65, 1)
  const wide = spreadToNdc(0.01, 0.01, 65, 2)
  assert.equal(wide.x, square.x / 2)
  assert.equal(wide.y, square.y)
})
