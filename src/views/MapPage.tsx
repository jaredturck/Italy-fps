const CONTENT_WIDTH = "mx-auto w-[min(100%_-_96px,1320px)] max-[800px]:w-[min(100%_-_48px,1320px)] max-[600px]:w-[calc(100%_-_32px)]";
const SECTION_HEADING = "font-serif text-[clamp(24px,2.3vw,34px)] font-medium tracking-[-0.045em] leading-[1.2]";

type MapDetail = {
  title: string;
  description: string;
  color: "green" | "coral" | "teal";
};

const MAP_DETAILS: MapDetail[] = [
  {
    title: "Central courtyard",
    description: "A square courtyard sits at the heart of the layout, with a fountain in the middle and four trees around it.",
    color: "green"
  },
  {
    title: "Surrounding buildings",
    description: "Building footprints frame the outer edge of the map. Their varied shapes create an irregular street pattern.",
    color: "coral"
  },
  {
    title: "Connecting passages",
    description: "Open paths run between the buildings and connect the outer areas to the courtyard.",
    color: "teal"
  }
];

const DETAIL_ACCENTS: Record<MapDetail["color"], string> = {
  green: "border-l-green",
  coral: "border-l-coral",
  teal: "border-l-teal"
};

export default function MapPage() {
  return (
    <div className={`${CONTENT_WIDTH} pt-[42px] pb-[60px] max-[600px]:pt-[26px] max-[600px]:pb-9`}>
      <div className="mb-[26px]">
        <h1 className="font-serif text-[clamp(42px,5.2vw,76px)] font-medium leading-[1.06] tracking-[-0.055em] text-pine">The Map</h1>
        <p className="text-muted text-[clamp(16px,1.4vw,19px)] leading-[1.55] mt-[10px] max-w-[760px]">The current layout for the game, from the surrounding buildings to the central courtyard.</p>
      </div>
      <div className="grid grid-cols-[minmax(0,1.9fr)_minmax(250px,0.85fr)] gap-6 items-start max-[800px]:grid-cols-1">
        <figure className="overflow-hidden border border-[#d3d5c8] rounded-[9px] bg-cream">
          <img className="block w-full h-auto bg-[#111]" src={`${import.meta.env.BASE_URL}maps/map-1.webp`} alt="Top-down map with red building footprints, green paths, and a central courtyard containing a fountain and four trees." />
          <figcaption className="px-4 py-3 text-muted text-[13px]">Map 01 · Layout concept</figcaption>
        </figure>
        <section className="grid gap-3 max-[800px]:grid-cols-3 max-[600px]:grid-cols-1" aria-labelledby="map-details-title">
          <h2 id="map-details-title" className={`${SECTION_HEADING} mb-[2px] max-[800px]:col-span-full`}>Map details</h2>
          {MAP_DETAILS.map(({ title, description, color }) => (
            <article className={`p-[17px_19px] bg-cream border border-line border-l-4 rounded-lg ${DETAIL_ACCENTS[color]}`} key={title}>
              <h3 className="text-lg font-bold tracking-[-0.035em]">{title}</h3>
              <p className="text-muted text-[15px] leading-[1.55] mt-[5px]">{description}</p>
            </article>
          ))}
        </section>
      </div>
    </div>
  );
}
