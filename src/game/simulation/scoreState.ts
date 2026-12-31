import type { HitZone } from "./health.ts";

// Points are scored per hit and depend on where the shot lands; a kill adds
// a flat bonus on top. Kills and deaths are tracked separately from points,
// so the points column is not just a dressed-up kill count.
export const HIT_POINTS: Readonly<Record<HitZone, number>> = Object.freeze({ head: 25, body: 10, leg: 5, foot: 5 });
export const KILL_POINTS = 50;

export type ScoreEntry = {
  id: string;
  name: string;
  player: boolean;
};

export type ScoreRow = ScoreEntry & {
  kills: number;
  deaths: number;
  points: number;
  headshots: number;
};

export type ScoreState = {
  recordHit: (id: string, zone: HitZone) => void;
  recordKill: (attackerId: string, victimId: string) => void;
  snapshot: () => ScoreRow[];
  reset: () => void;
};

export function createScoreState(entries: ScoreEntry[]): ScoreState {
  const rows = new Map<string, ScoreRow>();
  for (const entry of entries) {
    rows.set(entry.id, { ...entry, kills: 0, deaths: 0, points: 0, headshots: 0 });
  }

  return {
    recordHit(id, zone) {
      const row = rows.get(id);
      if (!row) return;
      row.points += HIT_POINTS[zone] ?? HIT_POINTS.body;
      if (zone === "head") row.headshots += 1;
    },
    recordKill(attackerId, victimId) {
      const attacker = rows.get(attackerId);
      const victim = rows.get(victimId);
      if (!attacker || !victim) return;
      attacker.kills += 1;
      attacker.points += KILL_POINTS;
      victim.deaths += 1;
    },
    snapshot() {
      return [...rows.values()]
        .map((row) => ({ ...row }))
        .sort((a, b) => b.points - a.points || b.kills - a.kills || a.name.localeCompare(b.name));
    },
    reset() {
      for (const row of rows.values()) {
        row.kills = 0;
        row.deaths = 0;
        row.points = 0;
        row.headshots = 0;
      }
    }
  };
}
