import { ARCHITECTURE_RENDERS } from "../data/architecture";

const CONTENT_WIDTH = "mx-auto w-[min(100%_-_96px,1320px)] max-[800px]:w-[min(100%_-_48px,1320px)] max-[600px]:w-[calc(100%_-_32px)]";
const SECTION_HEADING = "font-serif text-[clamp(24px,2.3vw,34px)] font-medium tracking-[-0.045em] leading-[1.2]";

export default function ArchitecturePage() {
  return (
    <div className={`${CONTENT_WIDTH} pt-[42px] pb-[60px] max-[600px]:pt-[26px] max-[600px]:pb-9`}>
      <div className="mb-[26px]">
        <h1 className="font-serif text-[clamp(42px,5.2vw,76px)] font-medium leading-[1.06] tracking-[-0.055em] text-pine">Architecture</h1>
        <p className="text-muted text-[clamp(16px,1.4vw,19px)] leading-[1.55] mt-[10px] max-w-[760px]">Blender renders of the Italian quarter and its game assets.</p>
      </div>
      <section aria-labelledby="renders-title" className="mt-[30px]">
        <h2 id="renders-title" className={SECTION_HEADING}>Blender renders</h2>
        <div className="grid grid-cols-3 gap-[15px] mt-[14px] max-[800px]:grid-cols-2 max-[600px]:grid-cols-1">
          {ARCHITECTURE_RENDERS.map((render) => (
            <figure className="overflow-hidden bg-cream border border-line rounded-lg" key={render.image}>
              <img className="block w-full aspect-[4/3] object-cover" src={render.image} alt={render.alt} loading="lazy" />
              <figcaption className="p-[15px_17px]">
                <h3 className="text-lg font-bold tracking-[-0.035em]">{render.title}</h3>
                <p className="text-muted text-[15px] leading-[1.55] mt-[5px]">{render.description}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
      <section aria-labelledby="characters-title" className="mt-[30px]">
        <h2 id="characters-title" className={SECTION_HEADING}>Character models</h2>
        <div className="grid grid-cols-3 gap-[15px] mt-[14px] max-[800px]:grid-cols-2 max-[600px]:grid-cols-1">
          <figure className="overflow-hidden bg-cream border border-line rounded-lg col-span-full">
            <img className="block w-full aspect-[1600/850] object-contain" src={`${import.meta.env.BASE_URL}architecture/character-lineup.webp`} alt="Four rigged uniformed characters in olive, forest, sand and slate camouflage" loading="lazy" />
            <figcaption className="p-[15px_17px]">
              <h3 className="text-lg font-bold tracking-[-0.035em]">Player and NPC lineup</h3>
              <p className="text-muted text-[15px] leading-[1.55] mt-[5px]">The player is followed by the Ridge, Dune and Slate NPC variants.</p>
            </figcaption>
          </figure>
        </div>
      </section>
    </div>
  );
}
