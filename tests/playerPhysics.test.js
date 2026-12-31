import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createCollisionWorld } from '../src/game/simulation/collisionWorld.ts'
import { createPlayerPhysics, PLAYER } from '../src/game/simulation/playerPhysics.ts'

const square = (x0, z0, x1, z1) => [[x0,z0],[x1,z0],[x1,z1],[x0,z1]]
const layout = {
  ground: square(-20,-20,20,20),
  solids: [{ polygon: square(2,-5,3,5), height: 3 }],
  circles: [{ x: -3, z: 0, radius: 1, height: 0.6 }],
  spawn: { x: 0, z: 0 },
}
const dt = 1 / 120
const run = (player, seconds, input = {}) => {
  for (let i = 0; i < Math.round(seconds / dt); i++) player.step(dt, input)
}
const playerAt = (data = layout) => createPlayerPhysics(createCollisionWorld(data))
const close = (a,b,tolerance = 0.001) => assert.ok(Math.abs(a-b) < tolerance, `${a} != ${b}`)

test('moves in all directions and normalizes diagonal speed', () => {
  const world = createCollisionWorld({ ...layout, solids: [], circles: [] })
  const straight = createPlayerPhysics(world)
  const diagonal = createPlayerPhysics(world)
  run(straight, 1, { forward: 1 })
  run(diagonal, 1, { forward: 1, side: 1 })
  close(straight.state.z, -PLAYER.speed)
  close(Math.hypot(diagonal.state.x, diagonal.state.z), PLAYER.speed)
  const rotated = createPlayerPhysics(world)
  run(rotated, 1, { forward: 1, yaw: Math.PI / 2 })
  close(rotated.state.x, -PLAYER.speed)
  close(rotated.state.z, 0)
})

test('sprinting increases speed while preserving diagonal normalization', () => {
  const player = createPlayerPhysics(createCollisionWorld({ ...layout, solids: [], circles: [] }))
  run(player, 1, { forward: 1, side: 1, sprint: true })
  close(Math.hypot(player.state.x, player.state.z), PLAYER.sprintSpeed)
  assert.ok(PLAYER.sprintSpeed > PLAYER.speed)
})

test('slides along a wall and stays inside the map', () => {
  const player = playerAt()
  run(player, 0.9, { side: 1, forward: 1 })
  assert.ok(player.state.x <= 2 - PLAYER.radius + 0.01)
  assert.ok(player.state.z < -2)
  run(player, 20, { forward: 1 })
  assert.ok(player.state.z >= -20 + PLAYER.radius)
})

test('jump rises, lands, and cannot jump again in midair', () => {
  const player = playerAt()
  player.step(dt, { jump: true })
  assert.equal(player.state.grounded, false)
  run(player, 0.25)
  const y = player.state.y
  assert.ok(y > 0.8)
  player.step(dt, { jump: true })
  assert.ok(player.state.velocityY < 3)
  run(player, 1)
  close(player.state.y, 0)
  assert.equal(player.state.grounded, true)
})

test('lands on a low object and falls off its edge', () => {
  const player = playerAt({ ...layout, spawn: { x: -3, z: 0 } })
  player.step(dt, { jump: true })
  run(player, 1)
  close(player.state.y, 0.6)
  assert.equal(player.state.grounded, true)
  run(player, 1, { forward: 1 })
  close(player.state.y, 0)
})

test('blocks a circle and detects an overhead collider', () => {
  const world = createCollisionWorld({
    ...layout,
    circles: [{ x: 0, z: -2, radius: 0.5, height: 2 }, { x: 0, z: 0, radius: 1, bottom: 2, height: 3 }],
  })
  assert.equal(world.canOccupy(0, 0, -1.5, PLAYER.radius, PLAYER.height), false)
  const result = world.resolveVertical(0, 0, 0, 0.5, PLAYER.radius, PLAYER.height)
  assert.equal(result.hitCeiling, true)
  close(result.y, 2 - PLAYER.height)
})

test('the actual map has a valid spawn and height for every collider', () => {
  const actual = JSON.parse(readFileSync(new URL('../src/game/data/map-layout.json', import.meta.url), 'utf8'))
  assert.ok([...actual.solids, ...actual.circles].every((c) => c.height > (c.bottom ?? 0)))
  const world = createCollisionWorld(actual)
  assert.equal(world.canOccupy(actual.spawn.x, 0, actual.spawn.z, PLAYER.radius, PLAYER.height), true)
})
