import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeBotDifficulty, normalizeSensitivity, readSettings, saveSettings } from '../src/general/settings.ts'

test('sensitivity is bounded, persisted and recovers from unavailable storage', () => {
  let value
  const storage = { getItem: () => value, setItem: (_, next) => { value = next } }
  assert.equal(readSettings(storage).sensitivity, 1)
  assert.equal(normalizeSensitivity(-10), 0.25)
  assert.equal(normalizeSensitivity(99), 2.5)
  saveSettings(storage, { sensitivity: 1.35 })
  assert.equal(readSettings(storage).sensitivity, 1.35)
  const broken = { getItem() { throw Error() }, setItem() { throw Error() } }
  assert.equal(readSettings(broken).sensitivity, 1)
  assert.doesNotThrow(() => saveSettings(broken, { sensitivity: 2 }))
  assert.equal(readSettings({ getItem: () => 'invalid' }).sensitivity, 1)
})

test('bot difficulty defaults to medium and persists', () => {
  let value
  const storage = { getItem: () => value, setItem: (_, next) => { value = next } }
  assert.equal(readSettings(storage).botDifficulty, 50)
  assert.equal(normalizeBotDifficulty(-20), 0)
  assert.equal(normalizeBotDifficulty(240), 100)
  assert.equal(normalizeBotDifficulty(Number.NaN), 50)
  saveSettings(storage, { sensitivity: 1, botsEnabled: true, botDifficulty: 80 })
  assert.equal(readSettings(storage).botDifficulty, 80)
  saveSettings(storage, { sensitivity: 1, botsEnabled: true, botDifficulty: 10 })
  assert.equal(readSettings(storage).botDifficulty, 10)
})

test('the bots toggle defaults on and persists alongside sensitivity', () => {
  let value
  const storage = { getItem: () => value, setItem: (_, next) => { value = next } }
  assert.equal(readSettings(storage).botsEnabled, true)
  saveSettings(storage, { sensitivity: 1, botsEnabled: false })
  assert.equal(readSettings(storage).botsEnabled, false)
  assert.equal(readSettings(storage).sensitivity, 1)
  saveSettings(storage, { sensitivity: 2, botsEnabled: true })
  assert.equal(readSettings(storage).botsEnabled, true)
  assert.equal(readSettings(storage).sensitivity, 2)
})
