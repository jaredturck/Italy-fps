import { Link } from 'react-router-dom'
import { GameCanvas } from '../components/GameCanvas'
import { siteName } from '../data/site'

export function Home() {
  return (
    <>
      <div className="content-width home-intro">
        <h1>{siteName}</h1>
        <p>A first-person game set in Italy, inspired by colorful façades, narrow passages, and a central courtyard.</p>
      </div>
      <GameCanvas />
      <section className="content-width home-explore" aria-labelledby="explore-heading">
        <h2 id="explore-heading">Explore the project</h2>
        <div className="explore-links">
          <Link to="/map">The Map <span aria-hidden="true">↗</span></Link>
          <Link to="/architecture">Architecture <span aria-hidden="true">↗</span></Link>
        </div>
      </section>
    </>
  )
}
