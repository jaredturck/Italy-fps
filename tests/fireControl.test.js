import test from 'node:test'
import assert from 'node:assert/strict'
import { createFireControl, RIFLE_SHOT_INTERVAL } from '../src/game/simulation/fireControl.ts'

test('a tap fires once and release stops repeat', () => {
  const shots = []
  const control = createFireControl((shot) => { shots.push(shot) })
  control.press(() => ({ weapon: 'rifle' }))
  control.release()
  for (let i = 0; i < 30; i++) control.update(0.1)
  assert.equal(shots.length, 1)
})

test('holding repeats at the same cadence across frame rates and stops when unavailable', () => {
  function count(fps) {
    let shots = 0
    const control = createFireControl(() => {
      if (shots === 30) return false
      shots++
    })
    control.press(() => ({ weapon: 'rifle' }))
    for (let i = 0; i < fps * 4; i++) control.update(1 / fps)
    return shots
  }
  assert.equal(count(30), 30)
  assert.equal(count(120), 30)
  assert.ok(RIFLE_SHOT_INTERVAL > 0)
})

test('the AUG also repeats while held', () => {
  let shots = 0
  const control = createFireControl(() => { shots++ })
  control.press(() => ({ weapon: 'aug' }))
  for (let i = 0; i < 10; i++) control.update(0.1)
  assert.ok(shots > 3)
  control.release()
})

test('the sniper does not repeat and switching away from the rifle stops repeat', () => {
  let shots = 0
  let weapon = 'awp'
  const control = createFireControl(() => { shots++ })
  control.press(() => ({ weapon }))
  control.update(0.1)
  control.update(0.1)
  assert.equal(shots, 1)
  control.release()
  weapon = 'rifle'
  control.press(() => ({ weapon }))
  weapon = 'awp'
  control.update(0.1)
  control.update(0.1)
  assert.equal(shots, 2)
})
