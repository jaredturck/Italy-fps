import { architectureRenders } from '../data/architecture'

export function ArchitecturePage() {
  return (
    <div className="content-width inner-page">
      <div className="page-intro">
        <h1>Architecture</h1>
        <p>Blender renders of the Italian quarter and its game assets.</p>
      </div>
      <section aria-labelledby="renders-title" className="render-section">
        <h2 id="renders-title">Blender renders</h2>
        <div className="render-grid">
          {architectureRenders.map((render) => (
            <figure className="render-card" key={render.image}>
              <img src={render.image} alt={render.alt} loading="lazy" />
              <figcaption>
                <h3>{render.title}</h3>
                <p>{render.description}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
      <section aria-labelledby="characters-title" className="render-section">
        <h2 id="characters-title">Character models</h2>
        <div className="render-grid">
          <figure className="render-card character-lineup">
            <img src={`${import.meta.env.BASE_URL}architecture/character-lineup.webp`} alt="Four rigged uniformed characters in olive, forest, sand and slate camouflage" loading="lazy" />
            <figcaption>
              <h3>Player and NPC lineup</h3>
              <p>The player is followed by the Ridge, Dune and Slate NPC variants.</p>
            </figcaption>
          </figure>
        </div>
      </section>
    </div>
  )
}
