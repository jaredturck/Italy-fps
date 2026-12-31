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

function dropTestSetup(options = {}) {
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
    propUrl: 'prop.glb',
    ...options,
  })
  return { scene, layout, manager }
}

async function killRidge(manager, scene, layout) {
  manager.update(0.1, layout.spawn)
  const npc = scene.getObjectByName('NPC_ridge')
  assert.ok(npc.visible)
  const camera = new THREE.PerspectiveCamera(65, 1, 0.08, 350)
  camera.position.copy(npc.position).add(new THREE.Vector3(0, 1.68, 3))
  camera.lookAt(npc.position.x, npc.position.y + 1.68, npc.position.z)
  const hit = manager.hitTest(camera, 10)
  assert.equal(hit?.zone, 'head')
  const settled = scene.children.length
  assert.equal(manager.applyHit(hit), true)
  assert.equal(manager.applyHit(hit), true)
  return { npc, settled }
}

test('a dead NPC leaves its gun: walking over it collects only when the reserve has room', async () => {
  let pickups = 0
  let accept = false
  const { scene, layout, manager } = dropTestSetup({
    onAmmoPickup: () => { pickups++; return accept },
  })
  await Promise.resolve()
  await Promise.resolve()
  const { npc, settled } = await killRidge(manager, scene, layout)
  assert.equal(scene.children.length, settled + 1)
  const dropAt = { x: npc.position.x, z: npc.position.z }
  for (let i = 0; i < 50; i++) manager.update(0.1, layout.spawn)
  assert.equal(scene.children.length, settled + 1)
  assert.equal(pickups, 0)
  manager.update(0.1, dropAt)
  assert.equal(pickups, 1)
  assert.equal(scene.children.length, settled + 1)
  accept = true
  manager.update(0.1, dropAt)
  assert.equal(scene.children.length, settled)
  manager.dispose()
})

test('aliveStates reports a killed NPC as dead until it respawns', async () => {
  const { scene, layout, manager } = dropTestSetup()
  await Promise.resolve()
  await Promise.resolve()
  manager.update(0.1, layout.spawn)
  assert.equal(manager.aliveStates().ridge, true)
  await killRidge(manager, scene, layout)
  assert.equal(manager.aliveStates().ridge, false)
  for (let i = 0; i < 90; i++) manager.update(0.1, layout.spawn)
  assert.equal(manager.aliveStates().ridge, true)
  manager.dispose()
})

test('disabling bots hides them and makes them unhittable until re-enabled', async () => {
  const { scene, layout, manager } = dropTestSetup()
  await Promise.resolve()
  await Promise.resolve()
  manager.update(0.1, layout.spawn)
  const npc = scene.getObjectByName('NPC_ridge')
  assert.ok(npc.visible)
  assert.equal(manager.aliveStates().ridge, true)
  manager.setEnabled(false)
  assert.equal(npc.visible, false)
  assert.ok(Object.values(manager.aliveStates()).every((alive) => alive === false))
  const camera = new THREE.PerspectiveCamera(65, 1, 0.08, 350)
  camera.position.copy(npc.position).add(new THREE.Vector3(0, 1.68, 3))
  camera.lookAt(npc.position.x, npc.position.y + 1.68, npc.position.z)
  assert.equal(manager.hitTest(camera, 10), null)
  manager.setEnabled(true)
  assert.equal(npc.visible, true)
  manager.dispose()
})

test('on Harmless, bots patrol past a player in plain sight and never fire', async () => {
  const scene = new THREE.Scene()
  let seed = 7
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  // A square of open ground with perfect visibility, so only the
  // difficulty setting can keep the peace.
  const vertices = [[0, 0], [30, 0], [30, 30], [0, 30]]
  const navigation = {
    vertices, mainIsland: 0, jumpHeight: 1,
    nearest: () => 0,
    route: (start, goal) => [{ point: vertices[goal], jump: false }],
    walkClear: () => true,
    visibleBetween: () => true,
    randomNode: (rand, from = -1) => (from < 0 ? 1 : (from + 1) % vertices.length),
  }
  let shots = 0
  const manager = createNpcManager(scene, navigation, '', {
    random,
    loadModel: async () => ({ scene: new THREE.Group() }),
    onPlayerDamage: () => { shots++ },
    onPlayerNearMiss: () => { shots++ },
  })
  await Promise.resolve()
  await Promise.resolve()
  manager.setDifficulty(0)
  manager.update(0.1, { x: 0, z: 0, speed: 0 })
  const npc = scene.getObjectByName('NPC_ridge')
  assert.ok(npc.visible)
  const spawnedAt = npc.position.clone()
  // Keep the player five metres in front of the bot, in plain sight.
  const front = () => ({
    x: npc.position.x + Math.sin(npc.rotation.y) * 5,
    z: npc.position.z + Math.cos(npc.rotation.y) * 5,
    speed: 0,
  })
  for (let i = 0; i < 30; i++) manager.update(0.1, front())
  assert.equal(shots, 0)
  // It never engaged: it just kept walking its patrol.
  assert.ok(npc.position.distanceTo(spawnedAt) > 1)
  // The same setup on Medium does start a fight, so the quiet above is
  // the difficulty, not the setup.
  manager.setDifficulty(0.5)
  for (let i = 0; i < 40; i++) manager.update(0.1, front())
  assert.ok(shots > 0)
  manager.dispose()
})

test('a dropped gun despawns after 20 seconds untouched', async () => {
  const { scene, layout, manager } = dropTestSetup()
  await Promise.resolve()
  await Promise.resolve()
  const { settled } = await killRidge(manager, scene, layout)
  assert.equal(scene.children.length, settled + 1)
  for (let i = 0; i < 199; i++) manager.update(0.1, layout.spawn)
  assert.equal(scene.children.length, settled + 1)
  for (let i = 0; i < 2; i++) manager.update(0.1, layout.spawn)
  assert.equal(scene.children.length, settled)
  manager.dispose()
})
