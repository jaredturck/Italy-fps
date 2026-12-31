import test from 'node:test'
import assert from 'node:assert/strict'
import { createPlayerController } from '../src/game/input/playerController.ts'

function emit(target, type, properties = {}) {
  const event = new Event(type, { cancelable: true })
  Object.assign(event, properties)
  target.dispatchEvent(event)
}

function setup() {
  const windowTarget = new EventTarget()
  const documentTarget = new EventTarget()
  const canvas = new EventTarget()
  const camera = {
    rotation: { set(x, y, z) { this.value = [x, y, z] } },
    position: { set(x, y, z) { this.value = [x, y, z] } },
  }
  documentTarget.activeElement = null
  documentTarget.pointerLockElement = null
  documentTarget.exitPointerLock = () => { documentTarget.pointerLockElement = null }
  canvas.focus = () => { documentTarget.activeElement = canvas }
  canvas.blur = () => {
    if (documentTarget.activeElement === canvas) documentTarget.activeElement = null
    emit(canvas, 'blur')
  }
  canvas.requestPointerLock = () => Promise.reject(new Error('Pointer lock denied'))
  globalThis.window = windowTarget
  globalThis.document = documentTarget
  let pauses = 0
  let clears = 0
  const shots = []
  const throws = []
  const flashThrows = []
  const swings = []
  const equipment = []
  const controller = createPlayerController(canvas, camera, {
    onPause: () => {
      pauses++
      controller.setEnabled(false)
    },
    onWeaponChange: (state) => equipment.push(state),
    onFire: (shot) => shots.push(shot),
    onMelee: (kind) => swings.push(kind),
    onReload: undefined,
    canAim: () => true,
    onThrowSmoke: (long, power) => throws.push({ long, power }),
    onThrowFlash: (long, power) => flashThrows.push({ long, power }),
    onClearDecals: () => { clears++ },
  })
  controller.setEnabled(true)
  return {
    windowTarget, documentTarget, canvas, camera, controller, shots, throws, flashThrows, swings, equipment,
    get pauses() { return pauses },
    get clears() { return clears },
    cleanup() {
      controller.dispose()
      delete globalThis.window
      delete globalThis.document
    },
  }
}

test('resume restores movement and mouse look when pointer lock is denied', async () => {
  const game = setup()
  try {
    game.canvas.focus()
    emit(game.windowTarget, 'keydown', { code: 'Escape' })
    assert.equal(game.pauses, 1)
    game.controller.setEnabled(true)
    game.controller.capturePointer(true)
    await Promise.resolve()
    assert.equal(game.documentTarget.activeElement, game.canvas)
    const before = { ...game.controller.state }
    emit(game.windowTarget, 'keydown', { code: 'KeyW' })
    game.controller.update(0.1)
    assert.ok(Math.hypot(game.controller.state.x - before.x, game.controller.state.z - before.z) > 0)
    const rotation = [...game.camera.rotation.value]
    emit(game.canvas, 'pointermove', { pointerType: 'mouse', clientX: 10, clientY: 10 })
    emit(game.canvas, 'pointermove', { pointerType: 'mouse', clientX: 30, clientY: 10 })
    assert.notDeepEqual(game.camera.rotation.value, rotation)
  } finally {
    game.cleanup()
  }
})

test('a delayed unlock after an explicit pause does not pause again after resume', () => {
  const game = setup()
  try {
    game.canvas.focus()
    game.documentTarget.pointerLockElement = game.canvas
    emit(game.documentTarget, 'pointerlockchange')
    emit(game.windowTarget, 'keydown', { code: 'Escape' })
    assert.equal(game.pauses, 1)
    game.controller.setEnabled(true)
    emit(game.documentTarget, 'pointerlockchange')
    assert.equal(game.pauses, 1)
    game.documentTarget.pointerLockElement = game.canvas
    emit(game.documentTarget, 'pointerlockchange')
    game.documentTarget.pointerLockElement = null
    emit(game.documentTarget, 'pointerlockchange')
    assert.equal(game.pauses, 2)
  } finally {
    game.cleanup()
  }
})

