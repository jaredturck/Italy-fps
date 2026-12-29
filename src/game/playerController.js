import layout from '../data/map-layout.json' with { type: 'json' }
import { createCollisionWorld } from './collisionWorld.js'
import { createPlayerPhysics, PLAYER } from './playerPhysics.js'
import { createWeaponState } from './weaponState.js'
import { DEFAULT_SENSITIVITY, normalizeSensitivity } from './settings.js'
import { createFireControl } from './fireControl.js'

const STEP = 1 / 120
const MOVEMENT_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'])
const WALK_KEYS = new Set(['ShiftLeft', 'ShiftRight'])

export function createPlayerController(canvas, camera, onPause, onWeaponChange, onFire, onReload, canAim = () => true, onThrowSmoke) {
  const physics = createPlayerPhysics(createCollisionWorld(layout))
  const weapons = createWeaponState(onWeaponChange)
  const keys = new Set()
  let sensitivity = DEFAULT_SENSITIVITY
  let yaw = 0
  let pitch = -0.045
  let accumulator = 0
  let jumpQueued = false
  let enabled = false
  let wasLocked = false
  let drag = null
  let freeLook = false
  let lastFreePointer = null
  let recoilPitch = 0
  let recoilYaw = 0
  let sprayPitch = 0
  let sprayYaw = 0
  let ignoreNextShot = false
  let smokeEquipped = false
  const fireControl = createFireControl((shot) => onFire?.(shot))
  const currentShot = () => ({ weapon: weapons.weapon, aimed: weapons.aiming || weapons.scopeLevel > 0 })

  camera.rotation.order = 'YXZ'
  camera.rotation.set(pitch, yaw, 0)

  function syncRotation() {
    camera.rotation.set(Math.max(-1.4, Math.min(1.4, pitch + recoilPitch + sprayPitch)), yaw + recoilYaw + sprayYaw, 0)
  }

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
    freeLook = false
    lastFreePointer = null
    ignoreNextShot = false
    fireControl.release()
    weapons.clearHeld()
  }
  function isActive() {
    return enabled && (document.pointerLockElement === canvas || document.activeElement === canvas)
  }
  function keydown(event) {
    if (!isActive()) return
    if (MOVEMENT_KEYS.has(event.code) || WALK_KEYS.has(event.code) || event.code === 'Space') {
      event.preventDefault()
      if (event.code === 'Space') {
        if (!event.repeat) jumpQueued = true
      } else {
        keys.add(event.code)
      }
    } else if (event.code === 'KeyQ' && !event.repeat) {
      event.preventDefault()
      fireControl.release()
      smokeEquipped = false
      weapons.switchWeapon()
    } else if (event.code === 'KeyG' && !event.repeat) {
      event.preventDefault()
      fireControl.release()
      weapons.resetAim()
      smokeEquipped = !smokeEquipped
      onWeaponChange?.({ weapon: smokeEquipped ? 'smoke' : weapons.weapon, scopeLevel: 0 })
    } else if (event.code === 'KeyR' && !event.repeat && !smokeEquipped) {
      event.preventDefault()
      onReload?.()
    } else if (event.code === 'Escape' && !event.repeat) {
      onPause()
    }
  }
  function keyup(event) { keys.delete(event.code) }

  function rotate(dx, dy) {
    const scale = 0.0025 * sensitivity / weapons.zoom
    yaw -= dx * scale
    pitch = Math.max(-1.4, Math.min(1.4, pitch - dy * scale))
    syncRotation()
  }
  function capturePointer(allowFreeLook = false) {
    if (!enabled) return
    freeLook = allowFreeLook
    lastFreePointer = null
    canvas.focus({ preventScroll: true })
    if (document.pointerLockElement === canvas || !canvas.requestPointerLock) return
    try {
      const request = canvas.requestPointerLock()
      request?.catch(() => { /* Drag-to-look remains available if capture is denied. */ })
    } catch { /* Drag-to-look remains available if capture is denied. */ }
  }
  function pointerdown(event) {
    if (!enabled || event.button !== 0) return
    // The click that first focuses the game only captures the mouse.
    ignoreNextShot = !isActive()
    canvas.focus({ preventScroll: true })
    if (document.pointerLockElement === canvas) return
    // Drag-to-look remains available when pointer lock is unsupported or denied.
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY }
    if (event.pointerType === 'mouse') {
      capturePointer()
    } else {
      try { canvas.setPointerCapture(event.pointerId) } catch { /* Capture may be unavailable. */ }
    }
  }
  function pointermove(event) {
    if (!enabled || document.pointerLockElement === canvas) return
    if (drag && event.pointerId === drag.id) {
      rotate(event.clientX - drag.x, event.clientY - drag.y)
      drag.x = event.clientX
      drag.y = event.clientY
    } else if (freeLook && event.pointerType === 'mouse' && document.activeElement === canvas) {
      // Resume remains usable if the browser temporarily denies pointer lock.
      if (lastFreePointer) rotate(event.clientX - lastFreePointer.x, event.clientY - lastFreePointer.y)
      lastFreePointer = { x: event.clientX, y: event.clientY }
    }
  }
  function pointerup(event) {
    if (drag?.id === event.pointerId) drag = null
    lastFreePointer = null
  }
  function pointercancel(event) {
    pointerup(event)
    fireControl.release()
  }
  function pointerleave() { lastFreePointer = null }
  function mousedown(event) {
    if (!enabled) return
    if (event.button === 0) {
      if (ignoreNextShot) {
        ignoreNextShot = false
        return
      }
      if (isActive()) {
        if (smokeEquipped) onThrowSmoke?.(false)
        else fireControl.press(currentShot)
      }
      return
    }
    if (event.button !== 2) return
    event.preventDefault()
    if (smokeEquipped) {
      if (isActive()) onThrowSmoke?.(true)
      return
    }
    if (!canAim()) return
    canvas.focus({ preventScroll: true })
    weapons.secondaryDown()
  }
  function mouseup(event) {
    if (event.button === 0) fireControl.release()
    if (event.button === 2) weapons.secondaryUp()
  }
  function contextmenu(event) {
    if (enabled) event.preventDefault()
  }
  function mousemove(event) {
    if (enabled && document.pointerLockElement === canvas) rotate(event.movementX, event.movementY)
  }
  function lockchange() {
    const locked = document.pointerLockElement === canvas
    if (locked) {
      drag = null
      freeLook = false
      lastFreePointer = null
    }
    const released = wasLocked && !locked
    wasLocked = locked
    if (released) {
      clearInput()
      canvas.blur()
      // Browsers often consume Escape before it reaches the page.
      if (enabled) onPause()
    }
  }
  function visibilitychange() { if (document.hidden) clearInput() }

  window.addEventListener('keydown', keydown)
  window.addEventListener('keyup', keyup)
  window.addEventListener('blur', clearInput)
  document.addEventListener('mousemove', mousemove)
  document.addEventListener('pointerlockchange', lockchange)
  document.addEventListener('visibilitychange', visibilitychange)
  canvas.addEventListener('blur', clearInput)
  canvas.addEventListener('pointerdown', pointerdown)
  canvas.addEventListener('pointermove', pointermove)
  canvas.addEventListener('pointerleave', pointerleave)
  canvas.addEventListener('mousedown', mousedown)
  canvas.addEventListener('contextmenu', contextmenu)
  window.addEventListener('mouseup', mouseup)
  window.addEventListener('pointerup', pointerup)
  window.addEventListener('pointercancel', pointercancel)
  canvas.addEventListener('lostpointercapture', pointercancel)

  return {
    state: physics.state,
    get aiming() { return weapons.aiming },
    get weapon() { return smokeEquipped ? 'smoke' : weapons.weapon },
    get scopeLevel() { return weapons.scopeLevel },
    get zoom() { return weapons.zoom },
    resetAim() { weapons.resetAim() },
    respawn() {
      clearInput()
      Object.assign(physics.state, {
        x: layout.spawn.x, y: layout.spawn.y ?? 0, z: layout.spawn.z,
        velocityY: 0, grounded: true,
      })
      yaw = 0
      pitch = -0.045
      recoilPitch = recoilYaw = sprayPitch = sprayYaw = 0
      weapons.resetAim()
      if (smokeEquipped) {
        smokeEquipped = false
        onWeaponChange?.({ weapon: weapons.weapon, scopeLevel: 0 })
      }
      syncCamera()
      syncRotation()
    },
    addAimOffset(nextPitch, nextYaw) {
      pitch = Math.max(-1.4, Math.min(1.4, pitch + nextPitch))
      yaw += nextYaw
      syncRotation()
    },
    setSprayOffset(nextPitch, nextYaw) {
      sprayPitch = nextPitch
      sprayYaw = nextYaw
      syncRotation()
    },
    setRecoilOffset(nextPitch, nextYaw) {
      recoilPitch = nextPitch
      recoilYaw = nextYaw
      syncRotation()
    },
    setEnabled(value) {
      enabled = value
      if (!value) {
        clearInput()
        // An explicit pause must not be treated as a new browser unlock.
        wasLocked = false
        if (document.pointerLockElement === canvas) document.exitPointerLock()
      }
    },
    capturePointer,
    setSensitivity(value) { sensitivity = normalizeSensitivity(value) },
    update(delta) {
      if (!enabled) return 0
      fireControl.update(delta)
      const startX = physics.state.x
      const startZ = physics.state.z
      accumulator += Math.max(0, Math.min(delta, 0.1))
      while (accumulator >= STEP) {
        physics.step(STEP, {
          forward: Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown')),
          side: Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')),
          yaw,
          jump: jumpQueued,
          walk: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        })
        jumpQueued = false
        accumulator -= STEP
      }
      syncCamera()
      return Math.hypot(physics.state.x - startX, physics.state.z - startZ)
    },
    dispose() {
      enabled = false
      if (document.pointerLockElement === canvas) document.exitPointerLock()
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('keyup', keyup)
      window.removeEventListener('blur', clearInput)
      document.removeEventListener('mousemove', mousemove)
      document.removeEventListener('pointerlockchange', lockchange)
      document.removeEventListener('visibilitychange', visibilitychange)
      canvas.removeEventListener('blur', clearInput)
      canvas.removeEventListener('pointerdown', pointerdown)
      canvas.removeEventListener('pointermove', pointermove)
      canvas.removeEventListener('pointerleave', pointerleave)
      canvas.removeEventListener('mousedown', mousedown)
      canvas.removeEventListener('contextmenu', contextmenu)
      window.removeEventListener('mouseup', mouseup)
      window.removeEventListener('pointerup', pointerup)
      window.removeEventListener('pointercancel', pointercancel)
      canvas.removeEventListener('lostpointercapture', pointercancel)
    },
  }
}
