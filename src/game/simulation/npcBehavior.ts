// Game-only encounter timing and probability. All times are in seconds.
export type NpcTuning = {
  range: number;
  viewHalfAngle: number;
  reaction: number;
  turnRate: number;
  searchSeconds: number;
  shotInterval: number;
  damage: number;
};

export const NPC_TUNING: NpcTuning = Object.freeze({
  range: 28,
  viewHalfAngle: Math.PI * 0.42,
  reaction: 0.7,
  turnRate: 3.2,
  searchSeconds: 3.5,
  shotInterval: 0.65,
  damage: 12
});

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
        nextYaw += clamp(angleDifference(target, yaw), -tuning.turnRate * dt, tuning.turnRate * dt);
      }
      if (mode === "engage") {
        cooldown -= dt;
        if (cooldown <= 0 && Math.abs(angleDifference(lastBearing, nextYaw)) < 0.32) {
          fire = true;
          // Accuracy improves with sustained stillness and drops while moving.
          const accuracy = clamp(0.16 + Math.min(stationaryTime, 2.5) * 0.17 -
            Math.min(player.speed || 0, 4.2) * 0.022, 0.06, 0.65);
          hit = random() < accuracy;
          cooldown = tuning.shotInterval * (0.75 + random() * 0.5);
        }
      }
      return { mode, yaw: nextYaw, fire, hit };
    }
  };
}