test('right mouse hold aims and release or pause clears it', () => {
  const game = setup()
  try {
    emit(game.canvas, 'mousedown', { button: 2 })
    assert.equal(game.controller.aiming, true)
    emit(game.windowTarget, 'mouseup', { button: 2 })
    assert.equal(game.controller.aiming, false)
    emit(game.canvas, 'mousedown', { button: 2 })
    emit(game.windowTarget, 'keydown', { code: 'Escape' })
    assert.equal(game.controller.aiming, false)
    emit(game.canvas, 'mousedown', { button: 2 })
    assert.equal(game.controller.aiming, false)
  } finally {
    game.cleanup()
  }
})

test('capture click does not fire and aiming can fire with both buttons held', () => {
  const game = setup()
  try {
    emit(game.canvas, 'pointerdown', { button: 0, pointerType: 'mouse', pointerId: 1, clientX: 0, clientY: 0 })
    emit(game.canvas, 'mousedown', { button: 0 })
    assert.equal(game.shots.length, 0)
    emit(game.canvas, 'mousedown', { button: 2 })
    emit(game.canvas, 'mousedown', { button: 0 })
    assert.deepEqual(game.shots, [{ weapon: 'rifle', aimed: true }])
    emit(game.windowTarget, 'mouseup', { button: 2 })
    emit(game.windowTarget, 'keydown', { code: 'KeyQ' })
    emit(game.canvas, 'mousedown', { button: 2 })
    emit(game.canvas, 'mousedown', { button: 0 })
    assert.deepEqual(game.shots[1], { weapon: 'awp', aimed: true })
  } finally {
    game.cleanup()
  }
})

test('holding either Shift sprints and releasing it restores normal speed', () => {
  const game = setup()
  try {
    game.canvas.focus()
    emit(game.windowTarget, 'keydown', { code: 'KeyW' })
    emit(game.windowTarget, 'keydown', { code: 'ShiftRight' })
    const sprint = game.controller.update(0.1)
    assert.equal(game.controller.sprinting, true)
    emit(game.windowTarget, 'keyup', { code: 'ShiftRight' })
    const normal = game.controller.update(0.1)
    assert.equal(game.controller.sprinting, false)
    assert.ok(Math.abs(normal - sprint * 0.6) < 0.001)
    emit(game.windowTarget, 'keydown', { code: 'ShiftLeft' })
    assert.ok(Math.abs(game.controller.update(0.1) - sprint) < 0.001)
    emit(game.windowTarget, 'blur')
    assert.equal(game.controller.update(0.1), 0)
  } finally {
    game.cleanup()
  }
})

test('holding primary repeats only until release or blur', () => {
  const game = setup()
  try {
    game.canvas.focus()
    emit(game.canvas, 'mousedown', { button: 0 })
    assert.equal(game.shots.length, 1)
    for (let i = 0; i < 5; i++) game.controller.update(0.1)
    assert.ok(game.shots.length > 1)
    emit(game.windowTarget, 'mouseup', { button: 0 })
    const released = game.shots.length
    for (let i = 0; i < 5; i++) game.controller.update(0.1)
    assert.equal(game.shots.length, released)
    emit(game.canvas, 'mousedown', { button: 0 })
    emit(game.windowTarget, 'blur')
    const blurred = game.shots.length
    for (let i = 0; i < 5; i++) game.controller.update(0.1)
    assert.equal(game.shots.length, blurred)
  } finally {
    game.cleanup()
  }
})

test('mouse input can offset the separate spray camera layer', () => {
  const game = setup()
  try {
    game.documentTarget.pointerLockElement = game.canvas
    const original = [...game.camera.rotation.value]
    game.controller.setSprayOffset(0.05, -0.02)
    emit(game.documentTarget, 'mousemove', { movementX: -8, movementY: 20 })
    const adjusted = game.camera.rotation.value
    assert.ok(Math.abs(adjusted[0] - original[0]) < 1e-9)
    assert.ok(Math.abs(adjusted[1] - original[1]) < 1e-9)
  } finally {
    game.cleanup()
  }
})

