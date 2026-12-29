import { useEffect, useRef, useState } from 'react'
import { ScopeOverlay } from './ScopeOverlay'
import { DEFAULT_SENSITIVITY, SENSITIVITY_RANGE, readSettings, saveSettings, normalizeSensitivity } from '../game/settings'

function getStorage() {
  try { return window.localStorage } catch { return undefined }
}

export function GameCanvas() {
  const canvasRef = useRef(null)
  const gameRef = useRef(null)
  const resumeRef = useRef(null)
  const [sensitivity, setSensitivity] = useState(() => readSettings(getStorage()).sensitivity)
  const sensitivityRef = useRef(sensitivity)
  const [error, setError] = useState('')
  const [paused, setPaused] = useState(false)
  const [weapon, setWeapon] = useState({ weapon: 'rifle', scopeLevel: 0 })
  const [scopedShot, setScopedShot] = useState(0)
  const [ammo, setAmmo] = useState({ rounds: 30, reserve: 60, reloading: false })
  const [health, setHealth] = useState(100)
  const [damageCount, setDamageCount] = useState(0)
  const [hit, setHit] = useState({ count: 0, eliminated: false })

  useEffect(() => {
    let game
    let cancelled = false
    import('../game/createGameScene')
      .then(({ createGameScene }) => {
        if (cancelled) return
        game = createGameScene(canvasRef.current, {
          onPauseChange(value) {
            if (!cancelled) {
              setPaused(value)
              if (value) setScopedShot(0)
            }
          },
          onWeaponChange(value) {
            if (!cancelled) {
              setWeapon(value)
              setScopedShot(0)
            }
          },
          onScopedShot() {
            if (!cancelled) setScopedShot((count) => count + 1)
          },
          onAmmoChange(value) {
            if (!cancelled) setAmmo(value)
          },
          onHealthChange(value) {
            if (!cancelled) setHealth(value)
          },
          onDamage() {
            if (!cancelled) setDamageCount((count) => count + 1)
          },
          onHit(value) {
            if (!cancelled) setHit((previous) => ({ ...value, count: previous.count + 1 }))
          },
        })
        gameRef.current = game
        game.setSensitivity(sensitivityRef.current)
        return game.ready
      })
      .catch((cause) => {
        if (cancelled) return
        console.error('Unable to start the game scene.', cause)
        setError('The map could not be loaded. Check WebGL support and try refreshing the page.')
      })
    return () => {
      cancelled = true
      game?.dispose()
      gameRef.current = null
    }
  }, [])

  useEffect(() => {
    if (paused) resumeRef.current?.focus({ preventScroll: true })
  }, [paused])

  function changeSensitivity(value) {
    const next = normalizeSensitivity(value)
    sensitivityRef.current = next
    setSensitivity(next)
    gameRef.current?.setSensitivity(next)
    saveSettings(getStorage(), { sensitivity: next })
  }

  return (
    <>
      <div className="game-frame content-width">
        <canvas ref={canvasRef} className="game-canvas" tabIndex={paused ? -1 : 0} aria-label="Game map. Use WASD to move, G to equip smoke, R to reload, and Escape to pause." />
        {!paused && damageCount > 0 &&
          <div key={damageCount} className="game-damage-vignette" aria-hidden="true" />}
        {!paused && health > 0 && !(weapon.weapon === 'awp' && weapon.scopeLevel > 0) &&
          <div className="game-crosshair" aria-hidden="true" />}
        {!paused && hit.count > 0 &&
          <div key={hit.count} className={`game-hit-marker${hit.eliminated ? ' eliminated' : ''}`} aria-hidden="true">
            <i /><i /><i /><i />
          </div>}
        {!paused && weapon.weapon === 'awp' && weapon.scopeLevel > 0
          ? <ScopeOverlay level={weapon.scopeLevel} shot={scopedShot} />
          : !paused && <div className="game-weapon-status" aria-live="polite">
            <strong>{weapon.weapon === 'smoke' ? 'Smoke' : weapon.weapon === 'rifle' ? 'AK-47' : 'AWP'}</strong>
            <span>{weapon.weapon === 'smoke' ? 'G · Stow' : 'Q · Switch · G · Smoke'}</span>
          </div>}
        {!paused && weapon.weapon === 'smoke' && <div className="game-ammo">L · Short / R · Long</div>}
        {!paused && weapon.weapon !== 'smoke' && <div className="game-ammo" aria-label={`${ammo.rounds} loaded, ${ammo.reserve} rounds in reserve`}>
          <strong>{ammo.rounds}</strong><span className="game-ammo-divider">/</span><span>{ammo.reserve}</span>
          {ammo.reloading && <small role="status">Reloading</small>}
        </div>}
        {!paused && <div className="game-health">
          <div className="game-health-label"><strong>{health}</strong><span>/ 100</span></div>
          <div className="game-health-track" role="meter" aria-label="Health" aria-valuemin={0} aria-valuemax={100} aria-valuenow={health}>
            <div style={{ width: `${health}%` }} />
          </div>
        </div>}
        {health === 0 && (
          <section className="game-pause" aria-labelledby="defeat-heading">
            <div className="game-pause-panel">
              <h2 id="defeat-heading">Player down</h2>
              <button type="button" onClick={() => gameRef.current?.respawnPlayer()}>Respawn</button>
            </div>
          </section>
        )}
        {paused && (
          <section className="game-pause" aria-labelledby="pause-heading">
            <div className="game-pause-panel">
              <h2 id="pause-heading">Game paused</h2>
              <p>Your position will stay here while the game is paused.</p>
              <div className="pause-settings">
                <h3>Settings</h3>
                <label htmlFor="mouse-sensitivity">Mouse sensitivity <output htmlFor="mouse-sensitivity">{sensitivity.toFixed(2)}×</output></label>
                <input id="mouse-sensitivity" type="range" min={SENSITIVITY_RANGE.min} max={SENSITIVITY_RANGE.max}
                  step={SENSITIVITY_RANGE.step} value={sensitivity} onChange={(event) => changeSensitivity(Number(event.target.value))} />
                <button className="settings-reset" type="button" onClick={() => changeSensitivity(DEFAULT_SENSITIVITY)}>Reset sensitivity</button>
              </div>
              <button ref={resumeRef} type="button" onClick={() => gameRef.current?.resume()}>Resume game</button>
            </div>
          </section>
        )}
      </div>
      {error
        ? <p className="content-width game-hint" role="status">{error}</p>
        : <p className="content-width game-hint">Click to capture the mouse. Tap left click for one shot or hold it to fire the rifle continuously. Move with WASD or arrows, hold Shift to walk, and jump with Space. R reloads and Q switches weapons. Hold right mouse to aim with the AK-47 or click to cycle AWP zoom. G equips smoke. Left click throws short and right click throws long. Esc pauses.</p>}
    </>
  )
}
