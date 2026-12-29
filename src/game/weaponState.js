export const SCOPE_ZOOMS = Object.freeze([1, 2.5, 10])
export const BASE_FOV = 65

// Magnification is measured in the camera's vertical field of view.
export function scopeFov(zoom, baseFov = BASE_FOV) {
  return 2 * Math.atan(Math.tan(baseFov * Math.PI / 360) / zoom) * 180 / Math.PI
}

export function createWeaponState(onChange) {
  let weapon = 'rifle'
  let scopeLevel = 0
  let aimHeld = false
  function notify() { onChange?.({ weapon, scopeLevel }) }
  return {
    get weapon() { return weapon },
    get scopeLevel() { return scopeLevel },
    get aiming() { return weapon === 'rifle' && aimHeld },
    get zoom() { return weapon === 'awp' ? SCOPE_ZOOMS[scopeLevel] : 1 },
    secondaryDown() {
      if (weapon === 'rifle') {
        aimHeld = true
      } else {
        scopeLevel = (scopeLevel + 1) % SCOPE_ZOOMS.length
        notify()
      }
    },
    secondaryUp() { aimHeld = false },
    clearHeld() { aimHeld = false },
    resetAim() {
      const changed = scopeLevel !== 0
      scopeLevel = 0
      aimHeld = false
      if (changed) notify()
    },
    switchWeapon() {
      weapon = weapon === 'rifle' ? 'awp' : 'rifle'
      scopeLevel = 0
      aimHeld = false
      notify()
    },
  }
}