test('smoke throws on release and holding the button charges the throw', () => {
  const game = setup()
  try {
    game.canvas.focus()
    emit(game.windowTarget, 'keydown', { code: 'KeyG' })
    assert.equal(game.controller.weapon, 'smoke')
    assert.deepEqual(game.equipment.at(-1), { weapon: 'smoke', scopeLevel: 0, aiming: false, secondary: 'awp' })
    emit(game.canvas, 'mousedown', { button: 0 })
    emit(game.windowTarget, 'mouseup', { button: 0 })
    assert.deepEqual(game.throws, [{ long: false, power: 0 }])
    emit(game.canvas, 'mousedown', { button: 2 })
    for (let i = 0; i < 5; i++) game.controller.update(0.1)
    assert.ok(Math.abs(game.controller.smokeCharge - 0.4) < 1e-9)
    emit(game.windowTarget, 'mouseup', { button: 2 })
    assert.equal(game.throws.length, 2)
    assert.equal(game.throws[1].long, true)
    assert.ok(Math.abs(game.throws[1].power - 0.4) < 1e-9)
    emit(game.canvas, 'mousedown', { button: 0 })
    for (let i = 0; i < 13; i++) game.controller.update(0.1)
    emit(game.windowTarget, 'mouseup', { button: 0 })
    assert.deepEqual(game.throws[2], { long: false, power: 1 })
    assert.equal(game.controller.smokeCharge, 0)
    assert.equal(game.shots.length, 0)
    assert.equal(game.controller.aiming, false)
    emit(game.windowTarget, 'keydown', { code: 'KeyG', repeat: true })
    assert.equal(game.controller.weapon, 'smoke')
    emit(game.windowTarget, 'keydown', { code: 'KeyQ' })
    assert.equal(game.controller.weapon, 'rifle')
    emit(game.canvas, 'mousedown', { button: 0 })
    assert.equal(game.shots.at(-1).weapon, 'rifle')
  } finally {
    game.cleanup()
  }
})

test('number keys select weapons directly and 5 equips smoke', () => {
  const game = setup()
  try {
    game.canvas.focus()
    assert.equal(game.controller.weapon, 'rifle')
    emit(game.windowTarget, 'keydown', { code: 'Digit2' })
    assert.equal(game.controller.weapon, 'awp')
    assert.deepEqual(game.equipment.at(-1), { weapon: 'awp', scopeLevel: 0, aiming: false, secondary: 'awp' })
    const changes = game.equipment.length
    emit(game.windowTarget, 'keydown', { code: 'Digit2' })
    assert.equal(game.controller.weapon, 'awp')
    assert.equal(game.equipment.length, changes)
    emit(game.windowTarget, 'keydown', { code: 'Digit1' })
    assert.equal(game.controller.weapon, 'rifle')
    emit(game.windowTarget, 'keydown', { code: 'Digit5' })
    assert.equal(game.controller.weapon, 'smoke')
    assert.deepEqual(game.equipment.at(-1), { weapon: 'smoke', scopeLevel: 0, aiming: false, secondary: 'awp' })
    emit(game.windowTarget, 'keydown', { code: 'Digit1' })
    assert.equal(game.controller.weapon, 'rifle')
    assert.deepEqual(game.equipment.at(-1), { weapon: 'rifle', scopeLevel: 0, aiming: false, secondary: 'awp' })
    emit(game.windowTarget, 'keydown', { code: 'Digit5' })
    emit(game.windowTarget, 'keydown', { code: 'Digit2' })
    assert.equal(game.controller.weapon, 'awp')
    assert.deepEqual(game.equipment.at(-1), { weapon: 'awp', scopeLevel: 0, aiming: false, secondary: 'awp' })
  } finally {
    game.cleanup()
  }
})

test('key 3 draws the knife, left click light-stabs and right click heavy-stabs', () => {
  const game = setup()
  try {
    game.canvas.focus()
    emit(game.windowTarget, 'keydown', { code: 'Digit3' })
    assert.equal(game.controller.weapon, 'knife')
    assert.deepEqual(game.equipment.at(-1), { weapon: 'knife', scopeLevel: 0, aiming: false, secondary: 'awp' })
    emit(game.canvas, 'mousedown', { button: 0 })
    assert.deepEqual(game.swings, ['light'])
    emit(game.windowTarget, 'mouseup', { button: 0 })
    game.controller.update(0.5)
    emit(game.canvas, 'mousedown', { button: 2 })
    assert.deepEqual(game.swings, ['light', 'heavy'])
    emit(game.windowTarget, 'mouseup', { button: 2 })
    assert.equal(game.shots.length, 0)
    emit(game.windowTarget, 'keydown', { code: 'Digit1' })
    assert.equal(game.controller.weapon, 'rifle')
    emit(game.windowTarget, 'keydown', { code: 'Digit3' })
    emit(game.windowTarget, 'keydown', { code: 'KeyQ' })
    assert.equal(game.controller.weapon, 'rifle')
    emit(game.windowTarget, 'keydown', { code: 'KeyQ' })
    assert.equal(game.controller.weapon, 'knife')
  } finally {
    game.cleanup()
  }
})

