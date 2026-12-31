import type { ScoreRow } from "../game/simulation/scoreState";

type ScoreboardProps = {
  rows: ScoreRow[];
};

export default function Scoreboard({ rows }: ScoreboardProps) {
  return (
    <div className="absolute inset-0 z-[5] flex items-center justify-center pointer-events-none" aria-label="Scoreboard">
      <div className="border border-[#ffffff38] rounded-md bg-[#182820e6] [font-family:monospace] text-[#fffdf4] px-5 py-4 min-w-[430px] shadow-[0_8px_24px_#26342c33]">
        <h2 className="text-center text-[15px] tracking-[0.25em] mb-3">SCOREBOARD</h2>
        <table className="w-full text-[13px] border-collapse">
          <thead>
            <tr className="text-[#d1dfd5]">
              <th className="py-1 pr-4 text-left font-normal">Player</th>
              <th className="py-1 px-3 text-right font-normal">Kills</th>
              <th className="py-1 px-3 text-right font-normal">Deaths</th>
              <th className="py-1 px-3 text-right font-normal">Headshots</th>
              <th className="py-1 pl-3 text-right font-normal">Points</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className={row.player ? "text-[#ffd98a] font-bold" : undefined}>
                <td className="py-1 pr-4">{row.name}</td>
                <td className="py-1 px-3 text-right">{row.kills}</td>
                <td className="py-1 px-3 text-right">{row.deaths}</td>
                <td className="py-1 px-3 text-right">{row.headshots}</td>
                <td className="py-1 pl-3 text-right">{row.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-center text-[11px] text-[#d1dfd5]">Head 25 · Body 10 · Legs &amp; feet 5 · Kill bonus 50</p>
      </div>
    </div>
  );
}
