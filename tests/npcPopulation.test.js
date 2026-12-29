import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createNpcManager } from '../src/game/scene/npcManager.ts'

test('five independently named NPCs spawn using available character models', async () => {
  const scene = new THREE.Scene()
  let next = 0
  const urls = []
  const navigation = {
    vertices: Array.from({ length: 5 }, (_, i) => [i * 10, 0]),
    randomNode: (_, from) => from === undefined && next < 5 ? next++ : -1,
    route: () => [],
  }
  const manager = createNpcManager(scene, navigation, '/characters/', {
    random: () => 0.5,
    loadModel: async (url) => {
      urls.push(url)
      return { scene: new THREE.Group() }
    },
  })
  await Promise.resolve()
  manager.update(0, { x: 100, z: 100 })
  for (const name of ['ridge', 'dune', 'slate', 'cinder', 'vale']) {
    assert.equal(scene.getObjectByName('NPC_' + name)?.visible, true)
  }
  assert.equal(urls.length, 5)
  assert.ok(urls.every((url) => /\/(ridge|dune|slate)\.glb$/.test(url)))
  manager.dispose()
  assert.equal(scene.children.length, 0)
})
