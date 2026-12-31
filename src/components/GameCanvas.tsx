import { useEffect, useRef, useState } from "react";
import DefeatOverlay from "./DefeatOverlay";
import Hud from "./Hud";
import Scoreboard from "./Scoreboard";
import PauseMenu from "./PauseMenu";
import InventoryMenu from "./InventoryMenu";
import { SCOPE_ZOOMS, scopeFov } from "../game/simulation/weaponState";
import type { PlayerWeaponChange } from "../game/input/playerController";
import type { GameAmmoChange, GameHandle, GameScoreRow } from "../game/scene/createGameScene";
import { normalizeBotDifficulty, normalizeSensitivity, readSettings, saveSettings } from "../general/settings";
import type { SettingsStorage } from "../general/settings";
import { startBackgroundMusic, stopBackgroundMusic } from "../game/scene/backgroundMusic";

type HudState = {
  isPaused: boolean;
  weapon: PlayerWeaponChange;
  scopedShot: number;
  ammo: GameAmmoChange;
  health: number;
  damageCount: number;
  score: GameScoreRow[];
  error: string;
};

const INITIAL_HUD_STATE: HudState = {
  isPaused: false,
  weapon: { weapon: "rifle", scopeLevel: 0, aiming: false, secondary: "awp" },
  scopedShot: 0,
  ammo: { rounds: 30, magazines: 0, reserve: 60, reloading: false },
  health: 100,
  damageCount: 0,
  score: [],
  error: ""
};

const CONTENT_WIDTH = "mx-auto w-[min(100%_-_96px,1320px)] max-[800px]:w-[min(100%_-_48px,1320px)] max-[600px]:w-[calc(100%_-_32px)]";
const CANVAS_HEIGHTS = "[height:clamp(400px,calc(100vh_-_210px),1440px)] supports-[height:100svh]:[height:clamp(400px,calc(100svh_-_210px),1440px)] min-[801px]:[height:clamp(440px,calc(100vh_-_176px),1440px)] min-[801px]:supports-[height:100svh]:[height:clamp(440px,calc(100svh_-_176px),1440px)] max-[600px]:[height:clamp(360px,calc(100vh_-_210px),1000px)] max-[600px]:supports-[height:100svh]:[height:clamp(360px,calc(100svh_-_210px),1000px)]";

