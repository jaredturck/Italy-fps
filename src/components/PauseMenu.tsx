import { useEffect, useRef } from "react";
import { BOT_DIFFICULTY_RANGE, DEFAULT_SENSITIVITY, SENSITIVITY_RANGE } from "../general/settings";

type PauseMenuProps = {
  sensitivity: number;
  onSensitivityChange: (value: number) => void;
  botsEnabled: boolean;
  onBotsEnabledChange: (value: boolean) => void;
  botDifficulty: number;
  onBotDifficultyChange: (value: number) => void;
  onResume: () => void;
};

function difficultyLabel(value: number): string {
  if (value < 35) return "Easy";
  if (value > 65) return "Hard";
  return "Medium";
}

const PANEL_FOCUS = "focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-green focus-visible:outline-offset-[3px]";

export default function PauseMenu({ sensitivity, onSensitivityChange, botsEnabled, onBotsEnabledChange, botDifficulty, onBotDifficultyChange, onResume }: PauseMenuProps) {
  const resumeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    resumeRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section className="absolute inset-0 z-[2] grid place-items-center p-4 rounded-[10px] bg-[#172b25a6] backdrop-blur-[3px]" aria-labelledby="pause-heading">
      <div className="w-[min(100%,340px)] p-[26px] border border-[#d6d9cc] rounded-xl bg-cream shadow-[0_12px_40px_#10251c45] text-center">
        <h2 id="pause-heading" className="font-serif text-[30px] font-medium tracking-[-0.045em] text-pine">Game paused</h2>
        <p className="mt-2 text-muted text-[15px] leading-[1.5]">Your position will stay here while the game is paused.</p>
        <div className="grid gap-[10px] my-[18px] py-[14px] border-y border-line text-left">
          <h3 className="text-[17px] font-bold">Settings</h3>
          <label className="flex justify-between gap-3 text-sm" htmlFor="mouse-sensitivity">Mouse sensitivity <output className="[font-variant-numeric:tabular-nums]" htmlFor="mouse-sensitivity">{sensitivity.toFixed(2)}×</output></label>
          <input id="mouse-sensitivity" className={`w-full accent-green ${PANEL_FOCUS}`} type="range" min={SENSITIVITY_RANGE.min} max={SENSITIVITY_RANGE.max}
            step={SENSITIVITY_RANGE.step} value={sensitivity} onChange={(event) => onSensitivityChange(Number(event.target.value))} />
          <button className={`justify-self-start w-auto m-0 px-0 py-[3px] border-0 rounded-[7px] bg-transparent text-[13px] text-pine underline [font-weight:650] cursor-pointer hover:bg-transparent hover:text-pine-dark ${PANEL_FOCUS}`} type="button" onClick={() => onSensitivityChange(DEFAULT_SENSITIVITY)}>Reset sensitivity</button>
          <label className="flex justify-between gap-3 text-sm" htmlFor="bot-difficulty">Bot difficulty <output className="[font-variant-numeric:tabular-nums]" htmlFor="bot-difficulty">{difficultyLabel(botDifficulty)}</output></label>
          <input id="bot-difficulty" className={`w-full accent-green ${PANEL_FOCUS}`} type="range" min={BOT_DIFFICULTY_RANGE.min} max={BOT_DIFFICULTY_RANGE.max}
            step={BOT_DIFFICULTY_RANGE.step} value={botDifficulty} onChange={(event) => onBotDifficultyChange(Number(event.target.value))} />
          <div className="flex items-center justify-between gap-3 text-sm">
            <span id="bots-toggle-label">Bots</span>
            <button className={`relative h-[31px] w-[51px] shrink-0 rounded-full border-0 cursor-pointer transition-colors duration-200 ${botsEnabled ? "bg-[#34c759]" : "bg-[#c9cdc0]"} ${PANEL_FOCUS}`} type="button" role="switch" aria-checked={botsEnabled} aria-labelledby="bots-toggle-label" onClick={() => onBotsEnabledChange(!botsEnabled)}>
              <span className={`absolute top-[2px] left-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_2px_6px_#00000040] transition-transform duration-200 ${botsEnabled ? "translate-x-[20px]" : "translate-x-0"}`} />
            </button>
          </div>
        </div>
        <button ref={resumeRef} className={`w-full mt-5 px-4 py-[11px] border-0 rounded-[7px] bg-pine text-white [font-weight:650] cursor-pointer hover:bg-pine-dark ${PANEL_FOCUS}`} type="button" onClick={onResume}>Resume game</button>
      </div>
    </section>
  );
}
