import { useEffect, useRef, useState } from 'react'

export function GameCanvas() {
  const canvasRef = useRef(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let game
    let cancelled = false
    import('../game/createGameScene')
      .then(({ createGameScene }) => {
        if (cancelled) return
        game = createGameScene(canvasRef.current)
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
    }
  }, [])

  return (
    <>
      <canvas ref={canvasRef} className="game-canvas content-width" tabIndex={0} aria-label="Game map. Click to capture the mouse. Use WASD to move, Space to jump, and Escape to release the mouse." />
      {error
        ? <p className="content-width game-hint" role="status">{error}</p>
        : <p className="content-width game-hint">Click to capture the mouse. Move with WASD or arrow keys, jump with Space, and press Esc to release. Drag to look if capture is unavailable.</p>}
    </>
  )
}
