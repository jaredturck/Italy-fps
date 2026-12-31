import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createViewModelPose, PROP_SCALE, SIGHT_HEIGHT, REAR_SIGHT_X, REAR_SIGHT_DEPTH } from '../src/game/viewmodel/viewModelPose.ts'

test('aim aligns both visual sight anchors with the camera center', () => {
  const pose = createViewModelPose()
  let frame
  for (let i = 0; i < 120; i++) frame = pose.update(4.2 / 60, true, 1 / 60, true, 16 / 9)
  for (const x of [REAR_SIGHT_X, -1.385]) {
    const point = new THREE.Vector3(x, SIGHT_HEIGHT, 0)
      .multiplyScalar(PROP_SCALE)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), frame.modelYaw)
      .applyEuler(new THREE.Euler(frame.pitch, 0, frame.roll))
      .add(new THREE.Vector3(frame.x, frame.y, frame.z))
    assert.ok(Math.abs(point.x) < 1e-8)
    assert.ok(Math.abs(point.y) < 1e-8)
    assert.ok(point.z < 0)
    if (x === REAR_SIGHT_X) assert.ok(Math.abs(point.z + REAR_SIGHT_DEPTH) < 1e-8)
  }
})

test('releasing aim smoothly returns to the right-hand resting pose', () => {
  const pose = createViewModelPose()
  let frame
  for (let i = 0; i < 120; i++) frame = pose.update(0, true, 1 / 60, true, 16 / 9)
  const first = pose.update(0, true, 1 / 60, false, 16 / 9)
  assert.ok(first.x > frame.x && first.x < 0.28)
  for (let i = 0; i < 120; i++) frame = pose.update(0, true, 1 / 60, false, 16 / 9)
  assert.equal(frame.x, 0.28)
  assert.equal(frame.z, -0.62)
})

test('sprinting carries the gun across the chest and firing snaps it forward', () => {
  const pose = createViewModelPose()
  let frame
  for (let i = 0; i < 120; i++) frame = pose.update(7 / 60, true, 1 / 60, false, 16 / 9, 0, true)
  assert.ok(frame.sprint > 0.99)
  assert.ok(frame.modelYaw > -1.0)
  assert.ok(frame.x < 0.1)
  pose.notifyFire()
  frame = pose.update(7 / 60, true, 1 / 60, false, 16 / 9, 0, true)
  assert.ok(frame.sprint < 0.9)
  for (let i = 0; i < 120; i++) frame = pose.update(7 / 60, true, 1 / 60, false, 16 / 9, 0, true)
  assert.ok(frame.sprint > 0.99)
})
