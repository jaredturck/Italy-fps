import { scopeFov, SCOPE_ZOOMS } from '../game/weaponState'

export function ScopeOverlay({ level, shot }) {
  const zoom = SCOPE_ZOOMS[level]
  return (
    <div className="scope-overlay" role="img" aria-label={`Scope level ${level}, ${zoom} times magnification`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <circle cx="50" cy="50" r="43" fill="none" stroke="#263332" strokeWidth=".4" />
        <g stroke="#111b19" strokeWidth=".22">
          <path d="M7 50H93 M50 7V93" fill="none" />
          {[-32, -24, -16, -8, 8, 16, 24, 32].map((offset) => (
            <g key={offset}>
              <path d={`M${50 + offset} 48.8v2.4 M48.8 ${50 + offset}h2.4`} />
            </g>
          ))}
        </g>
        <rect x="30" y="77" width="40" height="10" rx="1.4" fill="#172321" fillOpacity=".82" />
        <g fill="#d4eddb" textAnchor="middle" fontFamily="monospace">
          <text x="50" y="81.2" fontSize="2.25">{zoom.toFixed(1)}×  ·  ZOOM {level}/2</text>
          <text x="50" y="84.7" fontSize="1.8">FOV {scopeFov(zoom).toFixed(1)}°</text>
        </g>
      </svg>
      {shot > 0 && <div key={shot} className="scope-shot-flash" aria-hidden="true" />}
    </div>
  )
}
