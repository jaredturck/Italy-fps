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
      <canvas ref={canvasRef} className="game-canvas" tabIndex={0} aria-label="Game map. Use WASD or arrow keys to move and drag to look." />
      {error
        ? <p className="content-width game-hint" role="status">{error}</p>
        : <p className="content-width game-hint">Click the game to move with WASD or arrow keys. Drag to look around.</p>}
    </>
  )
}
