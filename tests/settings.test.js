import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeSensitivity, readSettings, saveSettings } from '../src/general/settings.ts'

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
