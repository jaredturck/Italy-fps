export const MAX_HEALTH = 100
export const ZONE_DAMAGE = Object.freeze({ head: 75, body: 30, leg: 15, foot: 15 })

export function createHealth() {
  let value = MAX_HEALTH
  return {
    get value() { return value },
    get alive() { return value > 0 },
    apply(zone = 'body') {
      if (!value) return false
      value = Math.max(0, value - (ZONE_DAMAGE[zone] ?? ZONE_DAMAGE.body))
      return true
    },
    reset() { value = MAX_HEALTH },
  }
}
