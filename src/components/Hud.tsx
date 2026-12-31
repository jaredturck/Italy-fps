import ScopeOverlay from "./ScopeOverlay";
import type { PlayerWeaponChange } from "../game/input/playerController";
import type { GameAmmoChange } from "../game/scene/createGameScene";

export type HudHit = {
  count: number;
  eliminated: boolean;
};

type HudProps = {
  isPaused: boolean;
  weapon: PlayerWeaponChange;
  ammo: GameAmmoChange;
  health: number;
  damageCount: number;
  hit: HudHit;
  scopedShot: number;
  zoom: number;
  fov: number;
};

const HUD_PANEL = "border border-[#ffffff38] rounded-md bg-[#182820bd] [font-family:monospace] pointer-events-none";

export default function Hud({ isPaused, weapon, ammo, health, damageCount, hit, scopedShot, zoom, fov }: HudProps) {
  if (isPaused) return null;

  const isScoped = weapon.weapon === "awp" && weapon.scopeLevel > 0;

  return (
    <>
      {damageCount > 0 &&
        <div key={damageCount} className="absolute inset-0 rounded-[10px] pointer-events-none shadow-[inset_0_0_65px_18px_#b52419a6] animate-damage-fade motion-reduce:[animation-duration:0.15s]" aria-hidden="true" />}
      {health > 0 && !isScoped &&
        <div className="absolute left-1/2 top-1/2 z-[3] pointer-events-none w-[14px] h-[14px] -ml-[7px] -mt-[7px] [filter:drop-shadow(0_0_1px_#17221c)] before:content-[''] before:absolute before:bg-white before:rounded-[1px] before:w-[14px] before:h-[2px] before:top-[6px] before:left-0 after:content-[''] after:absolute after:bg-white after:rounded-[1px] after:w-[2px] after:h-[14px] after:top-0 after:left-[6px]" aria-hidden="true" />}
      {hit.count > 0 &&
        <div key={hit.count} className={`absolute left-1/2 top-1/2 z-[3] pointer-events-none animate-hit-marker ${hit.eliminated ? "text-[#ff8174]" : "text-white"}`} aria-hidden="true">
          <i className="absolute w-[2px] h-[7px] bg-current rounded-[1px] translate-x-[-6px] translate-y-[-10px] rotate-[-45deg]" />
          <i className="absolute w-[2px] h-[7px] bg-current rounded-[1px] translate-x-[5px] translate-y-[-10px] rotate-45" />
          <i className="absolute w-[2px] h-[7px] bg-current rounded-[1px] translate-x-[-6px] translate-y-[4px] rotate-45" />
          <i className="absolute w-[2px] h-[7px] bg-current rounded-[1px] translate-x-[5px] translate-y-[4px] rotate-[-45deg]" />
        </div>}
      {isScoped
        ? <ScopeOverlay level={weapon.scopeLevel} shot={scopedShot} zoom={zoom} fov={fov} />
        : <div className={`absolute left-4 bottom-4 flex items-baseline gap-3 px-3 py-2 text-[#fffdf4] ${HUD_PANEL}`} aria-live="polite">
          <strong className="text-[15px]">{weapon.weapon === "smoke" ? "Smoke" : weapon.weapon === "rifle" ? "AK-47" : "AWP"}</strong>
          <span className="text-[11px] text-[#d1dfd5]">{weapon.weapon === "smoke" ? "G · Stow" : "Q · Switch · G · Smoke"}</span>
        </div>}
      {weapon.weapon === "smoke" && <div className={`absolute right-4 bottom-4 z-[2] flex items-baseline gap-[7px] px-3 py-[7px] text-base [line-height:normal] text-[#d1dfd5] ${HUD_PANEL}`}>L · Short / R · Long · Hold to charge</div>}
      {weapon.weapon !== "smoke" && <div className={`absolute right-4 bottom-4 z-[2] flex items-baseline gap-[7px] px-3 py-[7px] text-base [line-height:normal] text-[#d1dfd5] ${HUD_PANEL}`} aria-label={`${ammo.rounds} loaded, ${ammo.reserve} rounds in reserve`}>
        <strong className="text-[#fffdf4] text-[26px]">{ammo.rounds}</strong><span className="opacity-65">/</span><span>{ammo.reserve}</span>
        {ammo.reloading && <small className="text-[11px]" role="status">Reloading</small>}
      </div>}
      <div className={`absolute left-4 bottom-16 z-[2] w-32 px-[10px] py-[7px] text-sm [line-height:normal] text-[#fffdf4] ${HUD_PANEL}`}>
        <div className="flex items-baseline gap-[5px]"><strong className="text-[22px]">{health}</strong><span>/ 100</span></div>
        <div className="h-[5px] mt-[3px] overflow-hidden rounded-[3px] bg-[#ffffff30]" role="meter" aria-label="Health" aria-valuemin={0} aria-valuemax={100} aria-valuenow={health}>
          <div className="h-full bg-[#91d59b] [transition:width_150ms_ease]" style={{ width: `${health}%` }} />
        </div>
      </div>
    </>
  );
}
