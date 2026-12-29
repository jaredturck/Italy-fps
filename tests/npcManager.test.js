import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { createNavigation } from '../src/game/simulation/navigation.ts'
import { createNpcManager } from '../src/game/scene/npcManager.ts'
import { createHealth, damageForZone } from '../src/game/simulation/health.ts'

test('health uses distinct zones and clamps at zero', () => {
  const health = createHealth()
  health.apply('head')
  assert.equal(health.value, 25)
  health.apply('body')
  assert.equal(health.value, 0)
  assert.equal(health.apply('body'), false)
  health.reset()
  for (let i = 0; i < 6; i++) health.apply('foot')
  assert.equal(health.value, 10)
  health.apply('leg')
  assert.equal(health.alive, false)
})

test('the sniper uses its own game damage values', () => {
  for (const zone of ['head', 'body']) {
    const health = createHealth()
    health.apply(zone, 'awp')
    assert.equal(health.value, 0)
  }
  for (const zone of ['leg', 'foot']) {
    const health = createHealth()
    health.apply(zone, 'awp')
    assert.equal(health.value, 20)
    assert.equal(health.alive, true)
  }
  assert.equal(damageForZone('head', 'rifle'), 100)
  assert.equal(damageForZone('body', 'rifle'), 34)
  assert.equal(damageForZone('leg', 'rifle'), 20)
  assert.equal(damageForZone('foot', 'rifle'), 20)
  for (const [zone, shots] of [['head', 1], ['body', 3], ['leg', 5], ['foot', 5]]) {
    const health = createHealth()
    for (let i = 1; i < shots; i++) health.apply(zone, 'rifle')
    assert.equal(health.alive, true)
    health.apply(zone, 'rifle')
    assert.equal(health.alive, false)
  }
})

test('NPCs spawn, walk, accept visible hits and respawn', async () => {
  const mesh = JSON.parse(readFileSync(new URL('../src/game/data/navmesh.json', import.meta.url)))
  const layout = JSON.parse(readFileSync(new URL('../src/game/data/map-layout.json', import.meta.url)))
  const nav = createNavigation(mesh, layout)
  const scene = new THREE.Scene()
  let seed = 42
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const manager = createNpcManager(scene, nav, '', {
    random,
    loadModel: async () => ({ scene: new THREE.Group() }),
  })
  await Promise.resolve()
  manager.update(0.1, layout.spawn)
  const npc = scene.getObjectByName('NPC_ridge')
  assert.ok(npc.visible)
  const start = npc.position.clone()
  for (let i = 0; i < 10; i++) manager.update(0.1, layout.spawn)
  assert.ok(npc.position.distanceTo(start) > 0.5)
  const camera = new THREE.PerspectiveCamera(65, 1, 0.08, 350)
  camera.position.copy(npc.position).add(new THREE.Vector3(0, 1.68, 3))
  camera.lookAt(npc.position.x, npc.position.y + 1.68, npc.position.z)
  assert.equal(manager.hitTest(camera, 1), null)
  camera.position.x += 0.145
  camera.lookAt(npc.position.x + 0.145, npc.position.y + 1.68, npc.position.z)
  assert.equal(manager.hitTest(camera, 10)?.zone, 'head')
  camera.position.x -= 0.145
  camera.lookAt(npc.position.x, npc.position.y + 1.68, npc.position.z)
  const hit = manager.hitTest(camera, 10)
  assert.equal(hit?.zone, 'head')
  assert.equal(manager.applyHit(hit), true)
  assert.equal(manager.applyHit(hit), true)
  assert.equal(manager.applyHit(hit), false)
  for (let i = 0; i < 81; i++) manager.update(0.1, layout.spawn)
  assert.equal(npc.visible, false)
  manager.update(0.1, layout.spawn)
  assert.equal(npc.visible, true)
  manager.dispose()
  assert.equal(scene.children.length, 0)
})
