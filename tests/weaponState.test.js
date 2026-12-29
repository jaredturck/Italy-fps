import test from 'node:test'
import assert from 'node:assert/strict'
import { createWeaponState, scopeFov, SCOPE_ZOOMS, BASE_FOV } from '../src/game/simulation/weaponState.ts'

test('AWP clicks cycle through both zoom levels and back to hip view', () => {
  assert.deepEqual(SCOPE_ZOOMS, [1, 2.5, 10])
  const changes = []
  const weapons = createWeaponState((state) => changes.push(state))
  weapons.switchWeapon()
  assert.equal(weapons.weapon, 'awp')
  for (const level of [1, 2, 0]) {
    weapons.secondaryDown()
    weapons.secondaryUp()
    assert.equal(weapons.scopeLevel, level)
    assert.equal(weapons.zoom, SCOPE_ZOOMS[level])
  }
  assert.deepEqual(changes.map((state) => state.scopeLevel), [0, 1, 2, 0])
})

test('switching weapons clears scope and rifle hold state', () => {
  const weapons = createWeaponState()
  weapons.secondaryDown()
  assert.equal(weapons.aiming, true)
  weapons.switchWeapon()
  assert.equal(weapons.aiming, false)
  weapons.secondaryDown()
  weapons.secondaryDown()
  weapons.switchWeapon()
  assert.equal(weapons.weapon, 'rifle')
  assert.equal(weapons.scopeLevel, 0)
  weapons.switchWeapon()
  assert.equal(weapons.scopeLevel, 0)
})

test('clearing held input preserves a toggled scope', () => {
  const weapons = createWeaponState()
  weapons.switchWeapon()
  weapons.secondaryDown()
  weapons.clearHeld()
  assert.equal(weapons.scopeLevel, 1)
  weapons.switchWeapon()
  weapons.secondaryDown()
  weapons.clearHeld()
  assert.equal(weapons.aiming, false)
})

test('scope FOV produces the configured angular magnification', () => {
  const tangent = (degrees) => Math.tan(degrees * Math.PI / 360)
  for (const zoom of SCOPE_ZOOMS) {
    assert.ok(Math.abs(tangent(BASE_FOV) / tangent(scopeFov(zoom)) - zoom) < 1e-10)
  }
})
