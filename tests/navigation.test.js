import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createNavigation } from '../src/game/simulation/navigation.ts'
import { createCollisionWorld } from '../src/game/simulation/collisionWorld.ts'

const mesh = JSON.parse(readFileSync(new URL('../src/game/data/navmesh.json', import.meta.url)))
const layout = JSON.parse(readFileSync(new URL('../src/game/data/map-layout.json', import.meta.url)))

test('baked navigation vertices and jump arcs have collision clearance', () => {
  const world = createCollisionWorld(layout)
  for (const [x, z] of mesh.vertices) assert.ok(world.canOccupy(x, 0, z, mesh.radius, mesh.height))
  assert.ok(mesh.triangles.length > 1000)
  assert.ok(mesh.jumpLinks.length > 0)
  for (const [a, b] of mesh.jumpLinks) {
    const [x0, z0] = mesh.vertices[a], [x1, z1] = mesh.vertices[b]
    for (let i = 0; i <= 30; i++) {
      const t = i / 30
      assert.ok(world.canOccupy(x0 + (x1 - x0) * t, 4 * mesh.jumpHeight * t * (1 - t), z0 + (z1 - z0) * t, mesh.radius, mesh.height))
    }
  }
})

test('A* repeatedly connects random destinations and keeps jump links', () => {
  const nav = createNavigation(mesh, layout)
  let node = nav.randomNode(() => 0.35)
  for (let i = 0; i < 30; i++) {
    const goal = nav.randomNode(() => ((i * 37 + 19) % 97) / 97, node, 8)
    const path = nav.route(node, goal)
    assert.ok(path.length)
    assert.deepEqual(path.at(-1).point, mesh.vertices[goal])
    let previous = mesh.vertices[node]
    for (const step of path) {
      if (!step.jump) assert.ok(nav.walkClear(previous, step.point))
      previous = step.point
    }
    node = goal
  }
  assert.ok(mesh.jumpLinks.some(([a, b]) => nav.route(a, b).some((step) => step.jump)))
})
