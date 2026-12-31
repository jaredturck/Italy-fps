import test from 'node:test'
import assert from 'node:assert/strict'
import { createSprayMotion, movementBloom, movementSpreadScale, RIFLE_PATTERN, spreadToNdc } from '../src/game/simulation/sprayMotion.ts'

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

test('movement scales the whole pattern, and the AWP blooms only when moving', () => {
  assert.equal(movementSpreadScale(true, false, true), 1)
  assert.equal(movementSpreadScale(true, false, false), 0.25)
  assert.equal(movementSpreadScale(true, true, true), 2.5)
  assert.equal(movementSpreadScale(false, false, false), 5)
  assert.equal(movementSpreadScale(false, true, true), 5)
  const plain = createSprayMotion(() => 0.5)
  const scaled = createSprayMotion(() => 0.5)
  let a
  let b
  for (let i = 0; i < 10; i++) { a = plain.fire(); b = scaled.fire(2.5) }
  assert.ok(Math.abs(b.pitch - a.pitch * 2.5) < 1e-12)
  assert.ok(Math.abs(b.yaw - a.yaw * 2.5) < 1e-12)
  assert.ok(Math.abs(Math.hypot(b.spreadX, b.spreadY) - Math.hypot(a.spreadX, a.spreadY) * 2.5) < 1e-12)
  assert.deepEqual(movementBloom(1, () => 0.5), { x: 0, y: 0 })
  const bloom = movementBloom(5, () => 0.25)
  assert.ok(Math.abs(Math.hypot(bloom.x, bloom.y) - 4 * 0.004 * 0.5) < 1e-12)
})

test('landing mid-spray restores normal spread without resetting the pattern', () => {
  const motion = createSprayMotion(() => 0.5)
  let shot
  for (let i = 0; i < 5; i++) shot = motion.fire(5)
  assert.ok(Math.abs(shot.pitch - RIFLE_PATTERN[4][1] * 5) < 1e-12)
  shot = motion.fire(1)
  assert.equal(motion.index, 6)
  assert.ok(Math.abs(shot.pitch - RIFLE_PATTERN[5][1]) < 1e-12)
  const offset = motion.update(0.016, 1)
  assert.ok(Math.abs(offset.pitch - RIFLE_PATTERN[5][1]) < 1e-12)
})

test('screen offsets account for field of view and aspect', () => {
  const square = spreadToNdc(0.01, 0.01, 65, 1)
  const wide = spreadToNdc(0.01, 0.01, 65, 2)
  assert.equal(wide.x, square.x / 2)
  assert.equal(wide.y, square.y)
})