test('Q toggles between the last two weapons held, including the flashbang', () => {
  const game = setup()
  try {
    game.canvas.focus()
    // Fresh pair: the two carried guns.
    emit(game.windowTarget, 'keydown', { code: 'KeyQ' })
    assert.equal(game.controller.weapon, 'awp')
    emit(game.windowTarget, 'keydown', { code: 'KeyQ' })
    assert.equal(game.controller.weapon, 'rifle')
    // Drawing the flash makes it one of the pair.
    emit(game.windowTarget, 'keydown', { code: 'Digit4' })
    assert.equal(game.controller.weapon, 'flash')
    emit(game.windowTarget, 'keydown', { code: 'KeyQ' })
    assert.equal(game.controller.weapon, 'rifle')
    emit(game.windowTarget, 'keydown', { code: 'KeyQ' })
    assert.equal(game.controller.weapon, 'flash')
    // Throwing it returns to the rifle, and Q still remembers the flash.
    emit(game.canvas, 'mousedown', { button: 0 })
    emit(game.windowTarget, 'mouseup', { button: 0 })
    assert.equal(game.controller.weapon, 'rifle')
    emit(game.windowTarget, 'keydown', { code: 'KeyQ' })
    assert.equal(game.controller.weapon, 'flash')
  } finally {
    game.cleanup()
  }
})

test('key 4 draws the flashbang and clicks throw it like a smoke', () => {
  const game = setup()
  try {
    game.canvas.focus()
    emit(game.windowTarget, 'keydown', { code: 'Digit4' })
    assert.equal(game.controller.weapon, 'flash')
    assert.deepEqual(game.equipment.at(-1), { weapon: 'flash', scopeLevel: 0, aiming: false, secondary: 'awp' })
    emit(game.canvas, 'mousedown', { button: 0 })
    emit(game.windowTarget, 'mouseup', { button: 0 })
    assert.deepEqual(game.flashThrows, [{ long: false, power: 0 }])
    assert.deepEqual(game.throws, [])
    // Throwing the flash hands the previous gun straight back.
    assert.equal(game.controller.weapon, 'rifle')
    assert.deepEqual(game.equipment.at(-1), { weapon: 'rifle', scopeLevel: 0, aiming: false, secondary: 'awp' })
    emit(game.windowTarget, 'keydown', { code: 'Digit4' })
    emit(game.canvas, 'mousedown', { button: 2 })
    emit(game.windowTarget, 'mouseup', { button: 2 })
    assert.deepEqual(game.flashThrows, [{ long: false, power: 0 }, { long: true, power: 0 }])
    assert.equal(game.controller.weapon, 'rifle')
    assert.equal(game.shots.length, 0)
  } finally {
    game.cleanup()
  }
})

test('G cycles between smoke and flashbang and never lands on a gun', () => {
  const game = setup()
  try {
    game.canvas.focus()
    emit(game.windowTarget, 'keydown', { code: 'KeyG' })
    assert.equal(game.controller.weapon, 'smoke')
    emit(game.windowTarget, 'keydown', { code: 'KeyG' })
    assert.equal(game.controller.weapon, 'flash')
    emit(game.windowTarget, 'keydown', { code: 'KeyG' })
    assert.equal(game.controller.weapon, 'smoke')
    emit(game.windowTarget, 'keydown', { code: 'Digit3' })
    assert.equal(game.controller.weapon, 'knife')
    emit(game.windowTarget, 'keydown', { code: 'KeyG' })
    assert.equal(game.controller.weapon, 'smoke')
    // Q still remembers the knife from before the utility swap.
    emit(game.windowTarget, 'keydown', { code: 'KeyQ' })
    assert.equal(game.controller.weapon, 'knife')
  } finally {
    game.cleanup()
  }
})

test('pressing C clears decals once per press', () => {
  const game = setup()
  try {
    game.canvas.focus()
    emit(game.windowTarget, 'keydown', { code: 'KeyC' })
    assert.equal(game.clears, 1)
    emit(game.windowTarget, 'keydown', { code: 'KeyC', repeat: true })
    assert.equal(game.clears, 1)
    emit(game.windowTarget, 'keyup', { code: 'KeyC' })
    emit(game.windowTarget, 'keydown', { code: 'KeyC' })
    assert.equal(game.clears, 2)
  } finally {
    game.cleanup()
  }
})
