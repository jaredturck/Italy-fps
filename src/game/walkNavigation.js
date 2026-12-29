import layout from '../data/map-layout.json'

function inside(x, z, polygon) {
  let result = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, zi] = polygon[i]
    const [xj, zj] = polygon[j]
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) result = !result
  }
  return result
}

function edgeDistance(x, z, polygon) {
  let closest = Infinity
  for (let i = 0; i < polygon.length; i++) {
    const [ax, az] = polygon[i]
    const [bx, bz] = polygon[(i + 1) % polygon.length]
    const dx = bx - ax
    const dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    closest = Math.min(closest, Math.hypot(x - ax - t * dx, z - az - t * dz))
  }
  return closest
}

function canStand(x, z, radius = 0.3) {
  if (!inside(x, z, layout.ground) || edgeDistance(x, z, layout.ground) < radius) return false
  if (layout.solids.some((p) => inside(x, z, p) || edgeDistance(x, z, p) < radius)) return false
  return !layout.circles.some((c) => Math.hypot(x - c.x, z - c.z) < radius + c.radius)
}

export function createWalkNavigation(canvas, camera) {
  const keys = new Set()
  let pointer = null
  let yaw = 0
  let pitch = -0.045
  camera.position.set(layout.spawn.x, 1.68, layout.spawn.z)
  camera.rotation.order = 'YXZ'
  camera.rotation.set(pitch, yaw, 0)

  const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'])
  function keydown(event) {
    if (movementKeys.has(event.code)) {
      event.preventDefault()
      keys.add(event.code)
    }
  }
  function keyup(event) { keys.delete(event.code) }
  function blur() { keys.clear(); pointer = null }
  function down(event) {
    if (event.button !== 0) return
    canvas.focus({ preventScroll: true })
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY }
    canvas.setPointerCapture(event.pointerId)
  }
  function move(event) {
    if (!pointer || event.pointerId !== pointer.id) return
    yaw -= (event.clientX - pointer.x) * 0.003
    pitch = Math.max(-1.35, Math.min(1.35, pitch - (event.clientY - pointer.y) * 0.003))
    pointer.x = event.clientX
    pointer.y = event.clientY
    camera.rotation.set(pitch, yaw, 0)
  }
  function up(event) {
    if (pointer?.id === event.pointerId) pointer = null
  }
  canvas.addEventListener('keydown', keydown)
  canvas.addEventListener('keyup', keyup)
  canvas.addEventListener('blur', blur)
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('lostpointercapture', up)
  window.addEventListener('blur', blur)

  return {
    update(delta) {
      const forward = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'))
      const side = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'))
      if (!forward && !side) return
      const scale = 3.4 * Math.min(delta, 0.05) / Math.hypot(forward, side)
      const dx = (side * Math.cos(yaw) - forward * Math.sin(yaw)) * scale
      const dz = (-side * Math.sin(yaw) - forward * Math.cos(yaw)) * scale
      const x = camera.position.x
      const z = camera.position.z
      if (canStand(x + dx, z)) camera.position.x += dx
      if (canStand(camera.position.x, z + dz)) camera.position.z += dz
    },
    dispose() {
      canvas.removeEventListener('keydown', keydown)
      canvas.removeEventListener('keyup', keyup)
      canvas.removeEventListener('blur', blur)
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
      canvas.removeEventListener('lostpointercapture', up)
      window.removeEventListener('blur', blur)
    },
  }
}
