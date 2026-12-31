import { useEffect, useRef } from "react";
import type { SecondaryWeapon } from "../game/simulation/weaponState";

type InventoryMenuProps = {
  secondary: SecondaryWeapon;
  onSelectSecondary: (weapon: SecondaryWeapon) => void;
  onClose: () => void;
};

const PANEL_FOCUS = "focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-green focus-visible:outline-offset-[3px]";

const SECONDARY_OPTIONS: { id: SecondaryWeapon; name: string; note: string }[] = [
  { id: "awp", name: "AWP", note: "Bolt-action sniper rifle with a zoom scope." },
  { id: "aug", name: "AUG", note: "Full-auto rifle with a fixed 1× scope, handled like the AK-47." }
];

export default function InventoryMenu({ secondary, onSelectSecondary, onClose }: InventoryMenuProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section className="absolute inset-0 z-[2] grid place-items-center p-4 rounded-[10px] bg-[#172b25a6] backdrop-blur-[3px]" aria-labelledby="inventory-heading">
      <div className="w-[min(100%,340px)] p-[26px] border border-[#d6d9cc] rounded-xl bg-cream shadow-[0_12px_40px_#10251c45] text-center">
        <h2 id="inventory-heading" className="font-serif text-[30px] font-medium tracking-[-0.045em] text-pine">Inventory</h2>
        <p className="mt-2 text-muted text-[15px] leading-[1.5]">You carry two weapons. Pick which one fills the secondary slot.</p>
        <div className="grid gap-[10px] my-[18px] py-[14px] border-y border-line text-left">
          <div>
            <h3 className="text-[13px] font-bold uppercase tracking-wide text-muted">Primary · key 1</h3>
            <div className="mt-[6px] px-[12px] py-[10px] border border-pine rounded-[7px] bg-white/60">
              <span className="[font-weight:650] text-pine">AK-47</span>
              <span className="block text-[13px] text-muted">Always carried.</span>
            </div>
          </div>
          <div>
            <h3 className="text-[13px] font-bold uppercase tracking-wide text-muted">Secondary · key 2</h3>
            <div className="grid gap-[8px] mt-[6px]" role="radiogroup" aria-label="Secondary weapon">
              {SECONDARY_OPTIONS.map((option) => {
                const selected = secondary === option.id;
                return (
                  <button key={option.id} type="button" role="radio" aria-checked={selected}
                    className={`px-[12px] py-[10px] border rounded-[7px] text-left cursor-pointer ${selected ? "border-pine bg-white/60" : "border-line bg-transparent hover:border-pine"} ${PANEL_FOCUS}`}
                    onClick={() => onSelectSecondary(option.id)}>
                    <span className="[font-weight:650] text-pine">{option.name}</span>
                    {selected && <span className="ml-2 text-[12px] [font-weight:650] text-green">Equipped</span>}
                    <span className="block text-[13px] text-muted">{option.note}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <button ref={closeRef} className={`w-full mt-5 px-4 py-[11px] border-0 rounded-[7px] bg-pine text-white [font-weight:650] cursor-pointer hover:bg-pine-dark ${PANEL_FOCUS}`} type="button" onClick={onClose}>Back to game</button>
      </div>
    </section>
  );
}
