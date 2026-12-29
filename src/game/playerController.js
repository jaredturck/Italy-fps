import layout from '../data/map-layout.json'
import { createCollisionWorld } from './collisionWorld'
import { createPlayerPhysics, PLAYER } from './playerPhysics'

const STEP = 1 / 120
const MOVEMENT_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'])

export function createPlayerController(canvas, camera) {
  const physics = createPlayerPhysics(createCollisionWorld(layout))
  const keys = new Set()
  let yaw = 0
  let pitch = -0.045
  let accumulator = 0
  let jumpQueued = false
  let enabled = false
  let wasLocked = false
  let lockUnavailable = false
  let drag = null

  camera.rotation.order = 'YXZ'
  camera.rotation.set(pitch, yaw, 0)

  function syncCamera() {
    const { x, y, z } = physics.state
    camera.position.set(x, y + PLAYER.eyeHeight, z)
  }
  syncCamera()

  function clearInput() {
    keys.clear()
    jumpQueued = false
    accumulator = 0
    drag = null
  }
  function isActive() {
    return enabled && (document.pointerLockElement === canvas || document.activeElement === canvas)
  }
  function keydown(event) {
    if (!isActive()) return
    if (MOVEMENT_KEYS.has(event.code) || event.code === 'Space') {
      event.preventDefault()
      if (event.code === 'Space') {
        if (!event.repeat) jumpQueued = true
      } else {
        keys.add(event.code)
      }
    } else if (event.code === 'Escape' && !document.pointerLockElement) {
      clearInput()
      canvas.blur()
    }
  }
  function keyup(event) { keys.delete(event.code) }

  function rotate(dx, dy) {
    yaw -= dx * 0.0025
    pitch = Math.max(-1.4, Math.min(1.4, pitch - dy * 0.0025))
    camera.rotation.set(pitch, yaw, 0)
  }
  function pointerdown(event) {
    if (!enabled || event.button !== 0) return
    canvas.focus({ preventScroll: true })
    if (document.pointerLockElement === canvas) return
    // Drag-to-look remains available when pointer lock is unsupported or denied.
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY }
    try { canvas.setPointerCapture(event.pointerId) } catch { /* Capture may be unavailable. */ }
    if (!lockUnavailable && canvas.requestPointerLock && event.pointerType === 'mouse') {
      try {
        const request = canvas.requestPointerLock()
        request?.catch(() => { lockUnavailable = true })
      } catch {
        lockUnavailable = true
      }
    }
  }
  function pointermove(event) {
    if (!enabled || document.pointerLockElement === canvas || !drag || event.pointerId !== drag.id) return
    rotate(event.clientX - drag.x, event.clientY - drag.y)
    drag.x = event.clientX
    drag.y = event.clientY
  }
  function pointerup(event) {
    if (drag?.id === event.pointerId) drag = null
  }
  function mousemove(event) {
    if (enabled && document.pointerLockElement === canvas) rotate(event.movementX, event.movementY)
  }
  function lockchange() {
    const locked = document.pointerLockElement === canvas
    if (locked) drag = null
    if (wasLocked && !locked) {
      clearInput()
      canvas.blur()
    }
    wasLocked = locked
  }
  function lockerror() { lockUnavailable = true }
  function visibilitychange() { if (document.hidden) clearInput() }

  window.addEventListener('keydown', keydown)
  window.addEventListener('keyup', keyup)
  window.addEventListener('blur', clearInput)
  document.addEventListener('mousemove', mousemove)
  document.addEventListener('pointerlockchange', lockchange)
  document.addEventListener('pointerlockerror', lockerror)
  document.addEventListener('visibilitychange', visibilitychange)
  canvas.addEventListener('blur', clearInput)
  canvas.addEventListener('pointerdown', pointerdown)
  canvas.addEventListener('pointermove', pointermove)
  canvas.addEventListener('pointerup', pointerup)
  canvas.addEventListener('pointercancel', pointerup)
  canvas.addEventListener('lostpointercapture', pointerup)

  return {
    state: physics.state,
    setEnabled(value) {
      enabled = value
      if (!value) clearInput()
    },
    update(delta) {
      if (!enabled) return
      accumulator += Math.max(0, Math.min(delta, 0.1))
      while (accumulator >= STEP) {
        physics.step(STEP, {
          forward: Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown')),
          side: Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')),
          yaw,
          jump: jumpQueued,
        })
        jumpQueued = false
        accumulator -= STEP
      }
      syncCamera()
    },
    dispose() {
      enabled = false
      if (document.pointerLockElement === canvas) document.exitPointerLock()
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('keyup', keyup)
      window.removeEventListener('blur', clearInput)
      document.removeEventListener('mousemove', mousemove)
      document.removeEventListener('pointerlockchange', lockchange)
      document.removeEventListener('pointerlockerror', lockerror)
      document.removeEventListener('visibilitychange', visibilitychange)
      canvas.removeEventListener('blur', clearInput)
      canvas.removeEventListener('pointerdown', pointerdown)
      canvas.removeEventListener('pointermove', pointermove)
      canvas.removeEventListener('pointerup', pointerup)
      canvas.removeEventListener('pointercancel', pointerup)
      canvas.removeEventListener('lostpointercapture', pointerup)
    },
  }
}
