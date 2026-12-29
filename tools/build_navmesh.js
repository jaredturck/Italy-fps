import { readFileSync, writeFileSync } from 'node:fs'
import { createCollisionWorld } from '../src/game/simulation/collisionWorld.ts'

// Bake a clearance-aware triangulated navigation surface from the map layout.
const layout = JSON.parse(readFileSync(new URL('../src/game/data/map-layout.json', import.meta.url)))
const world = createCollisionWorld(layout)
const spacing = 0.85
const radius = 0.34
const height = 1.75
const jumpHeight = 1.15
const xs = layout.ground.map(([x]) => x)
const zs = layout.ground.map(([, z]) => z)
const minX = Math.floor(Math.min(...xs) / spacing) * spacing
const minZ = Math.floor(Math.min(...zs) / spacing) * spacing
const columns = Math.ceil((Math.max(...xs) - minX) / spacing) + 1
const rows = Math.ceil((Math.max(...zs) - minZ) / spacing) + 1
const grid = Array.from({ length: rows }, () => Array(columns).fill(-1))
const vertices = []
const round = (n) => Math.round(n * 1000) / 1000
for (let row = 0; row < rows; row++) {
  for (let col = 0; col < columns; col++) {
    const x = round(minX + col * spacing)
    const z = round(minZ + row * spacing)
    if (!world.canOccupy(x, 0, z, radius, height)) continue
    grid[row][col] = vertices.length
    vertices.push([x, z])
  }
}

function clearSegment(a, b, jumping = false) {
  const [x0, z0] = vertices[a]
  const [x1, z1] = vertices[b]
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (jumping ? 0.035 : 0.12)))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const y = jumping ? 4 * jumpHeight * t * (1 - t) : 0
    if (!world.canOccupy(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, radius + (jumping ? 0.025 : 0), height)) return false
  }
  return true
}

const triangles = []
const walkEdges = new Map()
function walk(a, b) {
  if (a < 0 || b < 0) return false
  const key = a < b ? `${a}:${b}` : `${b}:${a}`
  if (!walkEdges.has(key)) walkEdges.set(key, clearSegment(a, b))
  return walkEdges.get(key)
}
function triangle(a, b, c) {
  if (walk(a, b) && walk(b, c) && walk(c, a)) {
    triangles.push([a, b, c])
    return true
  }
  return false
}
for (let row = 0; row < rows - 1; row++) {
  for (let col = 0; col < columns - 1; col++) {
    const a = grid[row][col], b = grid[row][col + 1]
    const c = grid[row + 1][col], d = grid[row + 1][col + 1]
    triangle(a, c, b)
    triangle(b, c, d)
  }
}

const used = new Set(triangles.flat())
const jumpLinks = []
// Off-surface links cross low obstacles only when the full arc has clearance.
for (let row = 0; row < rows; row++) {
  for (let col = 0; col < columns; col++) {
    const a = grid[row][col]
    if (!used.has(a)) continue
    for (const [dr, dc] of [[0, 2], [0, 3], [2, 0], [3, 0], [2, 2], [2, -2]]) {
      const b = grid[row + dr]?.[col + dc] ?? -1
      if (!used.has(b)) continue
      if (!clearSegment(a, b) && clearSegment(a, b, true)) jumpLinks.push([a, b])
    }
  }
}
const output = { version: 1, radius, height, jumpHeight, vertices, triangles, jumpLinks }
writeFileSync(new URL('../src/game/data/navmesh.json', import.meta.url), JSON.stringify(output))
console.log(`Baked ${vertices.length} vertices, ${triangles.length} triangles and ${jumpLinks.length} jump links.`)
