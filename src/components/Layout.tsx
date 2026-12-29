import { useEffect } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { SITE_NAME } from "../general/site";

type NavItem = {
  to: string;
  label: string;
  end?: boolean;
};

const LINKS: NavItem[] = [
  { to: "/", label: "Home", end: true },
  { to: "/map", label: "Map" },
  { to: "/architecture", label: "Architecture" }
];

const CONTENT_WIDTH = "mx-auto w-[min(100%_-_96px,1320px)] max-[800px]:w-[min(100%_-_48px,1320px)] max-[600px]:w-[calc(100%_-_32px)]";
const LINK_FOCUS = "focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-green focus-visible:outline-offset-4 focus-visible:rounded-[3px]";

export default function Layout() {
  const { pathname } = useLocation();

  useEffect(() => {
    const page = LINKS.find((link) => link.to === pathname);
    document.title = page && page.to !== "/" ? `${page.label} — ${SITE_NAME}` : SITE_NAME;
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-cream border-b border-line border-t-4 border-t-transparent [border-image:linear-gradient(to_right,#27805e_0_33.33%,#e9e2d3_33.33%_66.66%,#df5547_66.66%_100%)_1]">
        <div className={`${CONTENT_WIDTH} flex items-center justify-between min-h-[72px] gap-5 max-[600px]:min-h-[62px] max-[600px]:gap-3`}>
          <Link to="/" className={`inline-flex items-center gap-[11px] shrink-0 text-[21px] [font-weight:750] tracking-[-0.055em] max-[600px]:gap-[7px] max-[600px]:text-[17px] max-[360px]:text-[15px] ${LINK_FOCUS}`} aria-label={`${SITE_NAME} home`}>
            <span className="inline-flex w-[34px] h-[26px] overflow-hidden rounded-[5px] border border-[#d8d8cc] max-[600px]:w-[25px] max-[600px]:h-5" aria-hidden="true">
              <i className="flex-1 bg-green" />
              <i className="flex-1 bg-cream" />
              <i className="flex-1 bg-coral" />
            </span>
            <span>{SITE_NAME}</span>
          </Link>
          <nav className="flex items-center gap-[30px] self-stretch max-[600px]:gap-[14px] max-[360px]:gap-[9px]" aria-label="Main navigation">
            {LINKS.map(({ to, label, end }) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => `relative flex items-center text-[15px] [font-weight:550] transition-colors duration-150 max-[600px]:text-[13px] max-[360px]:text-xs ${LINK_FOCUS} ${isActive ? "text-ink after:content-[''] after:absolute after:h-[3px] after:-bottom-px after:left-0 after:right-0 after:bg-coral after:rounded-t-[3px]" : "text-muted hover:text-ink"}`}>
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="flex-1"><Outlet /></main>
    </div>
  );
}
