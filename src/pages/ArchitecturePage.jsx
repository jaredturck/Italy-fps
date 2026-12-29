import { architectureRenders } from '../data/architecture'

export function ArchitecturePage() {
  return (
    <div className="content-width inner-page">
      <div className="page-intro">
        <h1>Architecture</h1>
        <p>Blender renders of the Italian quarter and the models that make up the map.</p>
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
    </div>
  )
}
