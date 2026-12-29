const mapDetails = [
  {
    title: 'Central courtyard',
    description: 'A square courtyard sits at the heart of the layout, with a fountain in the middle and four trees around it.',
    color: 'green',
  },
  {
    title: 'Surrounding buildings',
    description: 'Building footprints frame the outer edge of the map. Their varied shapes create an irregular street pattern.',
    color: 'coral',
  },
  {
    title: 'Connecting passages',
    description: 'Open paths run between the buildings and connect the outer areas to the courtyard.',
    color: 'teal',
  },
]

export function MapPage() {
  return (
    <div className="content-width inner-page">
      <div className="page-intro">
        <h1>The Map</h1>
        <p>The current layout for the game, from the surrounding buildings to the central courtyard.</p>
      </div>
      <div className="map-layout">
        <figure className="map-figure">
          <img src={`${import.meta.env.BASE_URL}maps/map-1.webp`} alt="Top-down map with red building footprints, green paths, and a central courtyard containing a fountain and four trees." />
          <figcaption>Map 01 · Layout concept</figcaption>
        </figure>
        <section className="map-details" aria-labelledby="map-details-title">
          <h2 id="map-details-title">Map details</h2>
          {mapDetails.map(({ title, description, color }) => (
            <article className={`detail-card detail-${color}`} key={title}>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </section>
      </div>
    </div>
  )
}
