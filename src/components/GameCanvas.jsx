import { useEffect, useRef, useState } from 'react'
import { ScopeOverlay } from './ScopeOverlay'

export function GameCanvas() {
  const canvasRef = useRef(null)
  const gameRef = useRef(null)
  const resumeRef = useRef(null)
  const [error, setError] = useState('')
  const [paused, setPaused] = useState(false)
  const [weapon, setWeapon] = useState({ weapon: 'rifle', scopeLevel: 0 })
  const [scopedShot, setScopedShot] = useState(0)
  const [ammo, setAmmo] = useState({ rounds: 30, magazines: 3, reloading: false })
  const [health, setHealth] = useState(100)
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
          onHit(value) {
            if (!cancelled) setHit((previous) => ({ ...value, count: previous.count + 1 }))
          },
        })
        gameRef.current = game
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

  return (
    <>
      <div className="game-frame content-width">
        <canvas ref={canvasRef} className="game-canvas" tabIndex={paused ? -1 : 0} aria-label="Game map. Use WASD to move, Shift to walk, Space to jump, R to reload, and Escape to pause." />
        {!paused && health > 0 && !(weapon.weapon === 'awp' && weapon.scopeLevel > 0) &&
          <div className="game-crosshair" aria-hidden="true" />}
        {!paused && hit.count > 0 &&
          <div key={hit.count} className={`game-hit-marker${hit.eliminated ? ' eliminated' : ''}`} aria-hidden="true">
            <i /><i /><i /><i />
          </div>}
        {!paused && weapon.weapon === 'awp' && weapon.scopeLevel > 0
          ? <ScopeOverlay level={weapon.scopeLevel} shot={scopedShot} />
          : !paused && <div className="game-weapon-status" aria-live="polite">
            <strong>{weapon.weapon === 'rifle' ? 'AK-47' : 'AWP'}</strong>
            <span>Q · Switch</span>
          </div>}
        {!paused && <div className="game-ammo" aria-label={`${ammo.rounds} rounds, ${ammo.magazines} magazines remaining`}>
          <strong>{ammo.rounds}</strong><span className="game-ammo-divider">/</span><span>{ammo.magazines}</span>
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
              <button ref={resumeRef} type="button" onClick={() => gameRef.current?.resume()}>Resume game</button>
            </div>
          </section>
        )}
      </div>
      {error
        ? <p className="content-width game-hint" role="status">{error}</p>
        : <p className="content-width game-hint">Click to capture the mouse. Left click fires. Move with WASD or arrows, hold Shift to walk, and jump with Space. R reloads and Q switches weapons. Hold right mouse to aim with the AK-47 or click to cycle AWP zoom. Esc pauses.</p>}
    </>
  )
}
