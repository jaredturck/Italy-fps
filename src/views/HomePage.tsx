import { Link } from "react-router-dom";
import GameCanvas from "../components/GameCanvas";
import { SITE_NAME } from "../general/site";

const CONTENT_WIDTH = "mx-auto w-[min(100%_-_96px,1320px)] max-[800px]:w-[min(100%_-_48px,1320px)] max-[600px]:w-[calc(100%_-_32px)]";
const LINK_FOCUS = "focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-green focus-visible:outline-offset-4 focus-visible:rounded-[3px]";

export default function HomePage() {
  return (
    <>
      <div className={`${CONTENT_WIDTH} pt-4 pb-3 max-[600px]:pt-[14px] min-[801px]:flex min-[801px]:items-center min-[801px]:gap-6`}>
        <h1 className="font-serif text-[clamp(42px,5.2vw,76px)] font-medium leading-[1.06] tracking-[-0.055em] text-rust min-[801px]:shrink-0">{SITE_NAME}</h1>
        <p className="text-muted text-[clamp(16px,1.4vw,19px)] leading-[1.55] mt-[10px] max-w-[760px] min-[801px]:mt-0 min-[801px]:max-w-none">A first-person game set in Italy, inspired by colorful façades, narrow passages, and a central courtyard.</p>
      </div>
      <GameCanvas />
      <section className={`${CONTENT_WIDTH} flex items-center justify-between gap-5 pt-[26px] pb-9 max-[600px]:flex-col max-[600px]:items-start max-[600px]:gap-3 max-[600px]:pt-5 max-[600px]:pb-7`} aria-labelledby="explore-heading">
        <h2 id="explore-heading" className="font-serif text-[clamp(24px,2.3vw,34px)] font-medium tracking-[-0.045em] leading-[1.2]">Explore the project</h2>
        <div className="flex gap-[10px]">
          <Link to="/map" className={`inline-flex items-center justify-between gap-5 px-[15px] py-[10px] border border-[#d6d9cc] rounded-[7px] bg-cream text-sm font-semibold transition-[border-color,background-color] duration-150 hover:border-green hover:bg-[#eef5e9] ${LINK_FOCUS}`}>The Map <span className="text-green text-[17px] leading-none" aria-hidden="true">↗</span></Link>
          <Link to="/architecture" className={`inline-flex items-center justify-between gap-5 px-[15px] py-[10px] border border-[#d6d9cc] rounded-[7px] bg-cream text-sm font-semibold transition-[border-color,background-color] duration-150 hover:border-green hover:bg-[#eef5e9] ${LINK_FOCUS}`}>Architecture <span className="text-green text-[17px] leading-none" aria-hidden="true">↗</span></Link>
        </div>
      </section>
    </>
  );
}
