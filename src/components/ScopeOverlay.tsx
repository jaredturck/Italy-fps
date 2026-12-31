type ScopeOverlayProps = {
  level: number;
  shot: number;
  zoom: number;
  fov: number;
  readout?: string;
};

export default function ScopeOverlay({ level, shot, zoom, fov, readout }: ScopeOverlayProps) {
  return (
    <div className="absolute inset-0 z-[1] overflow-hidden rounded-[10px] pointer-events-none bg-[radial-gradient(circle_closest-side,transparent_0_81%,#10151588_84%,#050808_88%)]" role="img" aria-label={`Scope level ${level}, ${zoom} times magnification`}>
      <svg className="block w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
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
          {readout
            ? <text x="50" y="83.4" fontSize="2.25">{readout}</text>
            : <>
              <text x="50" y="81.2" fontSize="2.25">{zoom.toFixed(1)}×  ·  ZOOM {level}/2</text>
              <text x="50" y="84.7" fontSize="1.8">FOV {fov.toFixed(1)}°</text>
            </>}
        </g>
      </svg>
      {shot > 0 && <div key={shot} className="absolute inset-0 pointer-events-none opacity-0 bg-[radial-gradient(circle_closest-side,#ffc68030,transparent_75%)] animate-scope-shot motion-reduce:animate-none" aria-hidden="true" />}
    </div>
  );
}
