import { useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { siteName } from '../data/site'

const links = [
  { to: '/', label: 'Home', end: true },
  { to: '/map', label: 'Map' },
  { to: '/architecture', label: 'Architecture' },
]

export function Layout() {
  const { pathname } = useLocation()

  useEffect(() => {
    const page = links.find((link) => link.to === pathname)
    document.title = page && page.to !== '/' ? `${page.label} — ${siteName}` : siteName
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="site-layout min-h-screen flex flex-col">
      <header className="site-header">
        <div className="header-content content-width flex items-center justify-between">
          <Link to="/" className="wordmark inline-flex items-center" aria-label={`${siteName} home`}>
            <span className="flag-mark" aria-hidden="true"><i /><i /><i /></span>
            <span>{siteName}</span>
          </Link>
          <nav className="site-nav flex items-center" aria-label="Main navigation">
            {links.map(({ to, label, end }) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}>
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="flex-1"><Outlet /></main>
    </div>
  )
}
