import { createCollisionWorld } from './collisionWorld.js'

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

class MinHeap {
  values = []
  push(item) {
    const a = this.values
    let i = a.length
    a.push(item)
    while (i > 0) {
      const p = (i - 1) >> 1
      if (a[p].score <= item.score) break
      a[i] = a[p]
      i = p
    }
    a[i] = item
  }
  pop() {
    const a = this.values
    const first = a[0]
    const last = a.pop()
    if (!a.length) return first
    let i = 0
    while (i * 2 + 1 < a.length) {
      let child = i * 2 + 1
      if (child + 1 < a.length && a[child + 1].score < a[child].score) child++
      if (a[child].score >= last.score) break
      a[i] = a[child]
      i = child
    }
    a[i] = last
    return first
  }
}

export function createNavigation(mesh, layout) {
  const world = createCollisionWorld(layout)
  const vertices = mesh.vertices
  const edges = vertices.map(() => new Map())
  function connect(a, b, jump = false) {
    const cost = distance(vertices[a], vertices[b]) * (jump ? 1.3 : 1)
    edges[a].set(b, { cost, jump })
    edges[b].set(a, { cost, jump })
  }
  for (const [a, b, c] of mesh.triangles) {
    connect(a, b)
    connect(b, c)
    connect(c, a)
  }
  for (const [a, b] of mesh.jumpLinks) connect(a, b, true)
  const component = new Int32Array(vertices.length).fill(-1)
  const islands = []
  for (let i = 0; i < vertices.length; i++) {
    if (component[i] !== -1 || !edges[i].size) continue
    const id = islands.length, members = [], stack = [i]
    component[i] = id
    while (stack.length) {
      const node = stack.pop()
      members.push(node)
      for (const next of edges[node].keys()) {
        if (component[next] !== -1) continue
        component[next] = id
        stack.push(next)
      }
    }
    islands.push(members)
  }
  const mainIsland = islands.reduce((best, island, i) => island.length > islands[best].length ? i : best, 0)
  function nearest(x, z, island = mainIsland) {
    let best = -1, min = Infinity
    for (const i of islands[island] ?? []) {
      const d = Math.hypot(vertices[i][0] - x, vertices[i][1] - z)
      if (d < min) { best = i; min = d }
    }
    return best
  }
  function walkClear(a, b) {
    const steps = Math.max(1, Math.ceil(distance(a, b) / 0.18))
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      if (!world.canOccupy(a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t, mesh.radius, mesh.height)) return false
    }
    return true
  }
  function route(start, goal) {
    if (start < 0 || goal < 0 || component[start] !== component[goal]) return []
    const costs = new Float64Array(vertices.length).fill(Infinity)
    const previous = new Int32Array(vertices.length).fill(-1)
    const open = new MinHeap()
    costs[start] = 0
    open.push({ node: start, cost: 0, score: distance(vertices[start], vertices[goal]) })
    while (open.values.length) {
      const { node, cost } = open.pop()
      if (cost > costs[node]) continue
      if (node === goal) break
      for (const [next, edge] of edges[node]) {
        const nextCost = cost + edge.cost
        if (nextCost >= costs[next]) continue
        costs[next] = nextCost
        previous[next] = node
        open.push({ node: next, cost: nextCost, score: nextCost + distance(vertices[next], vertices[goal]) })
      }
    }
    if (!Number.isFinite(costs[goal])) return []
    const nodes = []
    for (let n = goal; n !== -1; n = previous[n]) nodes.push(n)
    nodes.reverse()
    // Smooth only contiguous walking segments. Preserve every jump link.
    const result = []
    for (let i = 0; i < nodes.length - 1;) {
      let j = i + 1
      const jump = edges[nodes[i]].get(nodes[j]).jump
      if (!jump) {
        for (let k = j + 1; k < nodes.length; k++) {
          if (edges[nodes[k - 1]].get(nodes[k]).jump || distance(vertices[nodes[i]], vertices[nodes[k]]) > 4) break
          if (walkClear(vertices[nodes[i]], vertices[nodes[k]])) j = k
        }
      }
      result.push({ point: vertices[nodes[j]], jump })
      i = j
    }
    return result
  }
  return {
    vertices, mainIsland, nearest, route, walkClear, jumpHeight: mesh.jumpHeight,
    // Visibility through the collision layout, at character eye height.
    visibleBetween(a, b) {
      const length = Math.hypot(b.x - a.x, b.z - a.z)
      const steps = Math.max(1, Math.ceil(length / 0.25))
      for (let i = 1; i < steps; i++) {
        const t = i / steps
        const x = a.x + (b.x - a.x) * t
        const z = a.z + (b.z - a.z) * t
        const y = a.y + (b.y - a.y) * t
        if (!world.canOccupy(x, y, z, 0.04, 0.04)) return false
      }
      return true
    },
    randomNode(random = Math.random, from = -1, minDistance = 0) {
      const id = from >= 0 ? component[from] : mainIsland
      const candidates = (islands[id] ?? []).filter((i) => from < 0 || distance(vertices[i], vertices[from]) >= minDistance)
      return candidates.length ? candidates[Math.floor(random() * candidates.length)] : from
    },
  }
}