// The white-out from a flashbang: fully white while the blind is strong,
// then fading over the last stretch as sight comes back.
function FlashOverlay({ duration, peak }: { duration: number; peak: number }) {
  const [opacity, setOpacity] = useState(peak);
  useEffect(() => {
    const started = performance.now();
    const fade = Math.min(1.2, duration * 0.45);
    let frame = 0;
    const tick = () => {
      const remaining = duration - (performance.now() - started) / 1000;
      if (remaining <= 0) { setOpacity(0); return; }
      setOpacity(peak * Math.min(1, remaining / fade));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [duration, peak]);
  if (opacity <= 0) return null;
  return <div className="absolute inset-0 z-[4] rounded-[10px] bg-white pointer-events-none" style={{ opacity }} aria-hidden="true" />;
}

function getStorage(): SettingsStorage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

export default function GameCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<GameHandle | null>(null);
  const [sensitivity, setSensitivity] = useState(() => readSettings(getStorage()).sensitivity);
  const sensitivityRef = useRef(sensitivity);
  const [botsEnabled, setBotsEnabled] = useState(() => readSettings(getStorage()).botsEnabled);
  const botsRef = useRef(botsEnabled);
  const [botDifficulty, setBotDifficulty] = useState(() => readSettings(getStorage()).botDifficulty);
  const difficultyRef = useRef(botDifficulty);
  const [hud, setHud] = useState<HudState>(INITIAL_HUD_STATE);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [flashBlind, setFlashBlind] = useState<{ duration: number; peak: number; id: number } | null>(null);
  const flashIdRef = useRef(0);

  useEffect(() => {
    if (!inventoryOpen) return;
    function keydown(event: KeyboardEvent) {
      if (event.code === "KeyI" || event.code === "Escape") {
        event.preventDefault();
        gameRef.current?.closeInventory();
      }
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [inventoryOpen]);

  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (event.code === "Tab") {
        event.preventDefault();
        setShowScoreboard(true);
      }
    }
    function keyup(event: KeyboardEvent) {
      if (event.code === "Tab") setShowScoreboard(false);
    }
    function blur() { setShowScoreboard(false); }
    window.addEventListener("keydown", keydown);
    window.addEventListener("keyup", keyup);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("keyup", keyup);
      window.removeEventListener("blur", blur);
    };
  }, []);

  useEffect(() => {
    let game: GameHandle | undefined;
    let cancelled = false;
    import("../game/scene/createGameScene")
      .then(({ createGameScene }) => {
        if (cancelled) return;
        game = createGameScene(canvasRef.current!, {
          onPauseChange(value) {
            if (!cancelled) {
              setHud((current) => ({ ...current, isPaused: value, scopedShot: value ? 0 : current.scopedShot }));
            }
          },
          onInventoryChange(value) {
            if (!cancelled) setInventoryOpen(value);
          },
          onWeaponChange(value) {
            if (!cancelled) {
              setHud((current) => ({ ...current, weapon: value, scopedShot: 0 }));
            }
          },
          onScopedShot() {
            if (!cancelled) setHud((current) => ({ ...current, scopedShot: current.scopedShot + 1 }));
          },
          onAmmoChange(value) {
            if (!cancelled) setHud((current) => ({ ...current, ammo: value }));
          },
          onHealthChange(value) {
            if (!cancelled) setHud((current) => ({ ...current, health: value }));
          },
          onDamage() {
            if (!cancelled) setHud((current) => ({ ...current, damageCount: current.damageCount + 1 }));
          },
          onScoreChange(rows) {
            if (!cancelled) setHud((current) => ({ ...current, score: rows }));
          },
          onFlashBlind(duration) {
            if (!cancelled) setFlashBlind({ duration, peak: Math.min(1, duration / 3), id: ++flashIdRef.current });
          }
        });
        gameRef.current = game;
        game.setSensitivity(sensitivityRef.current);
        game.setBotsEnabled(botsRef.current);
        game.setBotDifficulty(difficultyRef.current / 100);
        return game.ready;
      })
      .catch((cause) => {
        if (cancelled) return;
        console.error("Unable to start the game scene.", cause);
        setHud((current) => ({ ...current, error: "The map could not be loaded. Check WebGL support and try refreshing the page." }));
      });
    return () => {
      cancelled = true;
      game?.dispose();
      gameRef.current = null;
      stopBackgroundMusic();
    };
  }, []);

  function changeSensitivity(value: number) {
    const next = normalizeSensitivity(value);
    sensitivityRef.current = next;
    setSensitivity(next);
    gameRef.current?.setSensitivity(next);
    saveSettings(getStorage(), { sensitivity: next, botsEnabled: botsRef.current, botDifficulty: difficultyRef.current });
  }

  function changeBotsEnabled(value: boolean) {
    botsRef.current = value;
    setBotsEnabled(value);
    gameRef.current?.setBotsEnabled(value);
    saveSettings(getStorage(), { sensitivity: sensitivityRef.current, botsEnabled: value, botDifficulty: difficultyRef.current });
  }

  function changeBotDifficulty(value: number) {
    const next = normalizeBotDifficulty(value);
    difficultyRef.current = next;
    setBotDifficulty(next);
    gameRef.current?.setBotDifficulty(next / 100);
    saveSettings(getStorage(), { sensitivity: sensitivityRef.current, botsEnabled: botsRef.current, botDifficulty: next });
  }

  const zoom = SCOPE_ZOOMS[hud.weapon.scopeLevel];

  return (
    <>
      <div className={`${CONTENT_WIDTH} relative`}>
        <canvas ref={canvasRef} className={`block w-full bg-[#e2efec] rounded-[10px] shadow-[0_0_0_1px_#d4d9ce,0_8px_24px_#26342c12] cursor-grab [touch-action:none] active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-green focus-visible:[outline-offset:-2px] ${CANVAS_HEIGHTS}`} onPointerDown={() => startBackgroundMusic(`${import.meta.env.BASE_URL}audio/background-music.mp3`)} tabIndex={hud.isPaused ? -1 : 0} aria-label="Game map. Use WASD to move, G to equip smoke, R to reload, and Escape to pause." />
        <Hud isPaused={hud.isPaused} weapon={hud.weapon} ammo={hud.ammo} health={hud.health} damageCount={hud.damageCount} scopedShot={hud.scopedShot} zoom={zoom} fov={scopeFov(zoom)} />
        {flashBlind && <FlashOverlay key={flashBlind.id} duration={flashBlind.duration} peak={flashBlind.peak} />}
        {showScoreboard && !hud.isPaused && <Scoreboard rows={hud.score} />}
        {hud.health === 0 && <DefeatOverlay onRespawn={() => gameRef.current?.respawnPlayer()} />}
        {hud.isPaused && !inventoryOpen && <PauseMenu sensitivity={sensitivity} onSensitivityChange={changeSensitivity} botsEnabled={botsEnabled} onBotsEnabledChange={changeBotsEnabled} botDifficulty={botDifficulty} onBotDifficultyChange={changeBotDifficulty} onResume={() => gameRef.current?.resume()} />}
        {inventoryOpen && <InventoryMenu secondary={hud.weapon.secondary} onSelectSecondary={(weapon) => gameRef.current?.setSecondary(weapon)} onClose={() => gameRef.current?.closeInventory()} />}
      </div>
      {hud.error
        ? <p className={`${CONTENT_WIDTH} mt-[10px] text-muted text-[13px] leading-[1.5]`} role="status">{hud.error}</p>
        : <p className={`${CONTENT_WIDTH} mt-[10px] text-muted text-[13px] leading-[1.5]`}>Click to capture the mouse. Tap left click for one shot or hold it to fire the rifle or AUG continuously. Move with WASD or arrows, hold Shift to walk, and jump with Space. R reloads, Q switches weapons, 1 draws the AK-47, 2 draws your secondary weapon and 3 draws the knife — with the knife out, left click does a light underarm stab and right click a heavy overarm stab, both only reach up close, and a heavy stab landed in an enemy's back kills instantly. You carry the AK-47 plus one secondary: press I to open the inventory and choose the AWP or the AUG for that slot. Hold right mouse to aim with the AK-47 or look through the AUG's fixed 1× scope, or click to cycle AWP zoom. G is the utility key — it draws the smoke, and pressing it again swaps between the smoke and the flashbang (4 draws the flash directly). While you hold a throw, a tracer draws its arc — wall bounces included — to where it will land, or where the flashbang will pop. Both are thrown the same way; it pops about a second and a half after the throw and blinds anyone looking at it — you included — for up to five seconds, less the further it sits from the centre of their view and the further away it is. Left click throws short and right click throws long; hold either button to charge a longer, bouncier throw. Hold Tab for the scoreboard and press C to clear bullet holes. Esc pauses.</p>}
    </>
  );
}
