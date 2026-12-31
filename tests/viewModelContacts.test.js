import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { viewModelContacts } from '../src/game/viewmodel/viewModelContacts.ts'

test('visual contacts follow the prop transform and reload motion', () => {
  const pivot = new THREE.Group()
  const prop = new THREE.Group()
  pivot.add(prop)
  prop.scale.setScalar(0.36)
  prop.rotation.y = -Math.PI / 2
  const before = viewModelContacts(prop, 'rifle')
  pivot.position.set(0.2, -0.1, 0.3)
  const after = viewModelContacts(prop, 'rifle')
  for (const side of ['L', 'R']) {
    assert.ok(after[side].wrist.distanceTo(before[side].wrist.clone().add(pivot.position)) < 1e-6)
    assert.ok(Math.abs(after[side].direction.length() - 1) < 1e-6)
  }
  const reload = viewModelContacts(prop, 'rifle', 1)
  assert.ok(reload.L.wrist.y < after.L.wrist.y)
  assert.ok(reload.R.wrist.distanceTo(after.R.wrist) < 1e-6)
  const aug = viewModelContacts(prop, 'aug')
  for (const side of ['L', 'R']) {
    assert.ok(Number.isFinite(aug[side].wrist.x + aug[side].wrist.y + aug[side].wrist.z))
    assert.ok(Math.abs(aug[side].direction.length() - 1) < 1e-6)
  }
})
