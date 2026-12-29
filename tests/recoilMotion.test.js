import test from 'node:test'
import assert from 'node:assert/strict'
import { createRecoilMotion } from '../src/game/simulation/recoilMotion.ts'

test('aimed kicks are smaller and the AWP has the larger game animation', () => {
  function kick(weapon, aimed) {
    const recoil = createRecoilMotion(() => 0.5)
    const settle = recoil.fire(weapon, aimed)
    let peak = 0
    for (let i = 0; i < 30; i++) peak = Math.max(peak, recoil.update(1 / 120).pitch)
    return { peak, settle }
  }
  const rifleHip = kick('rifle', false)
  const rifleAim = kick('rifle', true)
  const awpHip = kick('awp', false)
  const awpAim = kick('awp', true)
  assert.ok(rifleHip.peak > rifleAim.peak)
  assert.ok(awpHip.peak > awpAim.peak)
  assert.ok(awpHip.peak > rifleHip.peak)
  assert.ok(awpAim.peak > rifleAim.peak)
  assert.ok(rifleAim.settle.pitch > 0)
})

test('kick varies sideways, decays, and resets', () => {
  const left = createRecoilMotion(() => 0.1)
  const right = createRecoilMotion(() => 0.9)
  assert.ok(left.fire('rifle', false).yaw < 0)
  assert.ok(right.fire('rifle', false).yaw > 0)
  let motion
  for (let i = 0; i < 240; i++) motion = left.update(1 / 120)
  assert.ok(Math.abs(motion.pitch) < 1e-12)
  assert.ok(Math.abs(motion.yaw) < 1e-12)
  right.reset()
  assert.deepEqual(right.update(0), { pitch: 0, yaw: 0 })
})

test('spring response is independent of render rate', () => {
  function sample(fps) {
    const recoil = createRecoilMotion(() => 0.8)
    recoil.fire('awp', true)
    let state
    for (let i = 0; i < fps / 2; i++) state = recoil.update(1 / fps)
    return state
  }
  const slow = sample(30)
  const fast = sample(120)
  assert.ok(Math.abs(slow.pitch - fast.pitch) < 1e-12)
  assert.ok(Math.abs(slow.yaw - fast.yaw) < 1e-12)
})
