type DefeatOverlayProps = {
  onRespawn: () => void;
};

export default function DefeatOverlay({ onRespawn }: DefeatOverlayProps) {
  return (
    <section className="absolute inset-0 z-[2] grid place-items-center p-4 rounded-[10px] bg-[#172b25a6] backdrop-blur-[3px]" aria-labelledby="defeat-heading">
      <div className="w-[min(100%,340px)] p-[26px] border border-[#d6d9cc] rounded-xl bg-cream shadow-[0_12px_40px_#10251c45] text-center">
        <h2 id="defeat-heading" className="font-serif text-[30px] font-medium tracking-[-0.045em] text-pine">Player down</h2>
        <button className="w-full mt-5 px-4 py-[11px] border-0 rounded-[7px] bg-pine text-white [font-weight:650] cursor-pointer hover:bg-pine-dark focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-green focus-visible:outline-offset-[3px]" type="button" onClick={onRespawn}>Respawn</button>
      </div>
    </section>
  );
}
