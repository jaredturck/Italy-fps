import test from 'node:test'
import assert from 'node:assert/strict'
import { createAmmoState, AMMO_CONFIG } from '../src/game/ammoState.js'
import { reloadPose } from '../src/game/reloadPose.js'

function finishReload(ammo) {
  let completed = false
  for (let i = 0; i < 40 && !completed; i++) completed = ammo.update(0.1)
  assert.equal(completed, true)
}

test('both weapons have independent three-magazine inventories', () => {
  const ammo = createAmmoState()
  for (const weapon of ['rifle', 'awp']) {
    assert.deepEqual(ammo.snapshot(weapon), { rounds: 30, magazines: 3, reloading: false })
    assert.equal(ammo.startReload(weapon), false)
  }
  assert.equal(ammo.fire('rifle'), true)
  assert.equal(ammo.snapshot('rifle').rounds, 29)
  assert.equal(ammo.snapshot('awp').rounds, 30)
})

test('empty magazines can reload and cannot fire during the animation', () => {
  const ammo = createAmmoState()
  for (let i = 0; i < 30; i++) assert.equal(ammo.fire('rifle'), true)
  assert.equal(ammo.fire('rifle'), false)
  assert.equal(ammo.snapshot('rifle').magazines, 2)
  assert.equal(ammo.startReload('rifle'), true)
  assert.equal(ammo.fire('rifle'), false)
  ammo.update(0.1)
  assert.ok(ammo.progress > 0 && ammo.progress < 1)
  finishReload(ammo)
  assert.deepEqual(ammo.snapshot('rifle'), { rounds: 30, magazines: 2, reloading: false })
  assert.equal(ammo.progress, null)
})

test('manual reload retains partial magazines and cancellation changes no ammunition', () => {
  const ammo = createAmmoState()
  for (let i = 0; i < 10; i++) ammo.fire('awp')
  assert.equal(ammo.startReload('awp'), true)
  ammo.update(0.1)
  assert.equal(ammo.cancelReload(), true)
  assert.equal(ammo.snapshot('awp').rounds, 20)
  assert.equal(ammo.startReload('awp'), true)
  finishReload(ammo)
  assert.equal(ammo.snapshot('awp').rounds, 30)
  assert.equal(ammo.snapshot('awp').magazines, 3)
  for (let i = 0; i < 30; i++) ammo.fire('awp')
  ammo.startReload('awp')
  finishReload(ammo)
  for (let i = 0; i < 30; i++) ammo.fire('awp')
  ammo.startReload('awp')
  finishReload(ammo)
  assert.equal(ammo.snapshot('awp').rounds, 20)
  for (let i = 0; i < 20; i++) ammo.fire('awp')
  assert.deepEqual(ammo.snapshot('awp'), { rounds: 0, magazines: 0, reloading: false })
  assert.equal(ammo.startReload('awp'), false)
})

test('reload animation leaves and returns to rest for both durations', () => {
  assert.ok(AMMO_CONFIG.awp.reloadSeconds > AMMO_CONFIG.rifle.reloadSeconds)
  assert.deepEqual(reloadPose(null), { dip: 0, travel: 0 })
  assert.deepEqual(reloadPose(0), { dip: 0, travel: 0 })
  assert.deepEqual(reloadPose(1), { dip: 0, travel: 0 })
  assert.deepEqual(reloadPose(0.5), { dip: 1, travel: 1 })
  assert.ok(reloadPose(0.2).travel > 0 && reloadPose(0.2).travel < 1)
  assert.ok(reloadPose(0.8).travel > 0 && reloadPose(0.8).travel < 1)
})
