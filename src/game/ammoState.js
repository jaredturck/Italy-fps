export const AMMO_CONFIG = Object.freeze({
  rifle: Object.freeze({ capacity: 30, magazines: 3, reloadSeconds: 1.9 }),
  awp: Object.freeze({ capacity: 5, magazines: 4, reloadSeconds: 2.5 }),
})

// Each weapon owns its magazines. Partly used magazines are retained on reload.
export function createAmmoState() {
  const inventory = Object.fromEntries(Object.entries(AMMO_CONFIG).map(([weapon, config]) => [
    weapon, { loaded: 0, rounds: Array(config.magazines).fill(config.capacity) },
  ]))
  let reload = null

  function snapshot(weapon) {
    const entry = inventory[weapon]
    return {
      rounds: entry.rounds[entry.loaded],
      magazines: entry.rounds.filter((rounds) => rounds > 0).length,
      reloading: reload?.weapon === weapon,
    }
  }
  function fire(weapon) {
    const entry = inventory[weapon]
    if (reload || entry.rounds[entry.loaded] <= 0) return false
    entry.rounds[entry.loaded]--
    return true
  }
  function startReload(weapon) {
    if (reload) return false
    const entry = inventory[weapon]
    const current = entry.rounds[entry.loaded]
    let best = -1
    for (let i = 0; i < entry.rounds.length; i++) {
      if (i !== entry.loaded && entry.rounds[i] > current &&
          (best === -1 || entry.rounds[i] > entry.rounds[best])) best = i
    }
    if (best === -1) return false
    reload = { weapon, target: best, elapsed: 0, duration: AMMO_CONFIG[weapon].reloadSeconds }
    return true
  }
  return {
    snapshot, fire, startReload,
    reserveRounds(weapon) {
      const entry = inventory[weapon]
      return entry.rounds.reduce((sum, rounds, i) => sum + (i === entry.loaded ? 0 : rounds), 0)
    },
    reset() {
      reload = null
      for (const [weapon, config] of Object.entries(AMMO_CONFIG)) {
        inventory[weapon] = { loaded: 0, rounds: Array(config.magazines).fill(config.capacity) }
      }
    },
    get reloading() { return Boolean(reload) },
    get progress() { return reload ? Math.min(1, reload.elapsed / reload.duration) : null },
    cancelReload() {
      if (!reload) return false
      reload = null
      return true
    },
    update(dt) {
      if (!reload) return false
      reload.elapsed += Math.max(0, Math.min(dt, 0.1))
      if (reload.elapsed < reload.duration) return false
      inventory[reload.weapon].loaded = reload.target
      reload = null
      return true
    },
  }
}
