// Game-only encounter timing and probability. All times are in seconds.
export type NpcTuning = {
  range: number;
  viewHalfAngle: number;
  reaction: number;
  turnRate: number;
  searchSeconds: number;
  shotInterval: number;
  damage: number;
  accuracyScale: number;
};

export const NPC_TUNING: NpcTuning = Object.freeze({
  range: 28,
  viewHalfAngle: Math.PI * 0.42,
  reaction: 0.7,
  turnRate: 3.2,
  searchSeconds: 3.5,
  shotInterval: 0.65,
  damage: 12,
  accuracyScale: 1
});

const clampLevel = (x: number): number => Math.max(0, Math.min(1, x));

export type DifficultyBand = {
  name: string;
  t: number;
  harmless: boolean;
};

// The difficulty slider's five named settings. The level here is the
// slider's own value in points (0–100, as persisted in the settings).
// Each band is a fixed step of the tuning scale, so a band plays
// exactly the same wherever inside it the slider sits. Harmless is
// its own thing rather than a tuning step: at 0 the bots never
// engage at all (the NPC manager enforces that), so their tuning
// never comes up.
export function difficultyBand(level: number): DifficultyBand {
  const value = Number.isFinite(level) ? Math.round(Math.max(0, Math.min(100, level))) : 50;
  if (value <= 0) return { name: "Harmless", t: 0, harmless: true };
  if (value <= 25) return { name: "Easy", t: 0.25, harmless: false };
  if (value <= 50) return { name: "Medium", t: 0.5, harmless: false };
  if (value <= 75) return { name: "Hard", t: 0.75, harmless: false };
  return { name: "Very Hard", t: 1, harmless: false };
}

// Bot tuning for a difficulty given as a fraction (0 easiest, 1
// hardest). The fraction selects a band — Medium (0.5) reproduces
// NPC_TUNING exactly, the game as originally tuned. Easier bots react
// slower, turn slower, shoot less often, hit less and hurt less;
// harder bots do the opposite on every axis.
export function tuningForDifficulty(level: number): NpcTuning {
  const t = difficultyBand(clampLevel(level) * 100).t;
  return {
    range: NPC_TUNING.range,
    viewHalfAngle: NPC_TUNING.viewHalfAngle,
    reaction: NPC_TUNING.reaction * (1.5 - t),
    turnRate: NPC_TUNING.turnRate * (0.7 + 0.6 * t),
    searchSeconds: NPC_TUNING.searchSeconds,
    shotInterval: NPC_TUNING.shotInterval * (1.4 - 0.8 * t),
    damage: Math.round(NPC_TUNING.damage * (0.5 + t)),
    accuracyScale: 0.45 + 1.1 * t
  };
}

export type NpcMode = "patrol" | "engage" | "search";

export type NpcPose = {
  x: number;
  z: number;
  yaw: number;
};

export type NpcPlayerState = {
  x: number;
  z: number;
  speed: number;
};

export type NpcBehaviorUpdate = {
  mode: NpcMode;
  yaw: number;
  fire: boolean;
  hit: boolean;
};

export type NpcBehavior = {
  reset: () => void;
  mode: NpcMode;
  update: (dt: number, pose: NpcPose, player: NpcPlayerState, visible: boolean) => NpcBehaviorUpdate;
};

const angleDifference = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));

export function createNpcBehavior(random: () => number = Math.random, tuning: NpcTuning = NPC_TUNING): NpcBehavior {
  let mode: NpcMode = "patrol";
  let seenTime = 0;
  let searchTime = 0;
  let cooldown = 0;
  let lastBearing = 0;
  let stationaryTime = 0;

  function reset() {
    mode = "patrol";
    seenTime = searchTime = cooldown = stationaryTime = 0;
    lastBearing = 0;
  }

  return {
    reset,
    get mode() { return mode; },
    update(dt, { x, z, yaw }, player, visible) {
      dt = clamp(dt, 0, 0.1);
      const dx = player.x - x, dz = player.z - z;
      const distance = Math.hypot(dx, dz);
      const bearing = Math.atan2(dx, dz);
      const inView = visible && distance <= tuning.range &&
        (mode !== "patrol" || Math.abs(angleDifference(bearing, yaw)) <= tuning.viewHalfAngle);
      let fire = false, hit = false;
      if (inView) {
        if (mode === "patrol" || mode === "search") {
          seenTime = 0;
          cooldown = tuning.reaction * (0.8 + random() * 0.4);
        }
        mode = "engage";
        seenTime += dt;
        lastBearing = bearing;
        searchTime = 0;
        stationaryTime = player.speed > 0.3 ? 0 : stationaryTime + dt;
      } else if (mode === "engage") {
        mode = "search";
        searchTime = 0;
        stationaryTime = 0;
      } else if (mode === "search") {
        searchTime += dt;
        if (searchTime >= tuning.searchSeconds) reset();
      }

      let nextYaw = yaw;
      if (mode !== "patrol") {
        const target = lastBearing + (mode === "search" ? Math.sin(searchTime * 3) * 0.65 : 0);
        // Tracking a target is harder the closer it gets: at range the bot
        // turns at full rate, but up close a fast player crosses its view
        // quicker than it can follow, so sprinting around it really does
        // reach its back instead of it snapping round to face you.
        const turnRate = tuning.turnRate * clamp(distance / 6, 0.45, 1);
        nextYaw += clamp(angleDifference(target, yaw), -turnRate * dt, turnRate * dt);
      }
      if (mode === "engage") {
        cooldown -= dt;
        if (cooldown <= 0 && Math.abs(angleDifference(lastBearing, nextYaw)) < 0.32) {
          fire = true;
          // Accuracy improves with sustained stillness and drops while moving.
          const accuracy = clamp((0.16 + Math.min(stationaryTime, 2.5) * 0.17 -
            Math.min(player.speed || 0, 4.2) * 0.022) * tuning.accuracyScale, 0.06, 0.65);
          hit = random() < accuracy;
          cooldown = tuning.shotInterval * (0.75 + random() * 0.5);
        }
      }
      return { mode, yaw: nextYaw, fire, hit };
    }
  };
}
